/**
 * Security Rules Acceptance Test Matrix (Dirty Dozen Verification)
 * Verifies that all 12 adversarial payloads fail with PERMISSION_DENIED
 * against firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Self-Admin Registration',
    operation: 'create',
    path: '/users/attacker1',
    auth: { uid: 'attacker1', email: 'attacker@example.com', email_verified: true },
    payload: { uid: 'attacker1', role: 'admin', displayName: 'Attacker', email: 'attacker@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Privilege Escalation Update',
    operation: 'update',
    path: '/users/cust1',
    auth: { uid: 'cust1', email: 'cust1@example.com', email_verified: true },
    payload: { role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Booking',
    operation: 'create',
    path: '/bookings/bk999',
    auth: { uid: 'cust1', email: 'cust1@example.com', email_verified: true },
    payload: { orderNumber: 'BV-999', customerUid: 'cust1', isFree: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Partner Self-Approval on Create',
    operation: 'create',
    path: '/providers/prov99',
    auth: { uid: 'partner1', email: 'partner1@example.com', email_verified: true },
    payload: { ownerUid: 'partner1', businessName: 'Fake Partner', municipality: 'Zanica', status: 'attivo' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Partner Revenue Tampering',
    operation: 'update',
    path: '/bookings/bk1',
    auth: { uid: 'partner1', email: 'partner1@example.com', email_verified: true },
    payload: { platformGrossRevenue: 0, customerTotal: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-Customer PII Read',
    operation: 'get',
    path: '/users/victim1/private/info',
    auth: { uid: 'cust2', email: 'cust2@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Partner IBAN Theft Attempt',
    operation: 'get',
    path: '/providers/prov1/private/finance',
    auth: { uid: 'cust1', email: 'cust1@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unscoped Bookings List Scrape',
    operation: 'list',
    path: '/bookings',
    auth: { uid: 'cust1', email: 'cust1@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path Variable ID Poisoning',
    operation: 'create',
    path: '/bookings/invalid$$id',
    auth: { uid: 'cust1', email: 'cust1@example.com', email_verified: true },
    payload: { customerUid: 'cust1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unverified Email Admin Spoof',
    operation: 'update',
    path: '/platformSettings/global',
    auth: { uid: 'spoof', email: 'zanottina97@gmail.com', email_verified: false },
    payload: { defaultVehicleCapacity: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal Booking Mutation by Non-Admin',
    operation: 'update',
    path: '/bookings/bk_completed',
    auth: { uid: 'cust1', email: 'cust1@example.com', email_verified: true },
    payload: { status: 'cancellato' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/bookings/bk_forge',
    auth: { uid: 'cust1', email: 'cust1@example.com', email_verified: true },
    payload: { customerUid: 'cust1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
];
