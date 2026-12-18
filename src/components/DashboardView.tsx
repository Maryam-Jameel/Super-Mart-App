import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowRight, Database } from 'lucide-react';
import type { ActiveRoleView, NavSection, Product, Sale } from '../types/mart';
import {
  addDaysISO,
  formatDateShort,
  formatPKR,
  getCurrentMonthISO,
  getDaysUntilExpiry,
  getExpiryStatus,
  getStockStatus,
  getTodayISO,
} from '../lib/validation';

interface DashboardViewProps {
  products: Product[];
  sales: Sale[];
  activeRole: ActiveRoleView;
  canSeed: boolean;
  seeding: boolean;
  alreadySeeded: boolean;
  onSeedSampleData: () => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({
  products,
  sales,
  activeRole,
  canSeed,
  seeding,
  alreadySeeded,
  onSeedSampleData,
  onNavigate,
}: DashboardViewProps) {
  const today = getTodayISO();
  const currentMonth = getCurrentMonthISO();

  const metrics = useMemo(() => {
    const todaySales = sales.filter((s) => s.saleDate === today);
    const monthSales = sales.filter((s) => s.saleMonth === currentMonth);

    const dailyRevenue = todaySales.reduce((acc, s) => acc + s.total, 0);
    const monthlyRevenue = monthSales.reduce((acc, s) => acc + s.total, 0);
    const monthlyProfit = monthSales.reduce((acc, s) => acc + s.estimatedProfit, 0);

    const lowStock = products.filter((p) => getStockStatus(p) !== 'In Stock');
    const nearExpiry = products.filter((p) => getExpiryStatus(p.expiryDate, 30) !== 'Fresh');

    return {
      dailyRevenue,
      dailyBills: todaySales.length,
      monthlyRevenue,
      monthlyBills: monthSales.length,
      monthlyProfit,
      totalProducts: products.length,
      lowStock,
      nearExpiry,
    };
  }, [products, sales, today, currentMonth]);

  const chartData = useMemo(() => {
    const days: { date: string; label: string; sales: number; profit: number }[] = [];
    for (let i = -6; i <= 0; i++) {
      const iso = addDaysISO(i);
      const dt = new Date(`${iso}T00:00:00`);
      const label = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      const matching = sales.filter((s) => s.saleDate === iso);
      days.push({
        date: iso,
        label,
        sales: matching.reduce((sum, s) => sum + s.total, 0),
        profit: matching.reduce((sum, s) => sum + s.estimatedProfit, 0),
      });
    }
    return days;
  }, [sales]);

  const recentSales = sales.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* First-time empty store prompt */}
      {products.length === 0 && canSeed && !alreadySeeded && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Initialize your Karachi store catalog
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Load sample products (starting with Basmati Rice P101), suppliers, customers,
                employees, and invoices to explore every workflow immediately.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onSeedSampleData()}
            className="px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {seeding ? 'Loading data...' : 'Load Sample Store Data'}
          </button>
        </div>
      )}

      {/* Primary KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Today&apos;s Sales</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {formatPKR(metrics.dailyRevenue)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {metrics.dailyBills} {metrics.dailyBills === 1 ? 'bill' : 'bills'} completed · {formatDateShort(today)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Sales</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {formatPKR(metrics.monthlyRevenue)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {metrics.monthlyBills} invoices this month
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Estimated Profit</p>
          <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-2">
            {formatPKR(metrics.monthlyProfit)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {metrics.monthlyRevenue > 0
              ? `${((metrics.monthlyProfit / metrics.monthlyRevenue) * 100).toFixed(1)}% margin this month`
              : 'Calculated after discounts'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Products</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {metrics.totalProducts}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {metrics.lowStock.length} low stock · {metrics.nearExpiry.length} near expiry
          </p>
        </div>
      </div>

      {/* Main split: 7-day sales chart + inventory alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                7-Day Sales & Profit
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Daily revenue and margin in PKR</p>
            </div>
            {(activeRole === 'manager' || activeRole === 'stock_manager') && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap"
              >
                Full reports
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="h-64 w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatPKR(Number(value) || 0),
                    name === 'sales' ? 'Sales' : 'Est. Profit',
                  ]}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="sales" fill="#0F172A" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="profit" fill="#047857" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Stock & Expiry Alerts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Items below minimum or expiring in 30 days</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap"
            >
              Inventory
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {metrics.lowStock.length === 0 && metrics.nearExpiry.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm font-medium text-slate-700">No active alerts</p>
              <p className="text-xs text-slate-500 mt-1">
                All products are stocked above minimum thresholds and within shelf life.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-64">
              {metrics.lowStock.slice(0, 4).map((p) => {
                const status = getStockStatus(p);
                return (
                  <div key={`low-${p.productId}`} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <span className="font-mono">{p.productId}</span> · {p.quantity} left (min {p.minStock})
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        status === 'Out of Stock' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {status}
                    </span>
                  </div>
                );
              })}
              {metrics.nearExpiry.slice(0, 4).map((p) => {
                const days = getDaysUntilExpiry(p.expiryDate);
                const status = getExpiryStatus(p.expiryDate, 30);
                return (
                  <div key={`exp-${p.productId}`} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <span className="font-mono">{p.productId}</span> ·{' '}
                        {days < 0 ? `Expired ${Math.abs(days)}d ago` : `Expires in ${days}d`}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                        status === 'Expired' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent sales table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">Recent Invoices</h2>
            <p className="text-xs text-slate-500 mt-0.5">Latest completed counter sales</p>
          </div>
          {(activeRole === 'manager' || activeRole === 'cashier') && (
            <button
              type="button"
              onClick={() => onNavigate('billing')}
              className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              New Bill
            </button>
          )}
        </div>
        {recentSales.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">No invoices recorded yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Complete a customer sale in Sales &amp; Billing to see live figures here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="px-6 py-3">Invoice</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Items</th>
                  <th className="px-4 py-3 text-right">Discount</th>
                  <th className="px-6 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentSales.map((s) => (
                  <tr key={s.invoiceNumber} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900">
                      {s.invoiceNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{s.customerName}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{formatDateShort(s.saleDate)}</td>
                    <td className="px-4 py-3 text-slate-600 text-xs">{s.paymentMethod}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                      {s.itemCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                      {s.discount > 0 ? formatPKR(s.discount) : '—'}
                    </td>
                    <td className="px-6 py-3 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatPKR(s.total)}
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
