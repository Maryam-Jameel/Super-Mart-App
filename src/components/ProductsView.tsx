import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BARCODE_PATTERN,
  FIELD_LIMITS,
  ISO_DATE_PATTERN,
  PRODUCT_ID_PATTERN,
  addDaysISO,
  downloadCSV,
  formatDateShort,
  formatPKR,
  getExpiryStatus,
  getStockStatus,
} from '../lib/validation';
import {
  PRODUCT_CATEGORIES,
  type ActiveRoleView,
  type Product,
  type ProductCategory,
  type Supplier,
} from '../types/mart';

interface ProductsViewProps {
  products: Product[];
  suppliers: Supplier[];
  activeRole: ActiveRoleView;
  userUid: string;
  onRefresh: () => Promise<void>;
}

interface ProductFormState {
  productId: string;
  name: string;
  category: ProductCategory;
  barcode: string;
  unit: string;
  purchasePrice: string;
  sellingPrice: string;
  quantity: string;
  minStock: string;
  expiryDate: string;
  supplierId: string;
}

const emptyForm = (): ProductFormState => ({
  productId: '',
  name: '',
  category: 'Grains & Staples',
  barcode: '',
  unit: 'pack',
  purchasePrice: '',
  sellingPrice: '',
  quantity: '',
  minStock: '10',
  expiryDate: addDaysISO(180),
  supplierId: '',
});

export function ProductsView({
  products,
  suppliers,
  activeRole,
  userUid,
  onRefresh,
}: ProductsViewProps) {
  const canEdit = activeRole === 'manager' || activeRole === 'stock_manager';
  const canDelete = activeRole === 'manager';

  const [queryText, setQueryText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.productId.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, queryText, categoryFilter]);

  const openAdd = () => {
    setEditingProduct(null);
    setForm(emptyForm());
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setForm({
      productId: p.productId,
      name: p.name,
      category: p.category,
      barcode: p.barcode,
      unit: p.unit,
      purchasePrice: String(p.purchasePrice),
      sellingPrice: String(p.sellingPrice),
      quantity: String(p.quantity),
      minStock: String(p.minStock),
      expiryDate: p.expiryDate,
      supplierId: p.supplierId || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const productId = form.productId.trim();
    const name = form.name.trim();
    const barcode = form.barcode.trim();
    const unit = form.unit.trim();
    const expiryDate = form.expiryDate.trim();
    const purchasePrice = Number(form.purchasePrice);
    const sellingPrice = Number(form.sellingPrice);
    const quantity = Number(form.quantity);
    const minStock = Number(form.minStock);

    if (
      !productId ||
      !name ||
      !barcode ||
      !unit ||
      form.purchasePrice === '' ||
      form.sellingPrice === '' ||
      form.quantity === '' ||
      form.minStock === '' ||
      !expiryDate
    ) {
      setFormError('Please fill in all required product fields.');
      return;
    }

    if (
      productId.length < FIELD_LIMITS.productIdMin ||
      productId.length > FIELD_LIMITS.productIdMax ||
      !PRODUCT_ID_PATTERN.test(productId)
    ) {
      setFormError('Product ID must be 2-32 characters using only letters, numbers, dashes, or underscores.');
      return;
    }

    if (!editingProduct && products.some((p) => p.productId.toLowerCase() === productId.toLowerCase())) {
      setFormError(`Product ID "${productId}" already exists. Use a unique Product ID.`);
      return;
    }

    if (name.length < FIELD_LIMITS.productNameMin || name.length > FIELD_LIMITS.productNameMax) {
      setFormError('Product name must be between 2 and 120 characters.');
      return;
    }

    if (barcode.length < FIELD_LIMITS.barcodeMin || barcode.length > FIELD_LIMITS.barcodeMax || !BARCODE_PATTERN.test(barcode)) {
      setFormError('Barcode must be 4-40 characters using letters, numbers, or dashes.');
      return;
    }

    if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
      setFormError('Purchase price cannot be negative.');
      return;
    }
    if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
      setFormError('Selling price cannot be negative.');
      return;
    }
    if (!Number.isFinite(quantity) || quantity < 0) {
      setFormError('Stock quantity cannot be negative.');
      return;
    }
    if (!Number.isFinite(minStock) || minStock < 0) {
      setFormError('Minimum stock level cannot be negative.');
      return;
    }
    if (!ISO_DATE_PATTERN.test(expiryDate)) {
      setFormError('Please choose a valid expiry date.');
      return;
    }

    setSaving(true);
    try {
      if (editingProduct) {
        const ref = doc(db, 'products', editingProduct.productId);
        await updateDoc(ref, {
          name,
          category: form.category,
          barcode,
          unit: unit.slice(0, FIELD_LIMITS.unitMax),
          purchasePrice,
          sellingPrice,
          quantity,
          minStock,
          expiryDate,
          supplierId: form.supplierId.trim(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const ref = doc(db, 'products', productId);
        await setDoc(ref, {
          productId,
          name,
          category: form.category,
          barcode,
          unit: unit.slice(0, FIELD_LIMITS.unitMax),
          purchasePrice,
          sellingPrice,
          quantity,
          minStock,
          expiryDate,
          supplierId: form.supplierId.trim(),
          createdBy: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, editingProduct ? OperationType.UPDATE : OperationType.CREATE, `products/${productId}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Product) => {
    setDeletingId(p.productId);
    try {
      await deleteDoc(doc(db, 'products', p.productId));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${p.productId}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleExport = () => {
    downloadCSV(
      'clifton-mart-products.csv',
      [
        'Product ID',
        'Name',
        'Category',
        'Barcode',
        'Unit',
        'Purchase Price (PKR)',
        'Selling Price (PKR)',
        'Quantity',
        'Min Stock',
        'Expiry Date',
      ],
      filtered.map((p) => [
        p.productId,
        p.name,
        p.category,
        p.barcode,
        p.unit,
        p.purchasePrice,
        p.sellingPrice,
        p.quantity,
        p.minStock,
        p.expiryDate,
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search ID, name, or barcode..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
          >
            <option value="ALL">All categories</option>
            {PRODUCT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Product
            </button>
          )}
        </div>
      </div>

      {/* Product catalog table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-800">No products match your view</p>
            <p className="text-xs text-slate-500 mt-1">
              {products.length === 0
                ? 'Add your first supermarket SKU (such as Basmati Rice, P101) to get started.'
                : 'Try clearing the search query or selecting a different category.'}
            </p>
            {canEdit && products.length === 0 && (
              <button
                type="button"
                onClick={openAdd}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Product
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">ID</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Barcode</th>
                  <th className="px-4 py-3 text-right">Purchase</th>
                  <th className="px-4 py-3 text-right">Selling</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3">Expiry</th>
                  {canEdit && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const stockStatus = getStockStatus(p);
                  const expiryStatus = getExpiryStatus(p.expiryDate, 30);
                  return (
                    <tr key={p.productId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-slate-900">
                        {p.productId}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">
                          {p.category} · {p.unit}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.barcode}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        {formatPKR(p.purchasePrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatPKR(p.sellingPrice)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-mono tabular-nums font-medium text-slate-900">
                          {p.quantity}
                        </span>
                        <span
                          className={`block text-[11px] font-medium ${
                            stockStatus === 'Out of Stock'
                              ? 'text-red-700'
                              : stockStatus === 'Low Stock'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {stockStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs text-slate-700">{formatDateShort(p.expiryDate)}</span>
                        {expiryStatus !== 'Fresh' && (
                          <span
                            className={`block text-[11px] font-medium ${
                              expiryStatus === 'Expired' ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            {expiryStatus}
                          </span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              aria-label={`Edit ${p.name}`}
                              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                disabled={deletingId === p.productId}
                                onClick={() => void handleDelete(p)}
                                aria-label={`Delete ${p.name}`}
                                className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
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

      {/* Add / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                {editingProduct ? `Edit Product ${editingProduct.productId}` : 'Add New Product'}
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
              {formError && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Product ID *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingProduct)}
                    value={form.productId}
                    onChange={(e) => setForm((prev) => ({ ...prev, productId: e.target.value }))}
                    placeholder="e.g. P101"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Barcode *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.barcode}
                    onChange={(e) => setForm((prev) => ({ ...prev, barcode: e.target.value }))}
                    placeholder="e.g. 896100101001"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Basmati Rice (5 kg)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, category: e.target.value as ProductCategory }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unit *</label>
                  <input
                    type="text"
                    required
                    value={form.unit}
                    onChange={(e) => setForm((prev) => ({ ...prev, unit: e.target.value }))}
                    placeholder="e.g. bag, bottle, pack"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purchase (PKR) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.purchasePrice}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, purchasePrice: e.target.value }))
                    }
                    placeholder="1200"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling (PKR) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.sellingPrice}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, sellingPrice: e.target.value }))
                    }
                    placeholder="1450"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.quantity}
                    onChange={(e) => setForm((prev) => ({ ...prev, quantity: e.target.value }))}
                    placeholder="20"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Min Stock *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.minStock}
                    onChange={(e) => setForm((prev) => ({ ...prev, minStock: e.target.value }))}
                    placeholder="10"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expiry Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.expiryDate}
                    onChange={(e) => setForm((prev) => ({ ...prev, expiryDate: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Supplier (optional)
                  </label>
                  <select
                    value={form.supplierId}
                    onChange={(e) => setForm((prev) => ({ ...prev, supplierId: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">No supplier linked</option>
                    {suppliers.map((s) => (
                      <option key={s.supplierId} value={s.supplierId}>
                        {s.companyName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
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
                  className="px-5 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
