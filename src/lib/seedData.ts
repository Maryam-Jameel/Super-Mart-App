import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { addDaysISO, getCurrentMonthISO, getTodayISO } from './validation';

export async function seedSampleStore(actorUid: string, actorName: string): Promise<'seeded' | 'already_seeded'> {
  const metaRef = doc(db, 'meta', 'seed');
  try {
    const existingMeta = await getDoc(metaRef);
    if (existingMeta.exists() && existingMeta.data()?.seeded === true) {
      return 'already_seeded';
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'meta/seed');
  }

  const today = getTodayISO();
  const thisMonth = getCurrentMonthISO();
  const twoDaysAgo = addDaysISO(-2);
  const fiveDaysAgo = addDaysISO(-5);

  const suppliers = [
    {
      supplierId: 'SUP-01',
      companyName: 'Sindh Grain Mills',
      contactPerson: 'Kamran Siddiqui',
      phone: '0300-2145689',
      email: 'orders@sindhgrain.example',
      address: 'SITE Industrial Area, Karachi',
      category: 'Grains & Staples',
    },
    {
      supplierId: 'SUP-02',
      companyName: 'Karachi Fresh Dairy Co.',
      contactPerson: 'Tariq Mahmood',
      phone: '0321-8841203',
      email: 'dispatch@karachidairy.example',
      address: 'Korangi Sector 15, Karachi',
      category: 'Dairy & Eggs',
    },
    {
      supplierId: 'SUP-03',
      companyName: 'Coastal Consumer Distributors',
      contactPerson: 'Salman Qureshi',
      phone: '0333-4490127',
      email: 'supply@coastaldist.example',
      address: 'Jodia Bazaar, Karachi',
      category: 'Oil, Spices & Household',
    },
  ];

  const products = [
    {
      productId: 'P101',
      name: 'Basmati Rice (5 kg)',
      category: 'Grains & Staples',
      barcode: '896100101001',
      unit: 'bag',
      purchasePrice: 1200,
      sellingPrice: 1450,
      quantity: 20,
      minStock: 8,
      expiryDate: addDaysISO(240),
      supplierId: 'SUP-01',
    },
    {
      productId: 'P102',
      name: 'Canola Cooking Oil (3 L)',
      category: 'Oil & Ghee',
      barcode: '896100102004',
      unit: 'bottle',
      purchasePrice: 1520,
      sellingPrice: 1750,
      quantity: 14,
      minStock: 10,
      expiryDate: addDaysISO(180),
      supplierId: 'SUP-03',
    },
    {
      productId: 'P103',
      name: 'Fine Wheat Flour (10 kg)',
      category: 'Grains & Staples',
      barcode: '896100103007',
      unit: 'bag',
      purchasePrice: 1380,
      sellingPrice: 1600,
      quantity: 6,
      minStock: 10,
      expiryDate: addDaysISO(90),
      supplierId: 'SUP-01',
    },
    {
      productId: 'P104',
      name: 'Full Cream Milk (1 L)',
      category: 'Dairy & Eggs',
      barcode: '896100104012',
      unit: 'carton',
      purchasePrice: 280,
      sellingPrice: 330,
      quantity: 32,
      minStock: 15,
      expiryDate: addDaysISO(12),
      supplierId: 'SUP-02',
    },
    {
      productId: 'P105',
      name: 'Black Leaf Tea (900 g)',
      category: 'Beverages',
      barcode: '896100105019',
      unit: 'pack',
      purchasePrice: 1480,
      sellingPrice: 1720,
      quantity: 18,
      minStock: 8,
      expiryDate: addDaysISO(300),
      supplierId: 'SUP-03',
    },
    {
      productId: 'P106',
      name: 'Biryani Spice Mix (100 g)',
      category: 'Spices & Masala',
      barcode: '896100106025',
      unit: 'box',
      purchasePrice: 115,
      sellingPrice: 150,
      quantity: 45,
      minStock: 15,
      expiryDate: addDaysISO(210),
      supplierId: 'SUP-03',
    },
    {
      productId: 'P107',
      name: 'White Refined Sugar (2 kg)',
      category: 'Grains & Staples',
      barcode: '896100107031',
      unit: 'pack',
      purchasePrice: 290,
      sellingPrice: 340,
      quantity: 7,
      minStock: 12,
      expiryDate: addDaysISO(365),
      supplierId: 'SUP-01',
    },
    {
      productId: 'P108',
      name: 'Farm Fresh Eggs (Dozen)',
      category: 'Dairy & Eggs',
      barcode: '896100108048',
      unit: 'dozen',
      purchasePrice: 310,
      sellingPrice: 370,
      quantity: 22,
      minStock: 10,
      expiryDate: addDaysISO(7),
      supplierId: 'SUP-02',
    },
    {
      productId: 'P109',
      name: 'Red Lentils Masoor (1 kg)',
      category: 'Grains & Staples',
      barcode: '896100109052',
      unit: 'pack',
      purchasePrice: 280,
      sellingPrice: 340,
      quantity: 28,
      minStock: 10,
      expiryDate: addDaysISO(150),
      supplierId: 'SUP-01',
    },
    {
      productId: 'P110',
      name: 'Lemon Dishwash Liquid (500 ml)',
      category: 'Household',
      barcode: '896100110066',
      unit: 'bottle',
      purchasePrice: 260,
      sellingPrice: 325,
      quantity: 4,
      minStock: 8,
      expiryDate: addDaysISO(400),
      supplierId: 'SUP-03',
    },
  ];

  const customers = [
    {
      customerId: 'CUST-101',
      name: 'Ayesha Raza',
      phone: '0301-7623410',
      email: 'ayesha.raza@example.com',
      address: 'Block 4, Clifton, Karachi',
      totalSpent: 14850,
      visits: 4,
    },
    {
      customerId: 'CUST-102',
      name: 'Farhan Ahmed',
      phone: '0322-9104823',
      email: 'farhan.ahmed@example.com',
      address: 'DHA Phase 5, Karachi',
      totalSpent: 9420,
      visits: 3,
    },
    {
      customerId: 'CUST-103',
      name: 'Nadia Hussain',
      phone: '0334-5581920',
      email: 'nadia.h@example.com',
      address: 'Bath Island, Clifton, Karachi',
      totalSpent: 6150,
      visits: 2,
    },
  ];

  const employees = [
    {
      employeeId: 'EMP-01',
      fullName: actorName || 'Imran Malik',
      email: 'manager@cliftonmart.example',
      phone: '0300-1122334',
      role: 'manager',
      shift: 'Full Day',
      salary: 120000,
      status: 'Active',
      joinedDate: '2024-01-15',
    },
    {
      employeeId: 'EMP-02',
      fullName: 'Sana Iqbal',
      email: 'sana.cashier@cliftonmart.example',
      phone: '0321-4455667',
      role: 'cashier',
      shift: 'Morning',
      salary: 45000,
      status: 'Active',
      joinedDate: '2024-06-01',
    },
    {
      employeeId: 'EMP-03',
      fullName: 'Bilal Sheikh',
      email: 'bilal.stock@cliftonmart.example',
      phone: '0333-7788990',
      role: 'stock_manager',
      shift: 'Evening',
      salary: 58000,
      status: 'Active',
      joinedDate: '2024-03-10',
    },
  ];

  const sales = [
    {
      invoiceNumber: 'INV-2001',
      cashierUid: actorUid,
      cashierName: actorName,
      customerId: 'CUST-101',
      customerName: 'Ayesha Raza',
      items: [
        { productId: 'P101', name: 'Basmati Rice (5 kg)', unit: 'bag', qty: 4, unitPrice: 1450, purchasePrice: 1200, lineTotal: 5800 },
        { productId: 'P102', name: 'Canola Cooking Oil (3 L)', unit: 'bottle', qty: 3, unitPrice: 1750, purchasePrice: 1520, lineTotal: 5250 },
      ],
      itemCount: 7,
      subtotal: 11050,
      discount: 250,
      total: 10800,
      estimatedProfit: 1440,
      paymentMethod: 'Card',
      amountTendered: 10800,
      changeDue: 0,
      saleDate: today,
      saleMonth: thisMonth,
    },
    {
      invoiceNumber: 'INV-2002',
      cashierUid: actorUid,
      cashierName: actorName,
      customerId: 'CUST-102',
      customerName: 'Farhan Ahmed',
      items: [
        { productId: 'P105', name: 'Black Leaf Tea (900 g)', unit: 'pack', qty: 2, unitPrice: 1720, purchasePrice: 1480, lineTotal: 3440 },
        { productId: 'P104', name: 'Full Cream Milk (1 L)', unit: 'carton', qty: 6, unitPrice: 330, purchasePrice: 280, lineTotal: 1980 },
        { productId: 'P108', name: 'Farm Fresh Eggs (Dozen)', unit: 'dozen', qty: 2, unitPrice: 370, purchasePrice: 310, lineTotal: 740 },
      ],
      itemCount: 10,
      subtotal: 6160,
      discount: 160,
      total: 6000,
      estimatedProfit: 740,
      paymentMethod: 'Cash',
      amountTendered: 6500,
      changeDue: 500,
      saleDate: today,
      saleMonth: thisMonth,
    },
    {
      invoiceNumber: 'INV-2003',
      cashierUid: actorUid,
      cashierName: actorName,
      customerId: '',
      customerName: 'Walk-in Customer',
      items: [
        { productId: 'P103', name: 'Fine Wheat Flour (10 kg)', unit: 'bag', qty: 3, unitPrice: 1600, purchasePrice: 1380, lineTotal: 4800 },
        { productId: 'P109', name: 'Red Lentils Masoor (1 kg)', unit: 'pack', qty: 5, unitPrice: 340, purchasePrice: 280, lineTotal: 1700 },
        { productId: 'P106', name: 'Biryani Spice Mix (100 g)', unit: 'box', qty: 6, unitPrice: 150, purchasePrice: 115, lineTotal: 900 },
      ],
      itemCount: 14,
      subtotal: 7400,
      discount: 200,
      total: 7200,
      estimatedProfit: 970,
      paymentMethod: 'JazzCash',
      amountTendered: 7200,
      changeDue: 0,
      saleDate: twoDaysAgo,
      saleMonth: twoDaysAgo.slice(0, 7),
    },
    {
      invoiceNumber: 'INV-2004',
      cashierUid: actorUid,
      cashierName: actorName,
      customerId: 'CUST-103',
      customerName: 'Nadia Hussain',
      items: [
        { productId: 'P101', name: 'Basmati Rice (5 kg)', unit: 'bag', qty: 2, unitPrice: 1450, purchasePrice: 1200, lineTotal: 2900 },
        { productId: 'P107', name: 'White Refined Sugar (2 kg)', unit: 'pack', qty: 4, unitPrice: 340, purchasePrice: 290, lineTotal: 1360 },
        { productId: 'P110', name: 'Lemon Dishwash Liquid (500 ml)', unit: 'bottle', qty: 3, unitPrice: 325, purchasePrice: 260, lineTotal: 975 },
      ],
      itemCount: 9,
      subtotal: 5235,
      discount: 135,
      total: 5100,
      estimatedProfit: 760,
      paymentMethod: 'Easypaisa',
      amountTendered: 5100,
      changeDue: 0,
      saleDate: fiveDaysAgo,
      saleMonth: fiveDaysAgo.slice(0, 7),
    },
  ];

  const purchases = [
    {
      purchaseNumber: 'PO-3001',
      supplierId: 'SUP-01',
      supplierName: 'Sindh Grain Mills',
      productId: 'P101',
      productName: 'Basmati Rice (5 kg)',
      quantity: 25,
      unitCost: 1200,
      totalCost: 30000,
      expiryDate: addDaysISO(240),
      purchaseDate: fiveDaysAgo,
      purchaseMonth: fiveDaysAgo.slice(0, 7),
      notes: 'Monthly staple grain restock',
    },
    {
      purchaseNumber: 'PO-3002',
      supplierId: 'SUP-02',
      supplierName: 'Karachi Fresh Dairy Co.',
      productId: 'P104',
      productName: 'Full Cream Milk (1 L)',
      quantity: 40,
      unitCost: 280,
      totalCost: 11200,
      expiryDate: addDaysISO(12),
      purchaseDate: twoDaysAgo,
      purchaseMonth: twoDaysAgo.slice(0, 7),
      notes: 'Morning chilled delivery',
    },
    {
      purchaseNumber: 'PO-3003',
      supplierId: 'SUP-03',
      supplierName: 'Coastal Consumer Distributors',
      productId: 'P102',
      productName: 'Canola Cooking Oil (3 L)',
      quantity: 20,
      unitCost: 1520,
      totalCost: 30400,
      expiryDate: addDaysISO(180),
      purchaseDate: today,
      purchaseMonth: thisMonth,
      notes: 'Invoice settled via bank transfer',
    },
  ];

  try {
    const batch1 = writeBatch(db);
    suppliers.forEach((s) => {
      batch1.set(doc(db, 'suppliers', s.supplierId), {
        ...s,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    products.forEach((p) => {
      batch1.set(doc(db, 'products', p.productId), {
        ...p,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    customers.forEach((c) => {
      batch1.set(doc(db, 'customers', c.customerId), {
        ...c,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    employees.forEach((e) => {
      batch1.set(doc(db, 'employees', e.employeeId), {
        ...e,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    sales.forEach((sale) => {
      batch1.set(doc(db, 'sales', sale.invoiceNumber), {
        ...sale,
        createdAt: serverTimestamp(),
      });
    });
    batch1.set(metaRef, {
      seeded: true,
      seededBy: actorUid,
      seededAt: serverTimestamp(),
    });
    await batch1.commit();

    const batch2 = writeBatch(db);
    purchases.forEach((po) => {
      batch2.set(doc(db, 'purchases', po.purchaseNumber), {
        ...po,
        recordedByUid: actorUid,
        recordedByName: actorName,
        createdAt: serverTimestamp(),
      });
    });
    await batch2.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedSampleStore');
  }

  return 'seeded';
}
