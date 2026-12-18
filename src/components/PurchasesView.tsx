import { useEffect, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  FIELD_LIMITS,
  ISO_DATE_PATTERN,
  addDaysISO,
  downloadCSV,
  formatDateShort,
  formatPKR,
  generateCode,
  getCurrentMonthISO,
  getTodayISO,
} from '../lib/validation';
import type { Product, Purchase, Supplier } from '../types/mart';

interface PurchasesViewProps {
  products: Product[];
  suppliers: Supplier[];
  purchases: Purchase[];
  userUid: string;
  userName: string;
  preselectedProductId?: string | null;
  onClearPreselect: () => void;
  onRefresh: () => Promise<void>;
}

export function PurchasesView({
  products,
  suppliers,
  purchases,
  userUid,
  userName,
  preselectedProductId,
  onClearPreselect,
  onRefresh,
}: PurchasesViewProps) {
  const [productId, setProductId] = useState(preselectedProductId || '');
  const [supplierId, setSupplierId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [expiryDate, setExpiryDate] = useState(addDaysISO(180));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (preselectedProductId) {
      setProductId(preselectedProductId);
      const found = products.find((p) => p.productId === preselectedProductId);
      if (found) {
        setUnitCost(String(found.purchasePrice));
        if (found.supplierId) setSupplierId(found.supplierId);
      }
      onClearPreselect();
    }
  }, [preselectedProductId, products, onClearPreselect]);

  const handleProductChange = (nextId: string) => {
    setProductId(nextId);
    const found = products.find((p) => p.productId === nextId);
    if (found) {
      setUnitCost(String(found.purchasePrice));
      if (found.supplierId) setSupplierId(found.supplierId);
    }
  };

  const totalCost = Math.max(0, (Number(quantity) || 0) * (Number(unitCost) || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const product = products.find((p) => p.productId === productId);
    const supplier = suppliers.find((s) => s.supplierId === supplierId);
    const qtyNum = Number(quantity);
    const costNum = Number(unitCost);

    if (!product) {
      setError('Please select a valid product to restock.');
      return;
    }
    if (!supplier) {
      setError('Please select a supplier (add one in Suppliers if none exist).');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Purchase quantity must be greater than zero.');
      return;
    }
    if (!Number.isFinite(costNum) || costNum < 0) {
      setError('Unit purchase cost cannot be negative.');
      return;
    }
    if (!ISO_DATE_PATTERN.test(expiryDate)) {
      setError('Please enter a valid expiry date.');
      return;
    }

    const purchaseNumber = generateCode('PO');
    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'purchases', purchaseNumber), {
        purchaseNumber,
        supplierId: supplier.supplierId,
        supplierName: supplier.companyName,
        productId: product.productId,
        productName: product.name,
        quantity: qtyNum,
        unitCost: costNum,
        totalCost: qtyNum * costNum,
        expiryDate,
        recordedByUid: userUid,
        recordedByName: userName || 'Stock Manager',
        purchaseDate: getTodayISO(),
        purchaseMonth: getCurrentMonthISO(),
        notes: notes.trim().slice(0, FIELD_LIMITS.notesMax),
        createdAt: serverTimestamp(),
      });

      batch.update(doc(db, 'products', product.productId), {
        quantity: product.quantity + qtyNum,
        purchasePrice: costNum,
        expiryDate,
        supplierId: supplier.supplierId,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setSuccess(
        `Recorded ${purchaseNumber}: added ${qtyNum} ${product.unit} to ${product.name}. New stock is ${product.quantity + qtyNum}.`
      );
      setQuantity('');
      setNotes('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `purchases/${purchaseNumber}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    downloadCSV(
      'clifton-mart-purchases.csv',
      ['PO Number', 'Date', 'Supplier', 'Product ID', 'Product', 'Quantity', 'Unit Cost (PKR)', 'Total Cost (PKR)', 'Expiry Date'],
      purchases.map((po) => [
        po.purchaseNumber,
        po.purchaseDate,
        po.supplierName,
        po.productId,
        po.productName,
        po.quantity,
        po.unitCost,
        po.totalCost,
        po.expiryDate,
      ])
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Record purchase form */}
      <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 mb-1">
          Record Stock Purchase
        </h2>
        <p className="text-xs text-slate-500 mb-5">
          Automatically increases product inventory upon submission.
        </p>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {success}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product *</label>
            <select
              required
              value={productId}
              onChange={(e) => handleProductChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p.productId} value={p.productId}>
                  {p.productId} — {p.name} ({p.quantity} left)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Supplier *</label>
            <select
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="">Select supplier...</option>
              {suppliers.map((s) => (
                <option key={s.supplierId} value={s.supplierId}>
                  {s.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="25"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Unit Cost (PKR) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                placeholder="1200"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Batch Expiry Date *
            </label>
            <input
              type="date"
              required
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Notes (optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Invoice reference or delivery details..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 resize-none"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-sm">
            <span className="text-slate-600">Total Purchase Cost</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              {formatPKR(totalCost)}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {submitting ? 'Recording...' : 'Record Purchase & Update Stock'}
          </button>
        </form>
      </div>

      {/* Purchase ledger */}
      <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Purchase History
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{purchases.length} recorded deliveries</p>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>

        {purchases.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No stock purchases recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">PO #</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Unit Cost</th>
                  <th className="px-5 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.map((po) => (
                  <tr key={po.purchaseNumber} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs font-medium text-slate-900">
                      {po.purchaseNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{po.productName}</p>
                      <p className="text-xs text-slate-500 font-mono">{po.productId}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{po.supplierName}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateShort(po.purchaseDate)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      +{po.quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                      {formatPKR(po.unitCost)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatPKR(po.totalCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
