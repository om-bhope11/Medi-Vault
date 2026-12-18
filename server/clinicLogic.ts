import crypto from 'node:crypto';
import type {
  AuditLogEntry,
  BillingDocument,
  DoctorApprovalRequest,
  DoctorPublicProfile,
  PatientRecord,
  UserRole,
} from '../src/shared/types';

export interface DoctorAccount extends DoctorPublicProfile {
  passwordHash: string;
}

export interface ClinicDatabase {
  adminPasswordHash: string | null;
  doctors: DoctorAccount[];
  patients: PatientRecord[];
  approvals: DoctorApprovalRequest[];
  auditLogs: AuditLogEntry[];
}

export interface SessionTokenPayload {
  role: UserRole;
  userId: string;
  displayName: string;
  deviceId?: string;
  exp: number;
}

export function hashSecret(secret: string, saltHex?: string): string {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(
  payload: Omit<SessionTokenPayload, 'exp'>,
  signingKey: string,
  ttlMs = 12 * 60 * 60 * 1000
): string {
  const fullPayload: SessionTokenPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', signingKey)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  signingKey: string
): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', signingKey)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.role || !parsed.userId || !parsed.displayName) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function normalizeId(raw: string): string {
  return raw.trim().toUpperCase();
}

export function validateNewPatientInput(input: {
  patientId?: string;
  fullName?: string;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  phone?: string;
  primaryCondition?: string;
}): { ok: true; value: Required<typeof input> } | { ok: false; error: string } {
  const patientId = normalizeId(input.patientId ?? '');
  const fullName = (input.fullName ?? '').trim();
  const dateOfBirth = (input.dateOfBirth ?? '').trim();
  const gender = (input.gender ?? 'Unspecified').trim();
  const bloodGroup = (input.bloodGroup ?? 'O+').trim();
  const phone = (input.phone ?? '').trim();
  const primaryCondition = (input.primaryCondition ?? 'General Consultation').trim();

  if (!/^[A-Z0-9-]{3,24}$/.test(patientId)) {
    return {
      ok: false,
      error: 'Patient ID must be 3–24 characters using letters, numbers, or hyphens (e.g. PAT-1050).',
    };
  }
  if (fullName.length < 2 || fullName.length > 80) {
    return { ok: false, error: 'Patient full name must be between 2 and 80 characters.' };
  }
  if (!isValidIsoDate(dateOfBirth)) {
    return {
      ok: false,
      error: 'Date of Birth (used as patient password) must be a valid YYYY-MM-DD date.',
    };
  }
  return {
    ok: true,
    value: {
      patientId,
      fullName,
      dateOfBirth,
      gender,
      bloodGroup,
      phone,
      primaryCondition,
    },
  };
}

export function validateNewDoctorInput(input: {
  doctorId?: string;
  fullName?: string;
  department?: string;
  specialization?: string;
  licenseNumber?: string;
  password?: string;
}): { ok: true } | { ok: false; error: string } {
  const doctorId = normalizeId(input.doctorId ?? '');
  const fullName = (input.fullName ?? '').trim();
  const department = (input.department ?? '').trim();
  const password = input.password ?? '';

  if (!/^[A-Z0-9-]{3,24}$/.test(doctorId)) {
    return {
      ok: false,
      error: 'Doctor ID must be 3–24 characters using letters, numbers, or hyphens (e.g. DOC-205).',
    };
  }
  if (fullName.length < 3 || fullName.length > 80) {
    return { ok: false, error: 'Doctor name must be between 3 and 80 characters.' };
  }
  if (department.length < 2 || department.length > 60) {
    return { ok: false, error: 'Department is required.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Doctor password must be at least 6 characters.' };
  }
  return { ok: true };
}

export function canMutatePatientRecords(role: UserRole): boolean {
  return role === 'doctor';
}

export function canReadPatientRecord(
  session: Pick<SessionTokenPayload, 'role' | 'userId'>,
  targetPatientId: string
): boolean {
  if (session.role === 'doctor') return true;
  if (session.role === 'patient') {
    return normalizeId(session.userId) === normalizeId(targetPatientId);
  }
  return false;
}

export function isDeviceApprovedForDoctor(
  approvals: DoctorApprovalRequest[],
  doctorId: string,
  deviceId: string
): boolean {
  const normDoc = normalizeId(doctorId);
  return approvals.some(
    (req) =>
      normalizeId(req.doctorId) === normDoc &&
      req.deviceId === deviceId &&
      req.status === 'approved'
  );
}

export function getAllowedImageExtension(mimeType: string): string | null {
  switch (mimeType.toLowerCase()) {
    case 'image/jpeg':
    case 'image/jpg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    default:
      return null;
  }
}

export function calculatePatientBillingTotals(documents: BillingDocument[]): {
  totalBilled: number;
  totalPaid: number;
  receiptCount: number;
  billCount: number;
} {
  let totalBilled = 0;
  let totalPaid = 0;
  let receiptCount = 0;
  let billCount = 0;

  for (const doc of documents) {
    totalBilled += doc.amount;
    if (doc.status === 'Paid' || doc.status === 'Insurance Covered') {
      totalPaid += doc.amount;
    }
    if (doc.kind === 'receipt') receiptCount += 1;
    if (doc.kind === 'bill') billCount += 1;
  }

  return {
    totalBilled: Math.round(totalBilled * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    receiptCount,
    billCount,
  };
}

export function createSeedClinicStore(): ClinicDatabase {
  const doctors: DoctorAccount[] = [
    {
      doctorId: 'DOC-201',
      fullName: 'Dr. Arthur Davies',
      department: 'Internal Medicine',
      specialization: 'Preventive & Chronic Care',
      licenseNumber: 'MD-88412-CA',
      avatarUrl: '/src/assets/images/doctor_portrait_lead_1797574438565.jpg',
      active: true,
      passwordHash: hashSecret('Doctor@2026'),
    },
    {
      doctorId: 'DOC-202',
      fullName: 'Dr. Sarah Jenkins',
      department: 'Cardiology',
      specialization: 'Non-Invasive Cardiology',
      licenseNumber: 'MD-91045-CA',
      avatarUrl: '/src/assets/images/doctor_portrait_cardio_1797574439568.jpg',
      active: true,
      passwordHash: hashSecret('Cardio@2026'),
    },
  ];

  const patients: PatientRecord[] = [
    {
      patientId: 'PAT-1042',
      fullName: 'Maya Lin-Vance',
      dateOfBirth: '1992-05-14',
      gender: 'Female',
      bloodGroup: 'A+',
      phone: '+1 (415) 555-0194',
      email: 'maya.vance@example.com',
      allergies: ['Penicillin', 'Latex'],
      appointedDoctorId: 'DOC-201',
      appointedDoctorName: 'Dr. Arthur Davies',
      appointedDoctorDepartment: 'Internal Medicine',
      primaryCondition: 'Mild Essential Hypertension & Seasonal Asthma',
      nextAppointment: '2026-12-28',
      createdAt: '2025-09-12T09:30:00.000Z',
      updatedAt: '2026-12-10T14:20:00.000Z',
      vitals: [
        { date: '2026-06-04', systolic: 134, diastolic: 86, heartRate: 78, temperatureC: 36.8 },
        { date: '2026-08-19', systolic: 129, diastolic: 83, heartRate: 75, temperatureC: 36.7 },
        { date: '2026-10-15', systolic: 124, diastolic: 80, heartRate: 72, temperatureC: 36.6 },
        { date: '2026-12-10', systolic: 119, diastolic: 78, heartRate: 70, temperatureC: 36.6 },
      ],
      medicalHistory: [
        {
          id: 'HIST-901',
          date: '2026-12-10',
          visitType: 'Quarterly Blood Pressure Review',
          diagnosis: 'Controlled Stage 1 Hypertension — Responsive to lifestyle & ACE therapy',
          doctorName: 'Dr. Arthur Davies',
          doctorId: 'DOC-201',
          clinicalNotes:
            'Patient reports steady morning readings under 122/80 mmHg. Lung auscultation clear bilaterally. Continue current daily dosage and repeat metabolic panel in 3 months.',
          prescription: ['Lisinopril 10mg — Once daily morning', 'Albuterol HFA Inhaler — PRN'],
          followUpDate: '2026-12-28',
        },
        {
          id: 'HIST-902',
          date: '2026-10-15',
          visitType: 'Pharmacy & Respiratory Follow-up',
          diagnosis: 'Seasonal allergic bronchitis (resolved)',
          doctorName: 'Dr. Arthur Davies',
          doctorId: 'DOC-201',
          clinicalNotes:
            'Peak expiratory flow improved to 440 L/min. Anti-inflammatory therapy tapered cleanly without wheezing.',
          prescription: ['Ibuprofen 400mg — As needed', 'Lisinopril 10mg — 90-day refill'],
        },
        {
          id: 'HIST-903',
          date: '2026-06-04',
          visitType: 'Annual Comprehensive Metabolic Panel',
          diagnosis: 'Baseline Preventive Screening — Normal Lipid Profile',
          doctorName: 'Dr. Sarah Jenkins',
          doctorId: 'DOC-202',
          clinicalNotes:
            'Resting ECG normal sinus rhythm. Total cholesterol 178 mg/dL, HDL 62 mg/dL, fasting glucose 89 mg/dL.',
          prescription: ['Vitamin D3 1000 IU — Daily'],
        },
      ],
      documents: [
        {
          id: 'DOCM-401',
          kind: 'receipt',
          title: 'Outpatient Pharmacy Medication Receipt',
          date: '2026-10-15',
          amount: 50.33,
          status: 'Paid',
          invoiceNumber: 'RX-20261015-481',
          imageUrl: '/src/assets/images/receipt_pharmacy_sample_1797574436632.jpg',
          lineItems: [
            { label: 'Lisinopril 10mg (90 tablets)', cost: 22.0 },
            { label: 'Ibuprofen 400mg (30 tablets)', cost: 9.5 },
            { label: 'Respiratory Spacer & Care Kit', cost: 14.99 },
            { label: 'Clinical Tax', cost: 3.84 },
          ],
          issuedByDoctor: 'Dr. Arthur Davies',
        },
        {
          id: 'DOCM-402',
          kind: 'receipt',
          title: 'Diagnostic Blood & Thyroid Panel Receipt',
          date: '2026-12-10',
          amount: 250.0,
          status: 'Paid',
          invoiceNumber: 'LAB-98765',
          imageUrl: '/src/assets/images/receipt_lab_diagnostics_1797574438303.jpg',
          lineItems: [
            { label: 'Blood Panel — Full CBC', cost: 150.0 },
            { label: 'Thyroid Panel (TSH)', cost: 120.0 },
            { label: 'Lipid Profile', cost: 90.0 },
            { label: 'Insurance Adjustment', cost: -110.0 },
          ],
          issuedByDoctor: 'Dr. Arthur Davies',
        },
        {
          id: 'DOCM-403',
          kind: 'bill',
          title: 'Internal Medicine Consultation & ECG Statement',
          date: '2026-12-10',
          amount: 185.0,
          status: 'Insurance Covered',
          invoiceNumber: 'INV-2026-1210',
          lineItems: [
            { label: 'Specialist Consultation (45 min)', cost: 125.0 },
            { label: '12-Lead Resting ECG Evaluation', cost: 60.0 },
          ],
          issuedByDoctor: 'Dr. Arthur Davies',
        },
      ],
    },
    {
      patientId: 'PAT-1088',
      fullName: 'Daniel Okafor',
      dateOfBirth: '1984-11-22',
      gender: 'Male',
      bloodGroup: 'O-',
      phone: '+1 (415) 555-0271',
      email: 'daniel.okafor@example.com',
      allergies: ['None Known'],
      appointedDoctorId: 'DOC-202',
      appointedDoctorName: 'Dr. Sarah Jenkins',
      appointedDoctorDepartment: 'Cardiology',
      primaryCondition: 'Post-Exercise Arrhythmia Monitoring',
      nextAppointment: '2027-01-09',
      createdAt: '2026-01-18T11:00:00.000Z',
      updatedAt: '2026-12-12T16:45:00.000Z',
      vitals: [
        { date: '2026-07-02', systolic: 126, diastolic: 81, heartRate: 68, temperatureC: 36.6 },
        { date: '2026-09-14', systolic: 122, diastolic: 79, heartRate: 64, temperatureC: 36.5 },
        { date: '2026-12-12', systolic: 118, diastolic: 76, heartRate: 62, temperatureC: 36.6 },
      ],
      medicalHistory: [
        {
          id: 'HIST-911',
          date: '2026-12-12',
          visitType: 'Echocardiogram & Holter Review',
          diagnosis: 'Benign Sinus Bradycardia — Athletic Conditioning',
          doctorName: 'Dr. Sarah Jenkins',
          doctorId: 'DOC-202',
          clinicalNotes:
            '48-hour Holter monitor showed zero sustained ventricular ectopy. Ejection fraction 63%. Cleared for full marathon training.',
          prescription: ['Magnesium Glycinate 200mg — Evening'],
          followUpDate: '2027-01-09',
        },
      ],
      documents: [
        {
          id: 'DOCM-411',
          kind: 'bill',
          title: 'Cardiology Holter & Echocardiogram Bill',
          date: '2026-12-12',
          amount: 420.0,
          status: 'Paid',
          invoiceNumber: 'CARD-2026-884',
          imageUrl: '/src/assets/images/receipt_lab_diagnostics_1797574438303.jpg',
          lineItems: [
            { label: 'Transthoracic Echocardiogram', cost: 290.0 },
            { label: '48-Hour Ambulatory Holter Analysis', cost: 130.0 },
          ],
          issuedByDoctor: 'Dr. Sarah Jenkins',
        },
      ],
    },
    {
      patientId: 'PAT-1104',
      fullName: 'Elena Rostova',
      dateOfBirth: '1978-03-08',
      gender: 'Female',
      bloodGroup: 'B+',
      phone: '+1 (415) 555-0348',
      email: 'elena.rostova@example.com',
      allergies: ['Sulfa Drugs'],
      appointedDoctorId: 'DOC-201',
      appointedDoctorName: 'Dr. Arthur Davies',
      appointedDoctorDepartment: 'Internal Medicine',
      primaryCondition: 'Type 2 Glycemic Management',
      nextAppointment: '2027-01-04',
      createdAt: '2026-03-05T10:15:00.000Z',
      updatedAt: '2026-12-08T12:10:00.000Z',
      vitals: [
        { date: '2026-05-10', systolic: 132, diastolic: 84, heartRate: 76, temperatureC: 36.7 },
        { date: '2026-08-22', systolic: 128, diastolic: 82, heartRate: 74, temperatureC: 36.7 },
        { date: '2026-12-08', systolic: 121, diastolic: 78, heartRate: 71, temperatureC: 36.6 },
      ],
      medicalHistory: [
        {
          id: 'HIST-921',
          date: '2026-12-08',
          visitType: 'HbA1c & Nutrition Review',
          diagnosis: 'Improved Glycemic Control (HbA1c 6.3%)',
          doctorName: 'Dr. Arthur Davies',
          doctorId: 'DOC-201',
          clinicalNotes:
            'HbA1c dropped from 6.9% to 6.3% over 4 months with nutrition adherence. Continue Metformin XR.',
          prescription: ['Metformin XR 500mg — Twice daily with meals'],
          followUpDate: '2027-01-04',
        },
      ],
      documents: [
        {
          id: 'DOCM-421',
          kind: 'receipt',
          title: 'Endocrine & Glycemic Pharmacy Receipt',
          date: '2026-12-08',
          amount: 50.33,
          status: 'Paid',
          invoiceNumber: 'RX-20261208-112',
          imageUrl: '/src/assets/images/receipt_pharmacy_sample_1797574436632.jpg',
          lineItems: [
            { label: 'Metformin XR 500mg (60 tablets)', cost: 32.0 },
            { label: 'Glucose Test Strips (50 ct)', cost: 18.33 },
          ],
          issuedByDoctor: 'Dr. Arthur Davies',
        },
      ],
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'AUD-101',
      timestamp: '2026-12-17T08:15:00.000Z',
      actorRole: 'doctor',
      actorName: 'Dr. Arthur Davies',
      action: 'Updated Patient Record',
      detail: 'Added quarterly blood pressure review and lab receipt for PAT-1042.',
    },
    {
      id: 'AUD-102',
      timestamp: '2026-12-17T09:05:00.000Z',
      actorRole: 'doctor',
      actorName: 'Dr. Sarah Jenkins',
      action: 'Issued Cardiology Statement',
      detail: 'Uploaded Holter monitor billing statement for PAT-1088.',
    },
  ];

  return {
    adminPasswordHash: null,
    doctors,
    patients,
    approvals: [],
    auditLogs,
  };
}
