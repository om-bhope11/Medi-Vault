export type UserRole = 'patient' | 'doctor' | 'admin';

export type DocumentKind = 'receipt' | 'bill';

export interface VitalSnapshot {
  date: string;
  systolic: number;
  diastolic: number;
  heartRate: number;
  temperatureC: number;
}

export interface MedicalHistoryEntry {
  id: string;
  date: string;
  visitType: string;
  diagnosis: string;
  doctorName: string;
  doctorId: string;
  clinicalNotes: string;
  prescription: string[];
  followUpDate?: string;
}

export interface BillingDocument {
  id: string;
  kind: DocumentKind;
  title: string;
  date: string;
  amount: number;
  status: 'Paid' | 'Pending' | 'Insurance Covered';
  invoiceNumber: string;
  imageUrl?: string;
  lineItems: { label: string; cost: number }[];
  issuedByDoctor: string;
}

export interface PatientRecord {
  patientId: string;
  fullName: string;
  dateOfBirth: string; // YYYY-MM-DD (also serves as patient login password)
  gender: string;
  bloodGroup: string;
  phone: string;
  email: string;
  allergies: string[];
  appointedDoctorId: string;
  appointedDoctorName: string;
  appointedDoctorDepartment: string;
  primaryCondition: string;
  nextAppointment?: string;
  createdAt: string;
  updatedAt: string;
  vitals: VitalSnapshot[];
  medicalHistory: MedicalHistoryEntry[];
  documents: BillingDocument[];
}

export interface DoctorPublicProfile {
  doctorId: string;
  fullName: string;
  department: string;
  specialization: string;
  licenseNumber: string;
  avatarUrl?: string;
  active: boolean;
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface DoctorApprovalRequest {
  requestId: string;
  doctorId: string;
  doctorName: string;
  department: string;
  deviceId: string;
  deviceLabel: string;
  requestedAt: string;
  reviewedAt?: string;
  status: ApprovalStatus;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: UserRole | 'system';
  actorName: string;
  action: string;
  detail: string;
}

export interface AuthSession {
  token: string;
  role: UserRole;
  displayName: string;
  userId: string;
  deviceId?: string;
}
