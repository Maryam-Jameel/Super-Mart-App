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
import { Download } from 'lucide-react';
import type { Product, Purchase, Sale } from '../types/mart';
import { downloadCSV, formatPKR, getCurrentMonthISO, getTodayISO } from '../lib/validation';

interface ReportsViewProps {
  products: Product[];
  sales: Sale[];
  purchases: Purchase[];
}

export function ReportsView({ products, sales, purchases }: ReportsViewProps) {
  const today = getTodayISO();
  const currentMonth = getCurrentMonthISO();

  const stats = useMemo(() => {
    const todaySales = sales.filter((s) => s.saleDate === today);
    const monthSales = sales.filter((s) => s.saleMonth === currentMonth);
    const monthPurchases = purchases.filter((p) => p.purchaseMonth === currentMonth);

    const dailyTotal = todaySales.reduce((acc, s) => acc + s.total, 0);
    const dailyProfit = todaySales.reduce((acc, s) => acc + s.estimatedProfit, 0);
    const monthlyTotal = monthSales.reduce((acc, s) => acc + s.total, 0);
    const monthlyProfit = monthSales.reduce((acc, s) => acc + s.estimatedProfit, 0);
    const monthlyDiscounts = monthSales.reduce((acc, s) => acc + s.discount, 0);
    const monthlySpend = monthPurchases.reduce((acc, p) => acc + p.totalCost, 0);

    // Payment breakdown
    const paymentMap = new Map<string, { count: number; total: number }>();
    for (const s of monthSales) {
      const prev = paymentMap.get(s.paymentMethod) || { count: 0, total: 0 };
      paymentMap.set(s.paymentMethod, { count: prev.count + 1, total: prev.total + s.total });
    }
    const paymentBreakdown = Array.from(paymentMap.entries())
      .map(([method, data]) => ({ method, ...data }))
      .sort((a, b) => b.total - a.total);

    // Top products
    const productMap = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
    for (const s of sales) {
      for (const item of s.items) {
        const prev = productMap.get(item.productId) || {
          name: item.name,
          qty: 0,
          revenue: 0,
          profit: 0,
        };
        const itemProfit = (item.unitPrice - item.purchasePrice) * item.qty;
        productMap.set(item.productId, {
          name: item.name,
          qty: prev.qty + item.qty,
          revenue: prev.revenue + item.lineTotal,
          profit: prev.profit + itemProfit,
        });
      }
    }
    const topProducts = Array.from(productMap.entries())
      .map(([productId, data]) => ({ productId, ...data }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    // Category revenue chart
    const catLookup = new Map(products.map((p) => [p.productId, p.category]));
    const categoryTotals = new Map<string, number>();
    for (const s of sales) {
      for (const item of s.items) {
        const cat = catLookup.get(item.productId) || 'Other';
        categoryTotals.set(cat, (categoryTotals.get(cat) || 0) + item.lineTotal);
      }
    }
    const categoryData = Array.from(categoryTotals.entries())
      .map(([category, revenue]) => ({ category, revenue }))
      .sort((a, b) => b.revenue - a.revenue);

    return {
      dailyTotal,
      dailyProfit,
      monthlyTotal,
      monthlyProfit,
      monthlyDiscounts,
      monthlySpend,
      paymentBreakdown,
      topProducts,
      categoryData,
    };
  }, [products, sales, purchases, today, currentMonth]);

  const exportSalesReport = () => {
    downloadCSV(
      'clifton-mart-sales-report.csv',
      ['Invoice', 'Date', 'Customer', 'Cashier', 'Payment Method', 'Items', 'Subtotal (PKR)', 'Discount (PKR)', 'Total (PKR)', 'Est. Profit (PKR)'],
      sales.map((s) => [
        s.invoiceNumber,
        s.saleDate,
        s.customerName,
        s.cashierName,
        s.paymentMethod,
        s.itemCount,
        s.subtotal,
        s.discount,
        s.total,
        s.estimatedProfit,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Financial summary for <span className="font-mono font-medium text-slate-900">{currentMonth}</span>
        </p>
        <button
          type="button"
          onClick={exportSalesReport}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Download Sales CSV
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Daily Revenue / Profit</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1.5">
            {formatPKR(stats.dailyTotal)}
          </p>
          <p className="text-xs text-emerald-700 font-mono tabular-nums mt-1">
            Profit: {formatPKR(stats.dailyProfit)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Revenue</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1.5">
            {formatPKR(stats.monthlyTotal)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-1">
            Discounts: {formatPKR(stats.monthlyDiscounts)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Est. Profit</p>
          <p className="font-mono text-xl font-semibold text-emerald-700 tabular-nums mt-1.5">
            {formatPKR(stats.monthlyProfit)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {stats.monthlyTotal > 0
              ? `${((stats.monthlyProfit / stats.monthlyTotal) * 100).toFixed(1)}% gross margin`
              : 'No sales recorded yet'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Stock Spend</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1.5">
            {formatPKR(stats.monthlySpend)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Total purchase orders this month</p>
        </div>
      </div>

      {/* Category revenue + Payment breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-1">
            Revenue by Category
          </h2>
          <p className="text-xs text-slate-500 mb-5">Cumulative sales value in PKR</p>
          {stats.categoryData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 py-10">
              No sales data available yet.
            </div>
          ) : (
            <div className="h-64 w-full mt-auto">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.categoryData}
                  layout="vertical"
                  margin={{ top: 0, right: 16, left: 24, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={110}
                    tick={{ fill: '#334155', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [formatPKR(Number(value) || 0), 'Revenue']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#047857" radius={[0, 4, 4, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-1">
            Payment Methods ({currentMonth})
          </h2>
          <p className="text-xs text-slate-500 mb-5">Monthly collections split by tender type</p>
          {stats.paymentBreakdown.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">No invoices this month.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.paymentBreakdown.map((row) => (
                <div key={row.method} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{row.method}</p>
                    <p className="text-xs text-slate-500">
                      {row.count} {row.count === 1 ? 'invoice' : 'invoices'}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                    {formatPKR(row.total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top selling products */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Top-Selling Products
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">Ranked by gross sales revenue</p>
        </div>
        {stats.topProducts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No product sales yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Product ID</th>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3 text-right">Units Sold</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                  <th className="px-6 py-3 text-right">Est. Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.topProducts.map((tp) => (
                  <tr key={tp.productId} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900">
                      {tp.productId}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{tp.name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {tp.qty}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatPKR(tp.revenue)}
                    </td>
                    <td className="px-6 py-3 text-right font-mono tabular-nums text-emerald-700">
                      {formatPKR(tp.profit)}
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
