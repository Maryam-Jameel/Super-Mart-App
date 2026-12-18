# Security Specification — Clifton Super Mart

## 1. Data Invariants
1. All writes require an authenticated user with `email_verified == true`.
2. RBAC authority is derived from `/users/{uid}` (never from client-supplied claims) or the bootstrapped admin email `bba2311402@szabist.pk` with `email_verified == true`.
3. Self-created non-admin `/users/{uid}` profiles are strictly pinned to `role: 'pending'`; users cannot self-assign `manager`, `cashier`, or `stock_manager`.
4. Product IDs serve as document IDs matching `^[A-Za-z0-9_\-]+$`, preventing duplicate IDs and ID poisoning.
5. Product prices (`purchasePrice`, `sellingPrice`), `quantity`, and `minStock` must be non-negative finite numbers.
6. Sales invoices have immutable financial fields after creation (`total`, `subtotal`, `discount`, `estimatedProfit`, `items`, `cashierUid`, `createdAt`) and strictly bounded `items` arrays (1 to 50 items).
7. Stock purchases reference an existing product (`exists(/databases/$(database)/documents/products/$(incoming().productId))`) and must have positive `quantity` and non-negative `unitCost`.
8. Employee PII and salary records in `/employees/{employeeId}` are strictly restricted to Managers.
9. User profile PII in `/users/{userId}` is strictly restricted to the owning user or Managers.
10. Timestamps (`createdAt`, `updatedAt`, `seededAt`) must equal `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Product Read**: `GET /products/P101` with `auth: null`.
2. **Self-Assigned Manager Role**: `CREATE /users/u2` with `{ uid: 'u2', email: 'x@example.com', displayName: 'X', role: 'manager', createdAt: now, updatedAt: now }`.
3. **Spoofed Admin Email (Unverified)**: `CREATE /products/P999` with `auth: { email: 'bba2311402@szabist.pk', email_verified: false }`.
4. **Shadow Field Injection on Product**: `CREATE /products/P102` with extra field `isFeatured: true`.
5. **Negative Selling Price**: `CREATE /products/P103` with `sellingPrice: -500`.
6. **Negative Stock Quantity**: `UPDATE /products/P101` with `quantity: -4`.
7. **ID Poisoning**: `CREATE /products/` + 200-char ID string.
8. **Cashier Deleting Product**: `DELETE /products/P101` as a user with `role: 'cashier'`.
9. **Cashier Reading Employee Salaries**: `LIST /employees` as a user with `role: 'cashier'`.
10. **Forged Sale Cashier UID**: `CREATE /sales/INV-999` with `cashierUid: 'other-uid'`.
11. **Oversized Sale Line Items Array**: `CREATE /sales/INV-998` with `items.length === 60`.
12. **Mutating Completed Sale Total**: `UPDATE /sales/INV-1001` with `total: 1` as a cashier.
