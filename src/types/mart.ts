import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'manager' | 'cashier' | 'stock_manager' | 'pending';
export type ActiveRoleView = 'manager' | 'cashier' | 'stock_manager';

export type NavSection =
  | 'dashboard'
  | 'products'
  | 'billing'
  | 'inventory'
  | 'customers'
  | 'purchases'
  | 'suppliers'
  | 'employees'
  | 'reports';

export const PRODUCT_CATEGORIES = [
  'Grains & Staples',
  'Oil & Ghee',
  'Spices & Masala',
  'Dairy & Eggs',
  'Beverages',
  'Snacks & Bakery',
  'Personal Care',
  'Household',
  'Produce',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const PAYMENT_METHODS = [
  'Cash',
  'Card',
  'Easypaisa',
  'JazzCash',
  'Bank Transfer',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const EMPLOYEE_SHIFTS = ['Morning', 'Evening', 'Full Day'] as const;
export type EmployeeShift = (typeof EMPLOYEE_SHIFTS)[number];

export const EMPLOYEE_STATUSES = ['Active', 'Inactive'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Product {
  productId: string;
  name: string;
  category: ProductCategory;
  barcode: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  minStock: number;
  expiryDate: string;
  supplierId: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Customer {
  customerId: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  totalSpent: number;
  visits: number;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Supplier {
  supplierId: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  category: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Employee {
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  role: ActiveRoleView;
  shift: EmployeeShift;
  salary: number;
  status: EmployeeStatus;
  joinedDate: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface SaleLineItem {
  productId: string;
  name: string;
  unit: string;
  qty: number;
  unitPrice: number;
  purchasePrice: number;
  lineTotal: number;
}

export interface Sale {
  id?: string;
  invoiceNumber: string;
  cashierUid: string;
  cashierName: string;
  customerId: string;
  customerName: string;
  items: SaleLineItem[];
  itemCount: number;
  subtotal: number;
  discount: number;
  total: number;
  estimatedProfit: number;
  paymentMethod: PaymentMethod;
  amountTendered: number;
  changeDue: number;
  saleDate: string;
  saleMonth: string;
  createdAt?: Timestamp | unknown;
}

export interface Purchase {
  id?: string;
  purchaseNumber: string;
  supplierId: string;
  supplierName: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  expiryDate: string;
  recordedByUid: string;
  recordedByName: string;
  purchaseDate: string;
  purchaseMonth: string;
  notes: string;
  createdAt?: Timestamp | unknown;
}
