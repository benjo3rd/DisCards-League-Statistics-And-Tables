/**
 * Security Rules Verification Suite (Phase 0 TDD — Dirty Dozen Adversarial Payloads)
 *
 * Designed for @firebase/rules-unit-testing against firestore.rules.
 * Verifies all 12 Dirty Dozen adversarial payloads return PERMISSION_DENIED
 * while authorized verified-admin writes and public isPublic==true reads succeed.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: 'anonymous' | 'nonAdminUser' | 'unverifiedAdminSpoof' | 'verifiedAdmin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  pillar: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated write to /archive/main',
    actor: 'anonymous',
    operation: 'create',
    path: '/archive/main',
    payload: { schemaVersion: 1, isPublic: true },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 4 / Auth Gate',
  },
  {
    id: 2,
    name: 'Non-admin authenticated user update to /archive/main',
    actor: 'nonAdminUser',
    operation: 'update',
    path: '/archive/main',
    payload: { clubsData: ['HACKED FC'] },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 4 / Tiered Identity',
  },
  {
    id: 3,
    name: 'Email spoofing with email_verified == false',
    actor: 'unverifiedAdminSpoof',
    operation: 'update',
    path: '/archive/main',
    payload: { clubsData: ['SPOOF FC'] },
    expected: 'PERMISSION_DENIED',
    pillar: 'Red Team / Email Spoofing Guard',
  },
  {
    id: 4,
    name: 'Self-assigned admin escalation on /admins/{uid}',
    actor: 'nonAdminUser',
    operation: 'create',
    path: '/admins/attacker_uid',
    payload: { role: 'admin' },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 4 / Zero Client RBAC Writes',
  },
  {
    id: 5,
    name: 'Shadow / ghost field injection on /archive/main',
    actor: 'verifiedAdmin',
    operation: 'update',
    path: '/archive/main',
    payload: { isVerified: true, secretFlag: 1 },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 2 / hasOnly Anti-Shadow Guard',
  },
  {
    id: 6,
    name: 'Identity spoofing ownerUid mismatch on create',
    actor: 'verifiedAdmin',
    operation: 'create',
    path: '/clubProfiles/VICE_FC',
    payload: {
      isPublic: true,
      clubName: 'VICE FC',
      emblem: 'sunburst',
      primaryColor: '#ffffff',
      secondaryColor: '#5ef2b3',
      planet: 'Ocean Beach',
      sector: 'Core Worlds',
      ownerUid: 'other_user_uid',
    },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 2 / Identity Integrity',
  },
  {
    id: 7,
    name: 'Immutable createdAt / ownerUid tampering on update',
    actor: 'verifiedAdmin',
    operation: 'update',
    path: '/fullTables/premier_0',
    payload: { ownerUid: 'hijacked_uid', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    pillar: 'Immortal Field Rule',
  },
  {
    id: 8,
    name: 'Backdated client timestamp instead of server request.time',
    actor: 'verifiedAdmin',
    operation: 'create',
    path: '/clubProfiles/BACKDATE_FC',
    payload: { updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    pillar: 'Temporal Integrity',
  },
  {
    id: 9,
    name: 'ID poisoning with invalid characters / >128 chars',
    actor: 'verifiedAdmin',
    operation: 'create',
    path: `/clubProfiles/${'A'.repeat(200)}`,
    payload: { isPublic: true },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 3 / Path Variable Hardening',
  },
  {
    id: 10,
    name: 'Denial-of-Wallet oversized clubsData (>250) or customImage (>300KB)',
    actor: 'verifiedAdmin',
    operation: 'update',
    path: '/archive/main',
    payload: { clubsData: Array.from({ length: 260 }, (_, i) => `CLUB_${i}`) },
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 5 / Total Array Guarding',
  },
  {
    id: 11,
    name: 'Value poisoning invalid primaryColor hex on allowed key',
    actor: 'verifiedAdmin',
    operation: 'update',
    path: '/clubProfiles/VICE_FC',
    payload: { primaryColor: 'not-a-hex-color' },
    expected: 'PERMISSION_DENIED',
    pillar: 'Red Team / Value Poisoning Guard',
  },
  {
    id: 12,
    name: 'Unscoped list query on /admins or without isPublic == true',
    actor: 'anonymous',
    operation: 'list',
    path: '/admins',
    expected: 'PERMISSION_DENIED',
    pillar: 'Pillar 8 / Secure List Queries',
  },
];
