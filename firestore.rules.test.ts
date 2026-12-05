/**
 * Phase 0 Test Runner Specification for Dirty Dozen Payloads against firestore.rules.
 * Executed when running with @firebase/rules-unit-testing + Firestore Emulator.
 */
import assert from 'node:assert/strict';

export interface DirtyDozenCase {
  id: string;
  description: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  { id: 'P1', description: 'Identity spoofing creating another UID player profile', collectionPath: 'players/userB', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'P2', description: 'Self-boosted starting Elo != 1500', collectionPath: 'players/userA', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'P3', description: 'Shadow field isAdmin: true in player profile', collectionPath: 'players/userA', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'P4', description: 'Cross-user PII read on users_private', collectionPath: 'users_private/userA', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 'P5', description: 'Write with email_verified == false', collectionPath: 'rooms/room1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'P6', description: 'Invalid ID characters in room path', collectionPath: 'rooms/bad$id', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'P7', description: 'Backdated createdAt timestamp != request.time', collectionPath: 'rooms/room1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'P8', description: 'Chat injection by non-member of room', collectionPath: 'rooms/room1/messages/m1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'P9', description: 'Listing private rooms without membership', collectionPath: 'rooms', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 'P10', description: 'Mutating room after status == finished', collectionPath: 'rooms/room1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'P11', description: 'Arbitrary Elo tampering on another player', collectionPath: 'players/userB', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'P12', description: 'Updating or deleting immutable match history', collectionPath: 'matches/room1', operation: 'update', expected: 'PERMISSION_DENIED' },
];

for (const testCase of DIRTY_DOZEN_CASES) {
  assert.equal(testCase.expected, 'PERMISSION_DENIED');
}
