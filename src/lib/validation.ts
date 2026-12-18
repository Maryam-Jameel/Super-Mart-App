import type { Product } from '../types/mart';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const PRODUCT_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
export const BARCODE_PATTERN = /^[A-Za-z0-9-]+$/;
export const ISO_DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const ISO_MONTH_PATTERN = /^[0-9]{4}-[0-9]{2}$/;

export const FIELD_LIMITS = {
  productIdMin: 2,
  productIdMax: 32,
  productNameMin: 2,
  productNameMax: 120,
  barcodeMin: 4,
  barcodeMax: 40,
  unitMin: 1,
  unitMax: 24,
  personNameMin: 2,
  personNameMax: 100,
  companyNameMin: 2,
  companyNameMax: 120,
  phoneMin: 7,
  phoneMax: 24,
  emailMax: 160,
  addressMax: 200,
  categoryMax: 60,
  notesMax: 240,
  maxLineItems: 50,
} as const;

export const ADMIN_EMAIL = 'bba2311402@szabist.pk';

export function formatPKR(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `Rs. ${Math.round(safe).toLocaleString('en-PK')}`;
}

export function formatPKRDecimal(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `Rs. ${safe.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDaysUntilExpiry(expiryDate: string): number {
  if (!ISO_DATE_PATTERN.test(expiryDate)) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${expiryDate}T00:00:00`);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export type StockStatus = 'Out of Stock' | 'Low Stock' | 'In Stock';
export type ExpiryStatus = 'Expired' | 'Expiring Soon' | 'Fresh';

export function getStockStatus(product: Pick<Product, 'quantity' | 'minStock'>): StockStatus {
  if (product.quantity <= 0) return 'Out of Stock';
  if (product.quantity <= product.minStock) return 'Low Stock';
  return 'In Stock';
}

export function getExpiryStatus(expiryDate: string, thresholdDays = 30): ExpiryStatus {
  const days = getDaysUntilExpiry(expiryDate);
  if (days < 0) return 'Expired';
  if (days <= thresholdDays) return 'Expiring Soon';
  return 'Fresh';
}

export function sanitizeId(raw: string): string {
  return raw.trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
}

export function generateCode(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${stamp}${rand}`.slice(0, 32);
}

export function formatDateShort(isoDate: string): string {
  if (!ISO_DATE_PATTERN.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'manager':
      return 'Manager';
    case 'cashier':
      return 'Cashier';
    case 'stock_manager':
      return 'Stock Manager';
    default:
      return 'Pending Approval';
  }
}

export const ROLE_AVATARS = {
  manager: '/src/assets/images/avatar_manager_1797609756851.jpg',
  cashier: '/src/assets/images/avatar_cashier_1797609754070.jpg',
  stock_manager: '/src/assets/images/avatar_stock_manager_1797609755234.jpg',
} as const;

export const LOGIN_HERO_IMAGE = '/src/assets/images/login_supermart_interior_1797609755324.jpg';
