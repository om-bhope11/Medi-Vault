import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePatientBillingTotals,
  canMutatePatientRecords,
  canReadPatientRecord,
  createSeedClinicStore,
  getAllowedImageExtension,
  hashSecret,
  isDeviceApprovedForDoctor,
  isValidIsoDate,
  signSessionToken,
  validateNewDoctorInput,
  validateNewPatientInput,
  verifySecret,
  verifySessionToken,
} from './clinicLogic';

test('scrypt secret hashing and verification work reliably', () => {
  const hash = hashSecret('Doctor@2026');
  assert.equal(verifySecret('Doctor@2026', hash), true);
  assert.equal(verifySecret('WrongPass', hash), false);
});

test('HMAC session tokens verify valid payloads and reject tampering', () => {
  const key = 'test-signing-key-32-bytes-minimum';
  const token = signSessionToken(
    { role: 'patient', userId: 'PAT-1042', displayName: 'Maya Lin-Vance' },
    key
  );
  const decoded = verifySessionToken(token, key);
  assert.ok(decoded);
  assert.equal(decoded.role, 'patient');
  assert.equal(decoded.userId, 'PAT-1042');

  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifySessionToken(tampered, key), null);
});

test('patient DOB validation rejects invalid calendar dates', () => {
  assert.equal(isValidIsoDate('1992-05-14'), true);
  assert.equal(isValidIsoDate('1992-02-30'), false);
  assert.equal(isValidIsoDate('14-05-1992'), false);
});

test('new patient input validation enforces ID format and valid DOB password', () => {
  const bad = validateNewPatientInput({
    patientId: 'x',
    fullName: 'A',
    dateOfBirth: 'not-a-date',
  });
  assert.equal(bad.ok, false);

  const good = validateNewPatientInput({
    patientId: 'pat-2050',
    fullName: 'Priya Nair',
    dateOfBirth: '1995-08-21',
    bloodGroup: 'B+',
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.value.patientId, 'PAT-2050');
  }
});

test('new doctor input validation checks ID, name, department, and password length', () => {
  const shortPw = validateNewDoctorInput({
    doctorId: 'DOC-301',
    fullName: 'Dr. Leo Park',
    department: 'Neurology',
    password: '123',
  });
  assert.equal(shortPw.ok, false);

  const valid = validateNewDoctorInput({
    doctorId: 'DOC-301',
    fullName: 'Dr. Leo Park',
    department: 'Neurology',
    password: 'SecurePassword1',
  });
  assert.equal(valid.ok, true);
});

test('RBAC prevents patients from mutating records or reading other patients', () => {
  assert.equal(canMutatePatientRecords('patient'), false);
  assert.equal(canMutatePatientRecords('admin'), false);
  assert.equal(canMutatePatientRecords('doctor'), true);

  assert.equal(
    canReadPatientRecord({ role: 'patient', userId: 'PAT-1042' }, 'pat-1042'),
    true
  );
  assert.equal(
    canReadPatientRecord({ role: 'patient', userId: 'PAT-1042' }, 'PAT-1088'),
    false
  );
  assert.equal(
    canReadPatientRecord({ role: 'doctor', userId: 'DOC-201' }, 'PAT-1088'),
    true
  );
});

test('device approval check verifies matching approved doctor and deviceId', () => {
  const approvals = [
    {
      requestId: 'REQ-1',
      doctorId: 'DOC-201',
      doctorName: 'Dr. Arthur Davies',
      department: 'Internal Medicine',
      deviceId: 'dev-alpha',
      deviceLabel: 'Chrome on macOS',
      requestedAt: '2026-12-17T10:00:00.000Z',
      status: 'pending' as const,
    },
    {
      requestId: 'REQ-2',
      doctorId: 'DOC-201',
      doctorName: 'Dr. Arthur Davies',
      department: 'Internal Medicine',
      deviceId: 'dev-beta',
      deviceLabel: 'Safari on iPad',
      requestedAt: '2026-12-17T10:05:00.000Z',
      reviewedAt: '2026-12-17T10:06:00.000Z',
      status: 'approved' as const,
    },
  ];
  assert.equal(isDeviceApprovedForDoctor(approvals, 'DOC-201', 'dev-alpha'), false);
  assert.equal(isDeviceApprovedForDoctor(approvals, 'DOC-201', 'dev-beta'), true);
});

test('image upload MIME allowlist and billing summary math work accurately', () => {
  assert.equal(getAllowedImageExtension('image/png'), '.png');
  assert.equal(getAllowedImageExtension('image/svg+xml'), null);

  const seed = createSeedClinicStore();
  const pat = seed.patients[0];
  const totals = calculatePatientBillingTotals(pat.documents);
  assert.equal(totals.receiptCount, 2);
  assert.equal(totals.billCount, 1);
  assert.equal(totals.totalBilled, 485.33);
  assert.equal(totals.totalPaid, 485.33);
});
