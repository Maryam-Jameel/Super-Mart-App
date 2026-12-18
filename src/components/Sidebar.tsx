import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  LogOut,
  Package,
  ShoppingCart,
  Store,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { ActiveRoleView, NavSection } from '../types/mart';
import { ROLE_AVATARS, roleLabel } from '../lib/validation';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  activeRole: ActiveRoleView;
  canSwitchRole: boolean;
  onSwitchRole: (role: ActiveRoleView) => void;
  userName: string;
  userEmail: string;
  onSignOut: () => void;
  alertCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  roles: ActiveRoleView[];
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['manager', 'cashier', 'stock_manager'] },
  { id: 'billing', label: 'Sales & Billing', icon: ShoppingCart, roles: ['manager', 'cashier'] },
  { id: 'products', label: 'Products', icon: Package, roles: ['manager', 'cashier', 'stock_manager'] },
  { id: 'inventory', label: 'Inventory', icon: Boxes, roles: ['manager', 'cashier', 'stock_manager'] },
  { id: 'purchases', label: 'Stock Purchases', icon: Truck, roles: ['manager', 'stock_manager'] },
  { id: 'suppliers', label: 'Suppliers', icon: Store, roles: ['manager', 'stock_manager'] },
  { id: 'customers', label: 'Customers', icon: Users, roles: ['manager', 'cashier'] },
  { id: 'employees', label: 'Employees', icon: UserCheck, roles: ['manager'] },
  { id: 'reports', label: 'Reports', icon: BarChart3, roles: ['manager', 'stock_manager'] },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  activeRole,
  canSwitchRole,
  onSwitchRole,
  userName,
  userEmail,
  onSignOut,
  alertCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(activeRole));

  const content = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 w-64 shrink-0">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-3 px-5 h-16 border-b border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <span className="font-display text-sm font-semibold tracking-tight text-white truncate whitespace-nowrap">
            Clifton Super Mart
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Role switcher (shown only to authorized Manager) */}
      {canSwitchRole && (
        <div className="px-4 pt-4 pb-2">
          <label
            htmlFor="role-view-switch"
            className="block text-[11px] font-medium text-slate-400 mb-1.5"
          >
            Workspace view
          </label>
          <select
            id="role-view-switch"
            value={activeRole}
            onChange={(e) => onSwitchRole(e.target.value as ActiveRoleView)}
            className="w-full bg-slate-800 border border-slate-700 text-slate-100 text-xs font-medium rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
          >
            <option value="manager">Manager</option>
            <option value="cashier">Cashier</option>
            <option value="stock_manager">Stock Manager</option>
          </select>
        </div>
      )}

      {/* Navigation links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'inventory' && alertCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-emerald-100' : 'text-amber-400'
                  }`}
                >
                  {alertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account footer */}
      <div className="p-4 border-t border-slate-800">
        <div className="flex items-center gap-3 mb-3">
          <img
            src={ROLE_AVATARS[activeRole]}
            alt={userName}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover bg-slate-800 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{userName}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {roleLabel(activeRole)}
              {userEmail ? ` · ${userEmail}` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block sticky top-0 h-screen">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
