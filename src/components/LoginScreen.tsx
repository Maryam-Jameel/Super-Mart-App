import { useState } from 'react';
import { ArrowRight, Store } from 'lucide-react';
import type { ActiveRoleView } from '../types/mart';
import { LOGIN_HERO_IMAGE, ROLE_AVATARS } from '../lib/validation';

interface LoginScreenProps {
  selectedRole: ActiveRoleView;
  onSelectRole: (role: ActiveRoleView) => void;
  onGoogleSignIn: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

const ROLE_OPTIONS: {
  id: ActiveRoleView;
  title: string;
  summary: string;
  permissions: string;
  avatar: string;
}[] = [
  {
    id: 'manager',
    title: 'Manager',
    summary: 'Full store oversight and employee management',
    permissions: 'Products · Sales · Inventory · Staff · Reports',
    avatar: ROLE_AVATARS.manager,
  },
  {
    id: 'cashier',
    title: 'Cashier',
    summary: 'Fast checkout counter billing and receipts',
    permissions: 'Sales & Billing · Customers · Product Lookup',
    avatar: ROLE_AVATARS.cashier,
  },
  {
    id: 'stock_manager',
    title: 'Stock Manager',
    summary: 'Purchasing, suppliers, and expiry monitoring',
    permissions: 'Stock Purchases · Suppliers · Inventory Alerts',
    avatar: ROLE_AVATARS.stock_manager,
  },
];

export function LoginScreen({
  selectedRole,
  onSelectRole,
  onGoogleSignIn,
  loading,
  error,
}: LoginScreenProps) {
  const [heroFailed, setHeroFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7F8FA] grid lg:grid-cols-12 items-stretch">
      {/* Left editorial storefront visual */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-slate-900 overflow-hidden">
        {!heroFailed ? (
          <img
            src={LOGIN_HERO_IMAGE}
            alt="Clifton Super Mart interior aisles in Karachi"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 flex items-center justify-center">
            <Store className="w-20 h-20 text-emerald-500/40" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/15" />
        <div className="absolute bottom-0 left-0 right-0 p-10 text-white">
          <p className="text-sm font-medium text-emerald-300 mb-2">
            Clifton Block 4 · Karachi, Pakistan
          </p>
          <h2 className="font-display text-3xl font-semibold tracking-tight leading-tight max-w-lg text-balance">
            Daily retail operations, billing, and stock control in one workspace.
          </h2>
          <p className="text-sm text-slate-300 mt-3 max-w-md leading-relaxed">
            Built for Pakistani Rupee (PKR) counter billing, automatic inventory deductions,
            purchase restocking, and expiry monitoring.
          </p>
        </div>
      </div>

      {/* Right role selection & sign-in */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight text-slate-900">
              Clifton Super Mart
            </span>
          </div>

          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 mb-1.5">
            Sign in to your role workspace
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Select your department role and continue with your Google account.
          </p>

          <div className="space-y-3 mb-6" role="radiogroup" aria-label="Select workspace role">
            {ROLE_OPTIONS.map((role) => {
              const active = selectedRole === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSelectRole(role.id)}
                  className={`w-full text-left flex items-center gap-3.5 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-50/60 border-emerald-700'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <img
                    src={role.avatar}
                    alt={`${role.title} role portrait`}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-lg object-cover shrink-0 bg-slate-100"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-slate-900">
                        {role.title}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          active ? 'text-emerald-800' : 'text-slate-400'
                        }`}
                      >
                        {active ? 'Selected' : 'Select'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">{role.summary}</p>
                    <p className="text-[11px] text-slate-500 mt-1 truncate">{role.permissions}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => void onGoogleSignIn()}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>
              {loading
                ? 'Signing in...'
                : `Continue as ${
                    ROLE_OPTIONS.find((r) => r.id === selectedRole)?.title ?? 'Manager'
                  } with Google`}
            </span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>

          <p className="text-xs text-slate-500 mt-5 leading-relaxed">
            Store owner accounts open all modules immediately. New staff accounts remain pending
            until approved by the Manager in the Employees directory.
          </p>
        </div>
      </div>
    </div>
  );
}
