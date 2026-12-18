import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Menu, RefreshCw, Store } from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { seedSampleStore } from './lib/seedData';
import {
  ADMIN_EMAIL,
  getExpiryStatus,
  getStockStatus,
  roleLabel,
} from './lib/validation';
import type {
  ActiveRoleView,
  Customer,
  Employee,
  NavSection,
  Product,
  Purchase,
  Sale,
  Supplier,
  UserProfile,
} from './types/mart';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ProductsView } from './components/ProductsView';
import { BillingView } from './components/BillingView';
import { InventoryView } from './components/InventoryView';
import { CustomersView } from './components/CustomersView';
import { PurchasesView } from './components/PurchasesView';
import { SuppliersView } from './components/SuppliersView';
import { EmployeesView } from './components/EmployeesView';
import { ReportsView } from './components/ReportsView';

const SECTION_TITLES: Record<NavSection, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Clifton Super Mart · Karachi, PKR' },
  billing: { title: 'Sales & Billing', subtitle: 'Counter POS, discounts, and receipts' },
  products: { title: 'Products', subtitle: 'Catalog SKUs, pricing, and barcodes' },
  inventory: { title: 'Inventory', subtitle: 'Stock valuation, low-stock, and expiry alerts' },
  purchases: { title: 'Stock Purchases', subtitle: 'Record supplier deliveries and restock SKUs' },
  suppliers: { title: 'Suppliers', subtitle: 'Karachi wholesale vendor directory' },
  customers: { title: 'Customers', subtitle: 'Registered shoppers and spend history' },
  employees: { title: 'Employees', subtitle: 'Staff roster, salaries, and access approvals' },
  reports: { title: 'Reports', subtitle: 'Daily and monthly PKR sales & profit analytics' },
};

const ROLE_ALLOWED_SECTIONS: Record<ActiveRoleView, NavSection[]> = {
  manager: ['dashboard', 'billing', 'products', 'inventory', 'purchases', 'suppliers', 'customers', 'employees', 'reports'],
  cashier: ['dashboard', 'billing', 'products', 'inventory', 'customers'],
  stock_manager: ['dashboard', 'products', 'inventory', 'purchases', 'suppliers', 'reports'],
};

function MartApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [selectedLoginRole, setSelectedLoginRole] = useState<ActiveRoleView>('manager');
  const [activeRoleView, setActiveRoleView] = useState<ActiveRoleView>('manager');
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [alreadySeeded, setAlreadySeeded] = useState(false);
  const [preselectProductId, setPreselectProductId] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [appUsers, setAppUsers] = useState<UserProfile[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);

  const isTrueManager = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'manager' || profile.email.toLowerCase() === ADMIN_EMAIL;
  }, [profile]);

  const loadStoreData = useCallback(
    async (resolvedProfile: UserProfile) => {
      if (resolvedProfile.role === 'pending') return;
      setDataLoading(true);
      try {
        const isMgr =
          resolvedProfile.role === 'manager' ||
          resolvedProfile.email.toLowerCase() === ADMIN_EMAIL;
        const canReadCustomers = isMgr || resolvedProfile.role === 'cashier';

        const [prodSnap, salesSnap, purSnap, supSnap, metaSnap] = await Promise.all([
          getDocs(query(collection(db, 'products'), limit(200))),
          getDocs(query(collection(db, 'sales'), limit(200))),
          getDocs(query(collection(db, 'purchases'), limit(200))),
          getDocs(query(collection(db, 'suppliers'), limit(100))),
          getDoc(doc(db, 'meta', 'seed')),
        ]);

        const loadedProducts = prodSnap.docs
          .map((d) => d.data() as Product)
          .sort((a, b) => a.productId.localeCompare(b.productId));
        const loadedSales = salesSnap.docs
          .map((d) => ({ ...(d.data() as Sale), id: d.id }))
          .sort((a, b) => b.saleDate.localeCompare(a.saleDate) || b.invoiceNumber.localeCompare(a.invoiceNumber));
        const loadedPurchases = purSnap.docs
          .map((d) => ({ ...(d.data() as Purchase), id: d.id }))
          .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate) || b.purchaseNumber.localeCompare(a.purchaseNumber));
        const loadedSuppliers = supSnap.docs
          .map((d) => d.data() as Supplier)
          .sort((a, b) => a.companyName.localeCompare(b.companyName));

        setProducts(loadedProducts);
        setSales(loadedSales);
        setPurchases(loadedPurchases);
        setSuppliers(loadedSuppliers);
        setAlreadySeeded(metaSnap.exists() && metaSnap.data()?.seeded === true);

        if (canReadCustomers) {
          const custSnap = await getDocs(query(collection(db, 'customers'), limit(200)));
          setCustomers(
            custSnap.docs
              .map((d) => d.data() as Customer)
              .sort((a, b) => a.name.localeCompare(b.name))
          );
        } else {
          setCustomers([]);
        }

        if (isMgr) {
          const [empSnap, usersSnap] = await Promise.all([
            getDocs(query(collection(db, 'employees'), limit(100))),
            getDocs(query(collection(db, 'users'), limit(100))),
          ]);
          setEmployees(
            empSnap.docs
              .map((d) => d.data() as Employee)
              .sort((a, b) => a.fullName.localeCompare(b.fullName))
          );
          setAppUsers(
            usersSnap.docs
              .map((d) => d.data() as UserProfile)
              .sort((a, b) => a.displayName.localeCompare(b.displayName))
          );
        } else {
          setEmployees([]);
          setAppUsers([]);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'storeData');
      } finally {
        setDataLoading(false);
      }
    },
    []
  );

  const ensureProfile = useCallback(async (user: User, preferredView?: ActiveRoleView) => {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const isAdmin =
      user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL;

    let resolved: UserProfile;
    if (snap.exists()) {
      resolved = snap.data() as UserProfile;
    } else {
      const assignedRole = isAdmin ? 'manager' : 'pending';
      resolved = {
        uid: user.uid,
        email: user.email || 'unknown@example.com',
        displayName: (user.displayName || user.email?.split('@')[0] || 'Staff Member').slice(0, 100),
        role: assignedRole,
      };
      try {
        await setDoc(userRef, {
          ...resolved,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
      }
    }

    setProfile(resolved);
    if (resolved.role === 'manager' || isAdmin) {
      setActiveRoleView(preferredView || 'manager');
    } else if (resolved.role === 'cashier' || resolved.role === 'stock_manager') {
      setActiveRoleView(resolved.role);
    }
    await loadStoreData(resolved);
  }, [loadStoreData]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user) {
        void ensureProfile(user).finally(() => setAuthReady(true));
      } else {
        setProfile(null);
        setProducts([]);
        setSales([]);
        setPurchases([]);
        setCustomers([]);
        setSuppliers([]);
        setEmployees([]);
        setAppUsers([]);
        setAuthReady(true);
      }
    });
    return unsub;
  }, [ensureProfile]);

  useEffect(() => {
    const allowed = ROLE_ALLOWED_SECTIONS[activeRoleView];
    if (!allowed.includes(activeSection)) {
      setActiveSection('dashboard');
    }
  }, [activeRoleView, activeSection]);

  const handleGoogleSignIn = async () => {
    setLoginError(null);
    setLoginLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await ensureProfile(cred.user, selectedLoginRole);
        setActiveSection(
          selectedLoginRole === 'cashier'
            ? 'billing'
            : selectedLoginRole === 'stock_manager'
            ? 'inventory'
            : 'dashboard'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setLoginError('Sign-in failed. Please allow popups and try again.');
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveSection('dashboard');
  };

  const handleSeedSampleData = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await seedSampleStore(profile.uid, profile.displayName);
      await loadStoreData(profile);
    } finally {
      setSeeding(false);
    }
  };

  const handleRefresh = async () => {
    if (profile) {
      await loadStoreData(profile);
    }
  };

  const alertCount = useMemo(() => {
    return products.filter(
      (p) => getStockStatus(p) !== 'In Stock' || getExpiryStatus(p.expiryDate, 30) !== 'Fresh'
    ).length;
  }, [products]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading Clifton Super Mart...</div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <LoginScreen
        selectedRole={selectedLoginRole}
        onSelectRole={setSelectedLoginRole}
        onGoogleSignIn={handleGoogleSignIn}
        loading={loginLoading}
        error={loginError}
      />
    );
  }

  if (profile.role === 'pending' && !isTrueManager) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
          <div className="mx-auto w-11 h-11 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center mb-4">
            <Store className="w-5 h-5" />
          </div>
          <h1 className="font-display text-lg font-semibold text-slate-900 mb-2">
            Awaiting Manager Approval
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Your account (<span className="font-medium text-slate-900">{profile.email}</span>) has
            been registered. Ask the store Manager to assign your Cashier or Stock Manager role in
            the Employees panel.
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const headerInfo = SECTION_TITLES[activeSection];

  return (
    <div className="min-h-screen flex bg-[#F7F8FA]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        activeRole={activeRoleView}
        canSwitchRole={isTrueManager}
        onSwitchRole={(role) => setActiveRoleView(role)}
        userName={profile.displayName}
        userEmail={profile.email}
        onSignOut={() => void handleSignOut()}
        alertCount={alertCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-semibold text-slate-900 truncate">
                {headerInfo.title}
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {headerInfo.subtitle} · {roleLabel(activeRoleView)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={dataLoading}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              products={products}
              sales={sales}
              activeRole={activeRoleView}
              canSeed={isTrueManager}
              seeding={seeding}
              alreadySeeded={alreadySeeded}
              onSeedSampleData={handleSeedSampleData}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'products' && (
            <ProductsView
              products={products}
              suppliers={suppliers}
              activeRole={activeRoleView}
              userUid={profile.uid}
              onRefresh={handleRefresh}
            />
          )}

          {activeSection === 'billing' && (
            <BillingView
              products={products}
              customers={customers}
              sales={sales}
              cashierUid={profile.uid}
              cashierName={profile.displayName}
              onRefresh={handleRefresh}
            />
          )}

          {activeSection === 'inventory' && (
            <InventoryView
              products={products}
              activeRole={activeRoleView}
              onRestockProduct={(id) => {
                setPreselectProductId(id);
                setActiveSection('purchases');
              }}
            />
          )}

          {activeSection === 'customers' && (
            <CustomersView
              customers={customers}
              activeRole={activeRoleView}
              userUid={profile.uid}
              onRefresh={handleRefresh}
            />
          )}

          {activeSection === 'purchases' && (
            <PurchasesView
              products={products}
              suppliers={suppliers}
              purchases={purchases}
              userUid={profile.uid}
              userName={profile.displayName}
              preselectedProductId={preselectProductId}
              onClearPreselect={() => setPreselectProductId(null)}
              onRefresh={handleRefresh}
            />
          )}

          {activeSection === 'suppliers' && (
            <SuppliersView
              suppliers={suppliers}
              activeRole={activeRoleView}
              userUid={profile.uid}
              onRefresh={handleRefresh}
            />
          )}

          {activeSection === 'employees' && isTrueManager && (
            <EmployeesView
              employees={employees}
              appUsers={appUsers}
              currentUid={profile.uid}
              onRefresh={handleRefresh}
            />
          )}

          {activeSection === 'reports' && (
            <ReportsView products={products} sales={sales} purchases={purchases} />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MartApp />
    </ErrorBoundary>
  );
}
