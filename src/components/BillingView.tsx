import { useMemo, useState } from 'react';
import { Minus, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  FIELD_LIMITS,
  formatDateShort,
  formatPKR,
  generateCode,
  getCurrentMonthISO,
  getTodayISO,
} from '../lib/validation';
import {
  PAYMENT_METHODS,
  type Customer,
  type PaymentMethod,
  type Product,
  type Sale,
  type SaleLineItem,
} from '../types/mart';

interface BillingViewProps {
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  cashierUid: string;
  cashierName: string;
  onRefresh: () => Promise<void>;
}

interface CartRow {
  product: Product;
  qty: number;
}

export function BillingView({
  products,
  customers,
  sales,
  cashierUid,
  cashierName,
  onRefresh,
}: BillingViewProps) {
  const [tab, setTab] = useState<'pos' | 'history'>('pos');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartRow[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [tenderedInput, setTenderedInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.productId.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, search]);

  const subtotal = useMemo(
    () => cart.reduce((sum, row) => sum + row.product.sellingPrice * row.qty, 0),
    [cart]
  );

  const discountVal = Math.max(0, Number(discountInput) || 0);
  const total = Math.max(0, subtotal - discountVal);
  const itemCount = cart.reduce((sum, row) => sum + row.qty, 0);
  const rawCost = cart.reduce((sum, row) => sum + row.product.purchasePrice * row.qty, 0);
  const estimatedProfit = total - rawCost;

  const amountTendered =
    paymentMethod === 'Cash'
      ? tenderedInput === ''
        ? total
        : Number(tenderedInput) || 0
      : total;
  const changeDue = Math.max(0, amountTendered - total);

  const addToCart = (product: Product) => {
    setError(null);
    if (product.quantity <= 0) {
      setError(`${product.name} is out of stock and cannot be added.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((r) => r.product.productId === product.productId);
      if (existing) {
        if (existing.qty + 1 > product.quantity) {
          setError(`Only ${product.quantity} unit(s) of ${product.name} available in stock.`);
          return prev;
        }
        return prev.map((r) =>
          r.product.productId === product.productId ? { ...r, qty: r.qty + 1 } : r
        );
      }
      if (prev.length >= FIELD_LIMITS.maxLineItems) {
        setError(`Maximum ${FIELD_LIMITS.maxLineItems} unique items per invoice.`);
        return prev;
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const updateCartQty = (productId: string, nextQty: number) => {
    setError(null);
    const liveProduct = products.find((p) => p.productId === productId);
    if (!liveProduct) return;
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((r) => r.product.productId !== productId));
      return;
    }
    if (nextQty > liveProduct.quantity) {
      setError(`Insufficient stock for ${liveProduct.name}. Available: ${liveProduct.quantity}.`);
      return;
    }
    setCart((prev) =>
      prev.map((r) => (r.product.productId === productId ? { ...r, qty: nextQty } : r))
    );
  };

  const handleCheckout = async () => {
    setError(null);
    if (cart.length === 0) {
      setError('Add at least one product to the bill before completing the sale.');
      return;
    }
    if (discountInput !== '' && (Number(discountInput) < 0 || Number.isNaN(Number(discountInput)))) {
      setError('Discount cannot be negative.');
      return;
    }
    if (discountVal > subtotal) {
      setError('Discount cannot exceed the bill subtotal.');
      return;
    }
    if (paymentMethod === 'Cash' && tenderedInput !== '' && amountTendered < total) {
      setError(`Cash received (${formatPKR(amountTendered)}) is less than the final bill (${formatPKR(total)}).`);
      return;
    }

    // Strict stock availability verification against live inventory
    for (const row of cart) {
      const live = products.find((p) => p.productId === row.product.productId);
      if (!live || row.qty <= 0 || row.qty > live.quantity) {
        setError(
          `Cannot complete sale: insufficient stock for ${row.product.name} (${live?.quantity ?? 0} available).`
        );
        return;
      }
    }

    const invoiceNumber = generateCode('INV');
    const selectedCustomer = customers.find((c) => c.customerId === customerId);
    const items: SaleLineItem[] = cart.map((r) => ({
      productId: r.product.productId,
      name: r.product.name,
      unit: r.product.unit,
      qty: r.qty,
      unitPrice: r.product.sellingPrice,
      purchasePrice: r.product.purchasePrice,
      lineTotal: r.product.sellingPrice * r.qty,
    }));

    const salePayload: Sale = {
      invoiceNumber,
      cashierUid,
      cashierName: cashierName || 'Cashier',
      customerId: selectedCustomer ? selectedCustomer.customerId : '',
      customerName: selectedCustomer ? selectedCustomer.name : 'Walk-in Customer',
      items,
      itemCount,
      subtotal,
      discount: discountVal,
      total,
      estimatedProfit,
      paymentMethod,
      amountTendered,
      changeDue,
      saleDate: getTodayISO(),
      saleMonth: getCurrentMonthISO(),
    };

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'sales', invoiceNumber), {
        ...salePayload,
        createdAt: serverTimestamp(),
      });

      for (const row of cart) {
        const live = products.find((p) => p.productId === row.product.productId)!;
        batch.update(doc(db, 'products', row.product.productId), {
          quantity: live.quantity - row.qty,
          updatedAt: serverTimestamp(),
        });
      }

      if (selectedCustomer) {
        batch.update(doc(db, 'customers', selectedCustomer.customerId), {
          totalSpent: selectedCustomer.totalSpent + total,
          visits: selectedCustomer.visits + 1,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setReceiptSale(salePayload);
      setCart([]);
      setDiscountInput('0');
      setTenderedInput('');
      setCustomerId('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sales/${invoiceNumber}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Segmented switch */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        <button
          type="button"
          onClick={() => setTab('pos')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'pos' ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          New Bill
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'history' ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Invoices ({sales.length})
        </button>
      </div>

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Product selector */}
          <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Scan barcode or search by product name / ID..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No products available. Add products in the Products module first.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {filteredProducts.map((p) => {
                  const inCart = cart.find((r) => r.product.productId === p.productId);
                  const outOfStock = p.quantity <= 0;
                  return (
                    <div
                      key={p.productId}
                      className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono">{p.productId}</span> · {p.barcode} ·{' '}
                          <span className={outOfStock ? 'text-red-700 font-medium' : ''}>
                            {outOfStock ? 'Out of Stock' : `${p.quantity} in stock`}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                          {formatPKR(p.sellingPrice)}
                        </span>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => addToCart(p)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {inCart ? `Add (${inCart.qty})` : 'Add'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Current bill summary */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">Current Bill</h2>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCart([]);
                    setError(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-red-700 cursor-pointer"
                >
                  Clear bill
                </button>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
              >
                {error}
              </div>
            )}

            {/* Cart items */}
            {cart.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
                <p className="text-sm font-medium text-slate-600">No items selected</p>
                <p className="text-xs text-slate-400 mt-1">
                  Select products from the list to build a customer bill.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto border-t border-b border-slate-100">
                {cart.map((row) => (
                  <div key={row.product.productId} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-900 truncate">
                        {row.product.name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {formatPKR(row.product.sellingPrice)} × {row.qty} ={' '}
                        {formatPKR(row.product.sellingPrice * row.qty)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(row.product.productId, row.qty - 1)}
                        aria-label="Decrease quantity"
                        className="w-7 h-7 rounded-md border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={row.product.quantity}
                        value={row.qty}
                        onChange={(e) =>
                          updateCartQty(row.product.productId, Number(e.target.value) || 0)
                        }
                        aria-label="Item quantity"
                        className="w-12 h-7 text-center font-mono text-xs tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => updateCartQty(row.product.productId, row.qty + 1)}
                        aria-label="Increase quantity"
                        className="w-7 h-7 rounded-md border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCartQty(row.product.productId, 0)}
                        aria-label="Remove item"
                        className="w-7 h-7 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Customer, Discount & Payment */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.customerId} value={c.customerId}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Discount (PKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {paymentMethod === 'Cash' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cash Tendered (PKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={tenderedInput}
                    onChange={(e) => setTenderedInput(e.target.value)}
                    placeholder={String(Math.round(total))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              )}
            </div>

            {/* Totals */}
            <div className="pt-3 border-t border-slate-200 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal ({itemCount} units)</span>
                <span className="font-mono tabular-nums">{formatPKR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span className="font-mono tabular-nums text-amber-700">
                  − {formatPKR(discountVal)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-slate-900 pt-2 border-t border-slate-100">
                <span>Final Bill</span>
                <span className="font-mono tabular-nums">{formatPKR(total)}</span>
              </div>
              {paymentMethod === 'Cash' && tenderedInput !== '' && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Change Due</span>
                  <span className="font-mono tabular-nums font-medium text-emerald-700">
                    {formatPKR(changeDue)}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={submitting || cart.length === 0}
              onClick={() => void handleCheckout()}
              className="w-full py-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting ? 'Processing Sale...' : `Complete Sale · ${formatPKR(total)}`}
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {sales.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No completed invoices yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Invoice</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Cashier</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3 text-right">Subtotal</th>
                    <th className="px-4 py-3 text-right">Discount</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-5 py-3 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sales.map((s) => (
                    <tr key={s.invoiceNumber} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-slate-900">
                        {s.invoiceNumber}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{s.customerName}</td>
                      <td className="px-4 py-3 text-slate-500 text-xs">{s.cashierName}</td>
                      <td className="px-4 py-3 text-slate-500 text-xs">{formatDateShort(s.saleDate)}</td>
                      <td className="px-4 py-3 text-slate-600 text-xs">{s.paymentMethod}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        {formatPKR(s.subtotal)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                        {formatPKR(s.discount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatPKR(s.total)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptSale(s)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Printable receipt modal */}
      {receiptSale && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-sm font-semibold text-slate-900">
                Receipt · {receiptSale.invoiceNumber}
              </span>
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                aria-label="Close receipt"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div id="receipt-print-area" className="p-6 text-sm space-y-4">
              <div className="text-center border-b border-dashed border-slate-300 pb-4">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Clifton Super Mart
                </h3>
                <p className="text-xs text-slate-500">Block 4, Clifton · Karachi, Pakistan</p>
                <p className="text-xs font-mono text-slate-600 mt-1">
                  {receiptSale.invoiceNumber} · {formatDateShort(receiptSale.saleDate)}
                </p>
              </div>

              <div className="flex justify-between text-xs text-slate-600">
                <span>Customer: {receiptSale.customerName}</span>
                <span>Cashier: {receiptSale.cashierName}</span>
              </div>

              <table className="w-full text-xs border-t border-b border-dashed border-slate-300 py-2">
                <thead>
                  <tr className="text-left text-slate-500">
                    <th className="py-2">Item</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receiptSale.items.map((item) => (
                    <tr key={item.productId}>
                      <td className="py-1.5 text-slate-800">{item.name}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{item.qty}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">
                        {formatPKR(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatPKR(receiptSale.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">
                    − {formatPKR(receiptSale.discount)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                  <span>Total ({receiptSale.paymentMethod})</span>
                  <span className="font-mono tabular-nums">{formatPKR(receiptSale.total)}</span>
                </div>
                {receiptSale.paymentMethod === 'Cash' && (
                  <>
                    <div className="flex justify-between text-slate-500">
                      <span>Cash Tendered</span>
                      <span className="font-mono tabular-nums">
                        {formatPKR(receiptSale.amountTendered)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>Change Returned</span>
                      <span className="font-mono tabular-nums">
                        {formatPKR(receiptSale.changeDue)}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <p className="text-center text-xs text-slate-400 pt-2">
                Thank you for shopping at Clifton Super Mart.
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
