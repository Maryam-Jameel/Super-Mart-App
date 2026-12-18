import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateShort, formatPKR, generateCode, getTodayISO, roleLabel } from '../lib/validation';
import {
  EMPLOYEE_SHIFTS,
  EMPLOYEE_STATUSES,
  type ActiveRoleView,
  type Employee,
  type EmployeeShift,
  type EmployeeStatus,
  type UserProfile,
  type UserRole,
} from '../types/mart';

interface EmployeesViewProps {
  employees: Employee[];
  appUsers: UserProfile[];
  currentUid: string;
  onRefresh: () => Promise<void>;
}

export function EmployeesView({
  employees,
  appUsers,
  currentUid,
  onRefresh,
}: EmployeesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<ActiveRoleView>('cashier');
  const [shift, setShift] = useState<EmployeeShift>('Morning');
  const [salary, setSalary] = useState('');
  const [status, setStatus] = useState<EmployeeStatus>('Active');
  const [joinedDate, setJoinedDate] = useState(getTodayISO());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openAdd = () => {
    setEditing(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setRole('cashier');
    setShift('Morning');
    setSalary('');
    setStatus('Active');
    setJoinedDate(getTodayISO());
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setFullName(emp.fullName);
    setEmail(emp.email);
    setPhone(emp.phone);
    setRole(emp.role);
    setShift(emp.shift);
    setSalary(String(emp.salary));
    setStatus(emp.status);
    setJoinedDate(emp.joinedDate);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const salaryNum = Number(salary);
    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      setError('Full name, email, and phone are required.');
      return;
    }
    if (!Number.isFinite(salaryNum) || salaryNum < 0) {
      setError('Salary cannot be negative.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fullName: fullName.trim().slice(0, 100),
        email: email.trim().slice(0, 160),
        phone: phone.trim().slice(0, 24),
        role,
        shift,
        salary: salaryNum,
        status,
        joinedDate,
        updatedAt: serverTimestamp(),
      };
      if (editing) {
        await updateDoc(doc(db, 'employees', editing.employeeId), payload);
      } else {
        const employeeId = generateCode('EMP');
        await setDoc(doc(db, 'employees', employeeId), {
          employeeId,
          ...payload,
          createdBy: currentUid,
          createdAt: serverTimestamp(),
        });
      }
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'employees');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (emp: Employee) => {
    try {
      await deleteDoc(doc(db, 'employees', emp.employeeId));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `employees/${emp.employeeId}`);
    }
  };

  const handleRoleUpdate = async (uid: string, nextRole: UserRole) => {
    try {
      await updateDoc(doc(db, 'users', uid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const monthlyPayroll = employees
    .filter((e) => e.status === 'Active')
    .reduce((sum, e) => sum + e.salary, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-600">
            Active monthly payroll:{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatPKR(monthlyPayroll)}
            </span>{' '}
            · {employees.filter((e) => e.status === 'Active').length} active staff
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Employee
        </button>
      </div>

      {/* Staff directory */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {employees.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No employees recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Salary</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp.employeeId} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{emp.fullName}</p>
                      <p className="text-xs text-slate-500">{emp.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {roleLabel(emp.role)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{emp.shift}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{emp.phone}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateShort(emp.joinedDate)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {formatPKR(emp.salary)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium ${
                          emp.status === 'Active' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {emp.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(emp)}
                          aria-label={`Edit ${emp.fullName}`}
                          className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(emp)}
                          aria-label={`Delete ${emp.fullName}`}
                          className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* App user access control */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Account Access &amp; Role Approvals
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Assign Cashier, Stock Manager, or Manager permissions to signed-in Google accounts.
          </p>
        </div>
        {appUsers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No user accounts found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">User</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-6 py-3 text-right">Assigned Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appUsers.map((u) => (
                  <tr key={u.uid}>
                    <td className="px-6 py-3 font-medium text-slate-900">{u.displayName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{u.email}</td>
                    <td className="px-6 py-3 text-right">
                      <select
                        value={u.role}
                        disabled={u.uid === currentUid}
                        onChange={(e) => void handleRoleUpdate(u.uid, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-50 disabled:text-slate-500 cursor-pointer"
                      >
                        <option value="pending">Pending Approval</option>
                        <option value="cashier">Cashier</option>
                        <option value="stock_manager">Stock Manager</option>
                        <option value="manager">Manager</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                {editing ? 'Edit Employee' : 'Add Employee'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="p-6 space-y-4">
              {error && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as ActiveRoleView)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="manager">Manager</option>
                    <option value="cashier">Cashier</option>
                    <option value="stock_manager">Stock Manager</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shift</label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value as EmployeeShift)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    {EMPLOYEE_SHIFTS.map((sh) => (
                      <option key={sh} value={sh}>
                        {sh}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Salary (PKR) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as EmployeeStatus)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    {EMPLOYEE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Joined</label>
                  <input
                    type="date"
                    required
                    value={joinedDate}
                    onChange={(e) => setJoinedDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
