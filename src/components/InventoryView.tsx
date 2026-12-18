import { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import type { ActiveRoleView, Product } from '../types/mart';
import {
  formatDateShort,
  formatPKR,
  getDaysUntilExpiry,
  getExpiryStatus,
  getStockStatus,
} from '../lib/validation';

interface InventoryViewProps {
  products: Product[];
  activeRole: ActiveRoleView;
  onRestockProduct: (productId: string) => void;
}

type InventoryFilter = 'ALL' | 'LOW' | 'OUT' | 'EXPIRING' | 'EXPIRED';

export function InventoryView({ products, activeRole, onRestockProduct }: InventoryViewProps) {
  const [filter, setFilter] = useState<InventoryFilter>('ALL');
  const [search, setSearch] = useState('');
  const canRestock = activeRole === 'manager' || activeRole === 'stock_manager';

  const summary = useMemo(() => {
    let stockCostValue = 0;
    let retailValue = 0;
    let lowCount = 0;
    let outCount = 0;
    let expiringCount = 0;
    let expiredCount = 0;

    for (const p of products) {
      stockCostValue += p.quantity * p.purchasePrice;
      retailValue += p.quantity * p.sellingPrice;
      const st = getStockStatus(p);
      if (st === 'Low Stock') lowCount++;
      if (st === 'Out of Stock') outCount++;
      const ex = getExpiryStatus(p.expiryDate, 30);
      if (ex === 'Expiring Soon') expiringCount++;
      if (ex === 'Expired') expiredCount++;
    }

    return { stockCostValue, retailValue, lowCount, outCount, expiringCount, expiredCount };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q) && !p.productId.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'LOW') return getStockStatus(p) === 'Low Stock';
      if (filter === 'OUT') return getStockStatus(p) === 'Out of Stock';
      if (filter === 'EXPIRING') return getExpiryStatus(p.expiryDate, 30) === 'Expiring Soon';
      if (filter === 'EXPIRED') return getExpiryStatus(p.expiryDate, 30) === 'Expired';
      return true;
    });
  }, [products, filter, search]);

  const tabs: { id: InventoryFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'All Stock', count: products.length },
    { id: 'LOW', label: 'Low Stock', count: summary.lowCount },
    { id: 'OUT', label: 'Out of Stock', count: summary.outCount },
    { id: 'EXPIRING', label: 'Expiring Soon', count: summary.expiringCount },
    { id: 'EXPIRED', label: 'Expired', count: summary.expiredCount },
  ];

  return (
    <div className="space-y-5">
      {/* Valuation & alert overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Inventory Value (Cost)</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1.5">
            {formatPKR(summary.stockCostValue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Retail Value</p>
          <p className="font-mono text-xl font-semibold text-emerald-700 tabular-nums mt-1.5">
            {formatPKR(summary.retailValue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Low / Out of Stock</p>
          <p className="font-mono text-xl font-semibold text-amber-700 tabular-nums mt-1.5">
            {summary.lowCount + summary.outCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Near Expiry / Expired</p>
          <p className="font-mono text-xl font-semibold text-red-700 tabular-nums mt-1.5">
            {summary.expiringCount + summary.expiredCount}
          </p>
        </div>
      </div>

      {/* Filters & search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === t.id ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter product..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      {/* Stock table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No items match the selected alert filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">ID</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">On Hand</th>
                  <th className="px-4 py-3 text-right">Min Stock</th>
                  <th className="px-4 py-3">Stock State</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3 text-right">Value (Cost)</th>
                  {canRestock && <th className="px-5 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const st = getStockStatus(p);
                  const ex = getExpiryStatus(p.expiryDate, 30);
                  const days = getDaysUntilExpiry(p.expiryDate);
                  return (
                    <tr key={p.productId} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-slate-900">
                        {p.productId}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">{p.category}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {p.quantity} {p.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                        {p.minStock}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-medium ${
                            st === 'Out of Stock'
                              ? 'text-red-700'
                              : st === 'Low Stock'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {st}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs text-slate-700">{formatDateShort(p.expiryDate)}</span>
                        <span
                          className={`block text-[11px] font-medium ${
                            ex === 'Expired'
                              ? 'text-red-700'
                              : ex === 'Expiring Soon'
                              ? 'text-amber-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {days < 0 ? `Expired ${Math.abs(days)}d ago` : `${days} days remaining`}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                        {formatPKR(p.quantity * p.purchasePrice)}
                      </td>
                      {canRestock && (
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onRestockProduct(p.productId)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap"
                          >
                            Restock
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
