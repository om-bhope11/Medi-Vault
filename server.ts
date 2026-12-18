import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  canMutatePatientRecords,
  canReadPatientRecord,
  createSeedClinicStore,
  getAllowedImageExtension,
  hashSecret,
  isDeviceApprovedForDoctor,
  isValidIsoDate,
  normalizeId,
  signSessionToken,
  validateNewDoctorInput,
  validateNewPatientInput,
  verifySecret,
  verifySessionToken,
  type ClinicDatabase,
  type SessionTokenPayload,
} from './server/clinicLogic';
import type {
  BillingDocument,
  DoctorApprovalRequest,
  MedicalHistoryEntry,
  PatientRecord,
  UserRole,
} from './src/shared/types';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'clinic-db.json');

const SIGNING_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

function ensureDataDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function loadDatabase(): ClinicDatabase {
  ensureDataDirs();
  if (!fs.existsSync(DB_FILE)) {
    const seeded = createSeedClinicStore();
    saveDatabase(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as ClinicDatabase;
    if (!parsed || !Array.isArray(parsed.doctors) || !Array.isArray(parsed.patients)) {
      const seeded = createSeedClinicStore();
      saveDatabase(seeded);
      return seeded;
    }
    return parsed;
  } catch {
    const seeded = createSeedClinicStore();
    saveDatabase(seeded);
    return seeded;
  }
}

function saveDatabase(db: ClinicDatabase): void {
  ensureDataDirs();
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

let clinicDb: ClinicDatabase = loadDatabase();

function appendAudit(
  actorRole: UserRole | 'system',
  actorName: string,
  action: string,
  detail: string
): void {
  clinicDb.auditLogs.unshift({
    id: `AUD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    timestamp: new Date().toISOString(),
    actorRole,
    actorName,
    action,
    detail,
  });
  if (clinicDb.auditLogs.length > 100) {
    clinicDb.auditLogs = clinicDb.auditLogs.slice(0, 100);
  }
}

interface AuthenticatedRequest extends Request {
  sessionUser?: SessionTokenPayload;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const payload = verifySessionToken(token, SIGNING_KEY);
    if (!payload) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    if (!allowedRoles.includes(payload.role)) {
      res.status(403).json({
        error: 'Access denied. Your account role does not have permission for this action.',
      });
      return;
    }
    req.sessionUser = payload;
    next();
  };
}

function safeTimingEqualString(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function saveBase64Upload(dataUrl: string): string | null {
  if (typeof dataUrl !== 'string') return null;
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64Body = match[2];
  const ext = getAllowedImageExtension(mime);
  if (!ext) return null;

  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
    return null;
  }

  ensureDataDirs();
  const filename = `doc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  fs.writeFileSync(targetPath, buffer);
  return `/api/uploads/${filename}`;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // Serve uploaded receipt/bill photos safely with path confinement
  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const rawName = path.basename(req.params.filename || '');
    if (!/^[A-Za-z0-9_.-]+$/.test(rawName)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, rawName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.sendFile(resolved);
  });

  // Public overview data (zero PII)
  app.get('/api/public/clinic-summary', (_req: Request, res: Response) => {
    const publicDoctors = clinicDb.doctors
      .filter((d) => d.active)
      .map((d) => ({
        doctorId: d.doctorId,
        fullName: d.fullName,
        department: d.department,
        specialization: d.specialization,
        licenseNumber: d.licenseNumber,
        avatarUrl: d.avatarUrl,
        active: d.active,
      }));
    res.json({
      doctors: publicDoctors,
      stats: {
        activeDoctors: publicDoctors.length,
        managedRecords: clinicDb.patients.length,
        pendingApprovals: clinicDb.approvals.filter((a) => a.status === 'pending').length,
      },
    });
  });

  // --- PATIENT AUTH ---
  app.post('/api/auth/patient/login', (req: Request, res: Response) => {
    const rawId = typeof req.body?.patientId === 'string' ? req.body.patientId : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const patientId = normalizeId(rawId);
    const dobPassword = rawPassword.trim();

    if (!patientId || !dobPassword) {
      res.status(400).json({ error: 'Patient ID and Date of Birth password are required.' });
      return;
    }

    const patient = clinicDb.patients.find((p) => normalizeId(p.patientId) === patientId);
    if (!patient || !safeTimingEqualString(dobPassword, patient.dateOfBirth)) {
      res.status(401).json({
        error: 'Invalid Patient ID or Date of Birth password. Please verify your YYYY-MM-DD birth date.',
      });
      return;
    }

    const token = signSessionToken(
      {
        role: 'patient',
        userId: patient.patientId,
        displayName: patient.fullName,
      },
      SIGNING_KEY
    );

    appendAudit('patient', patient.fullName, 'Patient Portal Sign-In', `Signed into ${patient.patientId} (read-only).`);
    saveDatabase(clinicDb);

    res.json({
      token,
      role: 'patient',
      userId: patient.patientId,
      displayName: patient.fullName,
    });
  });

  // --- DOCTOR AUTH & ADMIN LAPTOP DEVICE APPROVAL ---
  app.post('/api/auth/doctor/login', (req: Request, res: Response) => {
    const rawDocId = typeof req.body?.doctorId === 'string' ? req.body.doctorId : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
    const deviceLabel =
      typeof req.body?.deviceLabel === 'string' && req.body.deviceLabel.trim()
        ? req.body.deviceLabel.trim().slice(0, 80)
        : 'Clinician Workstation';

    const doctorId = normalizeId(rawDocId);
    if (!doctorId || !password) {
      res.status(400).json({ error: 'Doctor ID and Doctor Password are required.' });
      return;
    }
    if (!deviceId || deviceId.length < 6 || deviceId.length > 80) {
      res.status(400).json({ error: 'Device verification identifier is required.' });
      return;
    }

    const doctor = clinicDb.doctors.find((d) => normalizeId(d.doctorId) === doctorId);
    if (!doctor || !verifySecret(password, doctor.passwordHash)) {
      res.status(401).json({ error: 'Invalid Doctor ID or Doctor Password.' });
      return;
    }
    if (!doctor.active) {
      res.status(403).json({
        error: 'This doctor account has been suspended by the clinic administrator.',
      });
      return;
    }

    if (isDeviceApprovedForDoctor(clinicDb.approvals, doctor.doctorId, deviceId)) {
      const token = signSessionToken(
        {
          role: 'doctor',
          userId: doctor.doctorId,
          displayName: doctor.fullName,
          deviceId,
        },
        SIGNING_KEY
      );
      appendAudit(
        'doctor',
        doctor.fullName,
        'Doctor Sign-In',
        `Verified login from approved device (${deviceLabel}).`
      );
      saveDatabase(clinicDb);
      res.json({
        status: 'approved',
        token,
        role: 'doctor',
        userId: doctor.doctorId,
        displayName: doctor.fullName,
        deviceId,
      });
      return;
    }

    // Check if there is already an active pending request for this doctor + device
    let pendingReq = clinicDb.approvals.find(
      (r) =>
        normalizeId(r.doctorId) === doctor.doctorId &&
        r.deviceId === deviceId &&
        r.status === 'pending'
    );

    if (!pendingReq) {
      pendingReq = {
        requestId: `REQ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        doctorId: doctor.doctorId,
        doctorName: doctor.fullName,
        department: doctor.department,
        deviceId,
        deviceLabel,
        requestedAt: new Date().toISOString(),
        status: 'pending',
      };
      clinicDb.approvals.unshift(pendingReq);
      appendAudit(
        'system',
        'Device Gatekeeper',
        'Doctor Approval Requested',
        `${doctor.fullName} (${doctor.doctorId}) requested approval for ${deviceLabel}.`
      );
      saveDatabase(clinicDb);
    }

    // Short-lived challenge token so once Admin approves, this device can exchange without re-entering password
    const challengeToken = signSessionToken(
      {
        role: 'doctor',
        userId: doctor.doctorId,
        displayName: doctor.fullName,
        deviceId,
      },
      SIGNING_KEY,
      15 * 60 * 1000
    );

    res.status(202).json({
      status: 'pending',
      requestId: pendingReq.requestId,
      doctorId: doctor.doctorId,
      doctorName: doctor.fullName,
      deviceLabel,
      challengeToken,
      message:
        'Credentials verified. Your login request has been sent to the Admin Laptop for approval.',
    });
  });

  app.get('/api/auth/doctor/approval-status', (req: Request, res: Response) => {
    const requestId = typeof req.query.requestId === 'string' ? req.query.requestId : '';
    const record = clinicDb.approvals.find((r) => r.requestId === requestId);
    if (!record) {
      res.status(404).json({ error: 'Approval request not found.' });
      return;
    }
    res.json({
      requestId: record.requestId,
      status: record.status,
      reviewedAt: record.reviewedAt,
    });
  });

  app.post('/api/auth/doctor/exchange', (req: Request, res: Response) => {
    const challengeToken =
      typeof req.body?.challengeToken === 'string' ? req.body.challengeToken : '';
    const decoded = verifySessionToken(challengeToken, SIGNING_KEY);
    if (!decoded || decoded.role !== 'doctor' || !decoded.deviceId) {
      res.status(401).json({ error: 'Approval challenge expired. Please sign in again.' });
      return;
    }
    const doctor = clinicDb.doctors.find(
      (d) => normalizeId(d.doctorId) === normalizeId(decoded.userId)
    );
    if (!doctor || !doctor.active) {
      res.status(403).json({ error: 'Doctor account is inactive.' });
      return;
    }
    if (!isDeviceApprovedForDoctor(clinicDb.approvals, doctor.doctorId, decoded.deviceId)) {
      res.status(403).json({ error: 'Device has not been approved by Admin Laptop yet.' });
      return;
    }

    const token = signSessionToken(
      {
        role: 'doctor',
        userId: doctor.doctorId,
        displayName: doctor.fullName,
        deviceId: decoded.deviceId,
      },
      SIGNING_KEY
    );

    res.json({
      token,
      role: 'doctor',
      userId: doctor.doctorId,
      displayName: doctor.fullName,
      deviceId: decoded.deviceId,
    });
  });

  // --- ADMIN AUTH (Env var override OR One-time First-Run Claim) ---
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.json({ configured: true, mode: 'env' });
      return;
    }
    if (clinicDb.adminPasswordHash) {
      res.json({ configured: true, mode: 'claimed' });
      return;
    }
    res.json({ configured: false, mode: 'unclaimed' });
  });

  app.post('/api/admin/claim', (req: Request, res: Response) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode || clinicDb.adminPasswordHash) {
      res.status(409).json({
        error: 'Admin passcode is already configured. Please sign in with the existing passcode.',
      });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 64) {
      res.status(400).json({ error: 'Admin passcode must be between 6 and 64 characters.' });
      return;
    }
    clinicDb.adminPasswordHash = hashSecret(passcode);
    appendAudit('admin', 'Clinic Administrator', 'Admin Laptop Claimed', 'Initial administrator passcode established.');
    saveDatabase(clinicDb);

    const token = signSessionToken(
      {
        role: 'admin',
        userId: 'ADMIN-LAPTOP',
        displayName: 'Clinic Administrator',
      },
      SIGNING_KEY
    );

    res.status(201).json({
      token,
      role: 'admin',
      userId: 'ADMIN-LAPTOP',
      displayName: 'Clinic Administrator',
    });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let valid = false;
    if (envPasscode) {
      valid = safeTimingEqualString(passcode, envPasscode);
    } else if (clinicDb.adminPasswordHash) {
      valid = verifySecret(passcode, clinicDb.adminPasswordHash);
    } else {
      res.status(400).json({ error: 'Admin passcode is not set up yet.' });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Incorrect administrator passcode.' });
      return;
    }

    const token = signSessionToken(
      {
        role: 'admin',
        userId: 'ADMIN-LAPTOP',
        displayName: 'Clinic Administrator',
      },
      SIGNING_KEY
    );

    res.json({
      token,
      role: 'admin',
      userId: 'ADMIN-LAPTOP',
      displayName: 'Clinic Administrator',
    });
  });

  // --- PATIENT PORTAL (STRICT READ-ONLY) ---
  app.get('/api/patient/me', requireRole(['patient']), (req: AuthenticatedRequest, res: Response) => {
    const user = req.sessionUser!;
    const patient = clinicDb.patients.find((p) =>
      canReadPatientRecord(user, p.patientId)
    );
    if (!patient) {
      res.status(404).json({ error: 'Patient record not found.' });
      return;
    }
    res.json({ patient });
  });

  // --- DOCTOR WORKSPACE ---
  app.get('/api/doctor/workspace', requireRole(['doctor']), (req: AuthenticatedRequest, res: Response) => {
    const user = req.sessionUser!;
    const currentDoctor = clinicDb.doctors.find(
      (d) => normalizeId(d.doctorId) === normalizeId(user.userId)
    );
    const doctors = clinicDb.doctors.map((d) => ({
      doctorId: d.doctorId,
      fullName: d.fullName,
      department: d.department,
      specialization: d.specialization,
      licenseNumber: d.licenseNumber,
      avatarUrl: d.avatarUrl,
      active: d.active,
    }));
    res.json({
      doctor: currentDoctor
        ? {
            doctorId: currentDoctor.doctorId,
            fullName: currentDoctor.fullName,
            department: currentDoctor.department,
            specialization: currentDoctor.specialization,
            licenseNumber: currentDoctor.licenseNumber,
            avatarUrl: currentDoctor.avatarUrl,
            active: currentDoctor.active,
          }
        : null,
      doctors,
      patients: clinicDb.patients,
    });
  });

  app.post('/api/doctor/patients', requireRole(['doctor']), (req: AuthenticatedRequest, res: Response) => {
    const user = req.sessionUser!;
    if (!canMutatePatientRecords(user.role)) {
      res.status(403).json({ error: 'Only verified doctors can create patient records.' });
      return;
    }

    const validation = validateNewPatientInput(req.body ?? {});
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { patientId, fullName, dateOfBirth, gender, bloodGroup, phone, primaryCondition } =
      validation.value;

    if (clinicDb.patients.some((p) => normalizeId(p.patientId) === patientId)) {
      res.status(409).json({
        error: `Patient ID ${patientId} already exists. Please choose a unique ID.`,
      });
      return;
    }

    const requestedDoctorId =
      typeof req.body?.appointedDoctorId === 'string' && req.body.appointedDoctorId.trim()
        ? normalizeId(req.body.appointedDoctorId)
        : normalizeId(user.userId);
    const appointedDoc =
      clinicDb.doctors.find((d) => normalizeId(d.doctorId) === requestedDoctorId) ??
      clinicDb.doctors.find((d) => normalizeId(d.doctorId) === normalizeId(user.userId));

    const allergiesRaw = Array.isArray(req.body?.allergies)
      ? req.body.allergies.map((a: unknown) => String(a).trim()).filter(Boolean)
      : typeof req.body?.allergies === 'string'
        ? req.body.allergies
            .split(',')
            .map((a: string) => a.trim())
            .filter(Boolean)
        : [];

    const now = new Date().toISOString();
    const todayDate = now.slice(0, 10);

    const initialHistory: MedicalHistoryEntry[] = [];
    const initialDiagnosis =
      typeof req.body?.initialDiagnosis === 'string' ? req.body.initialDiagnosis.trim() : '';
    const initialNotes =
      typeof req.body?.initialNotes === 'string' ? req.body.initialNotes.trim() : '';
    const initialPrescription =
      typeof req.body?.initialPrescription === 'string'
        ? req.body.initialPrescription
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean)
        : [];

    if (initialDiagnosis || initialNotes) {
      initialHistory.push({
        id: `HIST-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        date: todayDate,
        visitType: 'Initial Intake Consultation',
        diagnosis: initialDiagnosis || primaryCondition,
        doctorName: appointedDoc?.fullName ?? user.displayName,
        doctorId: appointedDoc?.doctorId ?? user.userId,
        clinicalNotes: initialNotes || 'Patient registered and baseline intake completed.',
        prescription: initialPrescription,
      });
    }

    const newPatient: PatientRecord = {
      patientId,
      fullName,
      dateOfBirth,
      gender,
      bloodGroup,
      phone: phone || 'Not provided',
      email: typeof req.body?.email === 'string' ? req.body.email.trim() : '',
      allergies: allergiesRaw.length > 0 ? allergiesRaw : ['None Known'],
      appointedDoctorId: appointedDoc?.doctorId ?? user.userId,
      appointedDoctorName: appointedDoc?.fullName ?? user.displayName,
      appointedDoctorDepartment: appointedDoc?.department ?? 'General Medicine',
      primaryCondition,
      nextAppointment:
        typeof req.body?.nextAppointment === 'string' &&
        isValidIsoDate(req.body.nextAppointment.trim())
          ? req.body.nextAppointment.trim()
          : undefined,
      createdAt: now,
      updatedAt: now,
      vitals: [
        {
          date: todayDate,
          systolic: Number(req.body?.systolic) || 120,
          diastolic: Number(req.body?.diastolic) || 80,
          heartRate: Number(req.body?.heartRate) || 72,
          temperatureC: Number(req.body?.temperatureC) || 36.7,
        },
      ],
      medicalHistory: initialHistory,
      documents: [],
    };

    clinicDb.patients.unshift(newPatient);
    appendAudit(
      'doctor',
      user.displayName,
      'Created Patient Account',
      `Registered ${newPatient.fullName} (${newPatient.patientId}) with DOB credential.`
    );
    saveDatabase(clinicDb);

    res.status(201).json({ patient: newPatient });
  });

  app.put(
    '/api/doctor/patients/:patientId',
    requireRole(['doctor']),
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.sessionUser!;
      const targetId = normalizeId(req.params.patientId || '');
      const patient = clinicDb.patients.find((p) => normalizeId(p.patientId) === targetId);
      if (!patient) {
        res.status(404).json({ error: 'Patient record not found.' });
        return;
      }

      if (typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 2) {
        patient.fullName = req.body.fullName.trim().slice(0, 80);
      }
      if (typeof req.body?.dateOfBirth === 'string' && isValidIsoDate(req.body.dateOfBirth.trim())) {
        patient.dateOfBirth = req.body.dateOfBirth.trim();
      }
      if (typeof req.body?.primaryCondition === 'string' && req.body.primaryCondition.trim()) {
        patient.primaryCondition = req.body.primaryCondition.trim().slice(0, 140);
      }
      if (typeof req.body?.bloodGroup === 'string' && req.body.bloodGroup.trim()) {
        patient.bloodGroup = req.body.bloodGroup.trim().slice(0, 10);
      }
      if (typeof req.body?.phone === 'string') {
        patient.phone = req.body.phone.trim().slice(0, 40);
      }
      if (typeof req.body?.nextAppointment === 'string') {
        const nextAppt = req.body.nextAppointment.trim();
        patient.nextAppointment = isValidIsoDate(nextAppt) ? nextAppt : undefined;
      }
      if (Array.isArray(req.body?.allergies)) {
        const cleaned = req.body.allergies.map((a: unknown) => String(a).trim()).filter(Boolean);
        patient.allergies = cleaned.length > 0 ? cleaned : ['None Known'];
      }
      if (typeof req.body?.appointedDoctorId === 'string' && req.body.appointedDoctorId.trim()) {
        const doc = clinicDb.doctors.find(
          (d) => normalizeId(d.doctorId) === normalizeId(req.body.appointedDoctorId)
        );
        if (doc) {
          patient.appointedDoctorId = doc.doctorId;
          patient.appointedDoctorName = doc.fullName;
          patient.appointedDoctorDepartment = doc.department;
        }
      }

      patient.updatedAt = new Date().toISOString();
      appendAudit(
        'doctor',
        user.displayName,
        'Updated Patient Profile',
        `Updated clinical profile for ${patient.fullName} (${patient.patientId}).`
      );
      saveDatabase(clinicDb);
      res.json({ patient });
    }
  );

  app.post(
    '/api/doctor/patients/:patientId/history',
    requireRole(['doctor']),
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.sessionUser!;
      const targetId = normalizeId(req.params.patientId || '');
      const patient = clinicDb.patients.find((p) => normalizeId(p.patientId) === targetId);
      if (!patient) {
        res.status(404).json({ error: 'Patient record not found.' });
        return;
      }

      const visitType =
        typeof req.body?.visitType === 'string' ? req.body.visitType.trim() : '';
      const diagnosis =
        typeof req.body?.diagnosis === 'string' ? req.body.diagnosis.trim() : '';
      const clinicalNotes =
        typeof req.body?.clinicalNotes === 'string' ? req.body.clinicalNotes.trim() : '';
      const date =
        typeof req.body?.date === 'string' && isValidIsoDate(req.body.date.trim())
          ? req.body.date.trim()
          : new Date().toISOString().slice(0, 10);

      if (!visitType || !diagnosis) {
        res.status(400).json({ error: 'Visit type and diagnosis are required.' });
        return;
      }

      const prescription = Array.isArray(req.body?.prescription)
        ? req.body.prescription.map((p: unknown) => String(p).trim()).filter(Boolean)
        : typeof req.body?.prescription === 'string'
          ? req.body.prescription
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean)
          : [];

      const entry: MedicalHistoryEntry = {
        id: `HIST-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        date,
        visitType: visitType.slice(0, 100),
        diagnosis: diagnosis.slice(0, 200),
        doctorName: user.displayName,
        doctorId: user.userId,
        clinicalNotes: clinicalNotes.slice(0, 1000),
        prescription,
        followUpDate:
          typeof req.body?.followUpDate === 'string' && isValidIsoDate(req.body.followUpDate.trim())
            ? req.body.followUpDate.trim()
            : undefined,
      };

      patient.medicalHistory.unshift(entry);

      const sys = Number(req.body?.systolic);
      const dia = Number(req.body?.diastolic);
      const hr = Number(req.body?.heartRate);
      if (sys > 50 && sys < 260 && dia > 30 && dia < 180 && hr > 30 && hr < 220) {
        patient.vitals.push({
          date,
          systolic: sys,
          diastolic: dia,
          heartRate: hr,
          temperatureC: Number(req.body?.temperatureC) || 36.7,
        });
      }

      patient.updatedAt = new Date().toISOString();
      appendAudit(
        'doctor',
        user.displayName,
        'Added Medical History',
        `Recorded "${entry.visitType}" for ${patient.patientId}.`
      );
      saveDatabase(clinicDb);
      res.status(201).json({ patient });
    }
  );

  app.put(
    '/api/doctor/patients/:patientId/history/:historyId',
    requireRole(['doctor']),
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.sessionUser!;
      const targetId = normalizeId(req.params.patientId || '');
      const patient = clinicDb.patients.find((p) => normalizeId(p.patientId) === targetId);
      if (!patient) {
        res.status(404).json({ error: 'Patient record not found.' });
        return;
      }

      const entry = patient.medicalHistory.find((h) => h.id === req.params.historyId);
      if (!entry) {
        res.status(404).json({ error: 'Medical history entry not found.' });
        return;
      }

      if (typeof req.body?.visitType === 'string' && req.body.visitType.trim()) {
        entry.visitType = req.body.visitType.trim().slice(0, 100);
      }
      if (typeof req.body?.diagnosis === 'string' && req.body.diagnosis.trim()) {
        entry.diagnosis = req.body.diagnosis.trim().slice(0, 200);
      }
      if (typeof req.body?.clinicalNotes === 'string') {
        entry.clinicalNotes = req.body.clinicalNotes.trim().slice(0, 1000);
      }
      if (typeof req.body?.prescription === 'string') {
        entry.prescription = req.body.prescription
          .split(',')
          .map((s: string) => s.trim())
          .filter(Boolean);
      } else if (Array.isArray(req.body?.prescription)) {
        entry.prescription = req.body.prescription.map((p: unknown) => String(p).trim()).filter(Boolean);
      }

      patient.updatedAt = new Date().toISOString();
      appendAudit(
        'doctor',
        user.displayName,
        'Edited Medical History',
        `Modified entry ${entry.id} for ${patient.patientId}.`
      );
      saveDatabase(clinicDb);
      res.json({ patient });
    }
  );

  app.post(
    '/api/doctor/patients/:patientId/documents',
    requireRole(['doctor']),
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.sessionUser!;
      const targetId = normalizeId(req.params.patientId || '');
      const patient = clinicDb.patients.find((p) => normalizeId(p.patientId) === targetId);
      if (!patient) {
        res.status(404).json({ error: 'Patient record not found.' });
        return;
      }

      const kind = req.body?.kind === 'bill' ? 'bill' : 'receipt';
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const amount = Number(req.body?.amount);
      const status =
        req.body?.status === 'Pending' || req.body?.status === 'Insurance Covered'
          ? req.body.status
          : 'Paid';
      const date =
        typeof req.body?.date === 'string' && isValidIsoDate(req.body.date.trim())
          ? req.body.date.trim()
          : new Date().toISOString().slice(0, 10);

      if (!title || Number.isNaN(amount) || amount < 0) {
        res.status(400).json({ error: 'Document title and a valid non-negative amount are required.' });
        return;
      }

      let imageUrl: string | undefined;
      if (typeof req.body?.imageDataUrl === 'string' && req.body.imageDataUrl.trim()) {
        const savedPath = saveBase64Upload(req.body.imageDataUrl);
        if (!savedPath) {
          res.status(400).json({
            error: 'Uploaded photo must be a valid JPEG, PNG, or WEBP image under 4MB.',
          });
          return;
        }
        imageUrl = savedPath;
      } else if (typeof req.body?.presetImage === 'string') {
        const allowedPresets = [
          '/src/assets/images/receipt_pharmacy_sample_1797574436632.jpg',
          '/src/assets/images/receipt_lab_diagnostics_1797574438303.jpg',
        ];
        if (allowedPresets.includes(req.body.presetImage)) {
          imageUrl = req.body.presetImage;
        }
      }

      const lineItems = Array.isArray(req.body?.lineItems)
        ? req.body.lineItems
            .map((item: { label?: unknown; cost?: unknown }) => ({
              label: String(item?.label ?? '').trim(),
              cost: Number(item?.cost) || 0,
            }))
            .filter((i: { label: string }) => Boolean(i.label))
        : [{ label: title, cost: Math.round(amount * 100) / 100 }];

      const docItem: BillingDocument = {
        id: `DOCM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        kind,
        title: title.slice(0, 100),
        date,
        amount: Math.round(amount * 100) / 100,
        status,
        invoiceNumber:
          typeof req.body?.invoiceNumber === 'string' && req.body.invoiceNumber.trim()
            ? req.body.invoiceNumber.trim().slice(0, 32)
            : `${kind === 'receipt' ? 'RX' : 'INV'}-${Date.now().toString().slice(-6)}`,
        imageUrl,
        lineItems: lineItems.length > 0 ? lineItems : [{ label: title, cost: amount }],
        issuedByDoctor: user.displayName,
      };

      patient.documents.unshift(docItem);
      patient.updatedAt = new Date().toISOString();
      appendAudit(
        'doctor',
        user.displayName,
        `Uploaded ${kind === 'receipt' ? 'Receipt' : 'Bill'}`,
        `Attached "${docItem.title}" ($${docItem.amount.toFixed(2)}) to ${patient.patientId}.`
      );
      saveDatabase(clinicDb);
      res.status(201).json({ patient });
    }
  );

  // --- ADMIN LAPTOP ROUTES ---
  app.get('/api/admin/dashboard', requireRole(['admin']), (_req: AuthenticatedRequest, res: Response) => {
    const doctors = clinicDb.doctors.map((d) => ({
      doctorId: d.doctorId,
      fullName: d.fullName,
      department: d.department,
      specialization: d.specialization,
      licenseNumber: d.licenseNumber,
      avatarUrl: d.avatarUrl,
      active: d.active,
    }));
    res.json({
      doctors,
      approvals: clinicDb.approvals,
      auditLogs: clinicDb.auditLogs.slice(0, 40),
      stats: {
        patientCount: clinicDb.patients.length,
        doctorCount: doctors.length,
        pendingApprovals: clinicDb.approvals.filter((a) => a.status === 'pending').length,
        approvedDevices: clinicDb.approvals.filter((a) => a.status === 'approved').length,
      },
    });
  });

  app.post(
    '/api/admin/approvals/:requestId/decision',
    requireRole(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : null;
      if (!decision) {
        res.status(400).json({ error: 'Decision must be "approved" or "rejected".' });
        return;
      }

      const target = clinicDb.approvals.find((a) => a.requestId === req.params.requestId);
      if (!target) {
        res.status(404).json({ error: 'Approval request not found.' });
        return;
      }

      target.status = decision;
      target.reviewedAt = new Date().toISOString();
      appendAudit(
        'admin',
        'Clinic Administrator',
        decision === 'approved' ? 'Approved Doctor Device' : 'Declined Doctor Device',
        `${decision === 'approved' ? 'Approved' : 'Declined'} ${target.doctorName} (${target.doctorId}) on ${target.deviceLabel}.`
      );
      saveDatabase(clinicDb);
      res.json({ approval: target });
    }
  );

  app.post(
    '/api/admin/approvals/:requestId/revoke',
    requireRole(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const target = clinicDb.approvals.find((a) => a.requestId === req.params.requestId);
      if (!target) {
        res.status(404).json({ error: 'Device authorization not found.' });
        return;
      }
      target.status = 'rejected';
      target.reviewedAt = new Date().toISOString();
      appendAudit(
        'admin',
        'Clinic Administrator',
        'Revoked Doctor Device',
        `Revoked device access for ${target.doctorName} (${target.deviceLabel}).`
      );
      saveDatabase(clinicDb);
      res.json({ approval: target });
    }
  );

  app.post('/api/admin/doctors', requireRole(['admin']), (req: AuthenticatedRequest, res: Response) => {
    const validation = validateNewDoctorInput(req.body ?? {});
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const doctorId = normalizeId(req.body.doctorId);
    if (clinicDb.doctors.some((d) => normalizeId(d.doctorId) === doctorId)) {
      res.status(409).json({ error: `Doctor ID ${doctorId} already exists.` });
      return;
    }

    const newDoctor = {
      doctorId,
      fullName: String(req.body.fullName).trim(),
      department: String(req.body.department).trim(),
      specialization: String(req.body.specialization ?? 'General Practice').trim() || 'General Practice',
      licenseNumber:
        String(req.body.licenseNumber ?? `MD-${Math.floor(10000 + Math.random() * 90000)}`).trim(),
      active: true,
      passwordHash: hashSecret(String(req.body.password)),
    };

    clinicDb.doctors.push(newDoctor);
    appendAudit(
      'admin',
      'Clinic Administrator',
      'Registered Doctor Account',
      `Added ${newDoctor.fullName} (${newDoctor.doctorId}) in ${newDoctor.department}.`
    );
    saveDatabase(clinicDb);

    res.status(201).json({
      doctor: {
        doctorId: newDoctor.doctorId,
        fullName: newDoctor.fullName,
        department: newDoctor.department,
        specialization: newDoctor.specialization,
        licenseNumber: newDoctor.licenseNumber,
        active: newDoctor.active,
      },
    });
  });

  app.patch(
    '/api/admin/doctors/:doctorId',
    requireRole(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const doctorId = normalizeId(req.params.doctorId || '');
      const doctor = clinicDb.doctors.find((d) => normalizeId(d.doctorId) === doctorId);
      if (!doctor) {
        res.status(404).json({ error: 'Doctor not found.' });
        return;
      }
      if (typeof req.body?.active === 'boolean') {
        doctor.active = req.body.active;
      }
      appendAudit(
        'admin',
        'Clinic Administrator',
        doctor.active ? 'Activated Doctor' : 'Suspended Doctor',
        `${doctor.active ? 'Activated' : 'Suspended'} ${doctor.fullName} (${doctor.doctorId}).`
      );
      saveDatabase(clinicDb);
      res.json({
        doctor: {
          doctorId: doctor.doctorId,
          fullName: doctor.fullName,
          department: doctor.department,
          specialization: doctor.specialization,
          licenseNumber: doctor.licenseNumber,
          avatarUrl: doctor.avatarUrl,
          active: doctor.active,
        },
      });
    }
  );

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Alderbrook Health server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
