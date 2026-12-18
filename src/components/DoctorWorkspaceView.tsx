import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Edit3,
  Eye,
  FileImage,
  Plus,
  Search,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AuthSession,
  BillingDocument,
  DoctorPublicProfile,
  MedicalHistoryEntry,
  PatientRecord,
} from '../shared/types';
import { apiRequest } from '../utils/api';
import { DocumentInspectorModal } from './DocumentInspectorModal';
import { PatientCardModal } from './PatientCardModal';
import { PatientPortalView } from './PatientPortalView';
import { VitalsTrendChart } from './VitalsTrendChart';

interface DoctorWorkspaceViewProps {
  session: AuthSession;
  initialDoctor: DoctorPublicProfile | null;
  doctors: DoctorPublicProfile[];
  initialPatients: PatientRecord[];
  onRefreshWorkspace: () => Promise<void>;
}

export const DoctorWorkspaceView: React.FC<DoctorWorkspaceViewProps> = ({
  session,
  initialDoctor,
  doctors,
  initialPatients,
  onRefreshWorkspace,
}) => {
  const [patients, setPatients] = useState<PatientRecord[]>(initialPatients);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialPatients[0]?.patientId ?? ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterScope, setFilterScope] = useState<'all' | 'mine'>('all');
  const [previewingPatient, setPreviewingPatient] = useState(false);

  const [inspectDoc, setInspectDoc] = useState<BillingDocument | null>(null);
  const [idCardPatient, setIdCardPatient] = useState<{
    patient: PatientRecord;
    showDobHint: boolean;
  } | null>(null);

  // Modals
  const [showNewPatientModal, setShowNewPatientModal] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [historyModal, setHistoryModal] = useState<{
    mode: 'add' | 'edit';
    entry?: MedicalHistoryEntry;
  } | null>(null);
  const [showUploadDocModal, setShowUploadDocModal] = useState(false);

  // Sync only when parent initialPatients updates
  React.useEffect(() => {
    setPatients(initialPatients);
    setSelectedPatientId((current) => {
      if (current && initialPatients.some((p) => p.patientId === current)) {
        return current;
      }
      return initialPatients[0]?.patientId ?? '';
    });
  }, [initialPatients]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patients.filter((p) => {
      if (filterScope === 'mine' && p.appointedDoctorId !== session.userId) {
        return false;
      }
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.patientId.toLowerCase().includes(q) ||
        p.primaryCondition.toLowerCase().includes(q) ||
        p.appointedDoctorName.toLowerCase().includes(q)
      );
    });
  }, [patients, searchQuery, filterScope, session.userId]);

  const selectedPatient =
    patients.find((p) => p.patientId === selectedPatientId) ?? filteredPatients[0] ?? null;

  const replacePatientInState = (updated: PatientRecord) => {
    setPatients((prev) =>
      prev.map((p) => (p.patientId === updated.patientId ? updated : p))
    );
  };

  if (previewingPatient && selectedPatient) {
    return (
      <PatientPortalView
        patient={selectedPatient}
        isDoctorPreview
        onExitPreview={() => setPreviewingPatient(false)}
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Workspace Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-slate-500 tabular-nums">
            {session.userId} · {initialDoctor?.department ?? 'Clinical Staff'} · Verified Device
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            {session.displayName} — Clinical Workspace
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onRefreshWorkspace()}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            Refresh Records
          </button>
          <button
            type="button"
            onClick={() => setShowNewPatientModal(true)}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Register New Patient</span>
          </button>
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Patient Directory */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Patient Records ({filteredPatients.length})
              </h2>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setFilterScope('all')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer ${
                    filterScope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setFilterScope('mine')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer ${
                    filterScope === 'mine' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Assigned to Me
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search patients by ID, name, or condition"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, name, or diagnosis..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {filteredPatients.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No patient records match your filter.
              </div>
            ) : (
              filteredPatients.map((patient) => {
                const isSelected = selectedPatient?.patientId === patient.patientId;
                return (
                  <button
                    key={patient.patientId}
                    type="button"
                    onClick={() => setSelectedPatientId(patient.patientId)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-teal-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-slate-900 truncate">
                        {patient.fullName}
                      </span>
                      <span className="font-mono text-[11px] text-teal-800 shrink-0 tabular-nums">
                        {patient.patientId}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 truncate mt-0.5">
                      {patient.primaryCondition}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2 font-mono tabular-nums">
                      <span>DOB {patient.dateOfBirth}</span>
                      <span>·</span>
                      <span>{patient.documents.length} docs</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Selected Patient Editor */}
        <main className="lg:col-span-8 space-y-6">
          {!selectedPatient ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
              <div className="font-display text-base font-semibold text-slate-800">
                Select or Register a Patient
              </div>
              <p className="text-sm text-slate-500">
                Choose a patient from the directory or register a new patient to manage medical histories and receipts.
              </p>
            </div>
          ) : (
            <>
              {/* Patient Header & Action Bar */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono text-slate-500 tabular-nums">
                      {selectedPatient.patientId} · Password (DOB): {selectedPatient.dateOfBirth} ·{' '}
                      {selectedPatient.bloodGroup}
                    </div>
                    <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
                      {selectedPatient.fullName}
                    </h2>
                    <p className="text-sm text-slate-600 mt-0.5">
                      {selectedPatient.primaryCondition} · Appointed:{' '}
                      <span className="font-medium text-slate-800">
                        {selectedPatient.appointedDoctorName}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewingPatient(true)}
                      className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Patient Portal</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEditProfileModal(true)}
                      className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setIdCardPatient({ patient: selectedPatient, showDobHint: true })
                      }
                      className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>ID Card</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">Phone</div>
                    <div className="font-medium text-slate-900 mt-0.5">{selectedPatient.phone}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Allergies</div>
                    <div className="font-medium text-slate-900 mt-0.5">
                      {selectedPatient.allergies.join(', ')}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Next Appointment</div>
                    <div className="font-mono text-slate-900 mt-0.5 tabular-nums">
                      {selectedPatient.nextAppointment ?? 'Unscheduled'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Last Updated</div>
                    <div className="font-mono text-slate-900 mt-0.5 tabular-nums">
                      {selectedPatient.updatedAt.slice(0, 10)}
                    </div>
                  </div>
                </div>
              </div>

              <VitalsTrendChart vitals={selectedPatient.vitals} />

              {/* Medical History Section */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      Medical History ({selectedPatient.medicalHistory.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Add new consultations or edit clinical notes and prescriptions
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHistoryModal({ mode: 'add' })}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Medical Record</span>
                  </button>
                </div>

                {selectedPatient.medicalHistory.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                    No medical visits recorded yet. Click Add Medical Record to log the first consultation.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {selectedPatient.medicalHistory.map((entry) => (
                      <div key={entry.id} className="py-4 first:pt-2 last:pb-0 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="text-xs font-mono text-slate-500 tabular-nums">
                              {entry.date} · {entry.doctorName}
                            </div>
                            <div className="font-display text-base font-semibold text-slate-900 mt-0.5">
                              {entry.visitType}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setHistoryModal({ mode: 'edit', entry })}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit Entry</span>
                          </button>
                        </div>
                        <div className="text-sm text-slate-800">
                          <span className="font-medium">Diagnosis:</span> {entry.diagnosis}
                        </div>
                        {entry.clinicalNotes && (
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {entry.clinicalNotes}
                          </p>
                        )}
                        {entry.prescription.length > 0 && (
                          <div className="text-xs text-teal-800">
                            Rx: {entry.prescription.join(' · ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Receipts & Bills Section */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      Receipts &amp; Medical Bills ({selectedPatient.documents.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Upload receipt photos or hospital billing statements for the patient&apos;s vault
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowUploadDocModal(true)}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Receipt / Bill</span>
                  </button>
                </div>

                {selectedPatient.documents.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                    No receipts or bills uploaded yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {selectedPatient.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{doc.title}</div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums">
                            {doc.kind === 'receipt' ? 'Receipt' : 'Bill'} · {doc.invoiceNumber} ·{' '}
                            {doc.date} · {doc.status}
                          </div>
                        </div>
                        <div className="flex items-center gap-4 shrink-0">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            ${doc.amount.toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setInspectDoc(doc)}
                            className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileImage className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Register New Patient Modal */}
      {showNewPatientModal && (
        <NewPatientModal
          token={session.token}
          currentDoctorId={session.userId}
          doctors={doctors}
          existingCount={patients.length}
          onClose={() => setShowNewPatientModal(false)}
          onCreated={(created) => {
            setPatients((prev) => [created, ...prev]);
            setSelectedPatientId(created.patientId);
            setShowNewPatientModal(false);
            setIdCardPatient({ patient: created, showDobHint: true });
          }}
        />
      )}

      {/* Edit Patient Profile Modal */}
      {showEditProfileModal && selectedPatient && (
        <EditPatientProfileModal
          token={session.token}
          patient={selectedPatient}
          doctors={doctors}
          onClose={() => setShowEditProfileModal(false)}
          onSaved={(updated) => {
            replacePatientInState(updated);
            setShowEditProfileModal(false);
          }}
        />
      )}

      {/* Add / Edit History Modal */}
      {historyModal && selectedPatient && (
        <HistoryEntryModal
          token={session.token}
          patientId={selectedPatient.patientId}
          mode={historyModal.mode}
          entry={historyModal.entry}
          onClose={() => setHistoryModal(null)}
          onSaved={(updated) => {
            replacePatientInState(updated);
            setHistoryModal(null);
          }}
        />
      )}

      {/* Upload Receipt / Bill Modal */}
      {showUploadDocModal && selectedPatient && (
        <UploadDocumentModal
          token={session.token}
          patientId={selectedPatient.patientId}
          onClose={() => setShowUploadDocModal(false)}
          onSaved={(updated) => {
            replacePatientInState(updated);
            setShowUploadDocModal(false);
          }}
        />
      )}

      {inspectDoc && selectedPatient && (
        <DocumentInspectorModal
          documentItem={inspectDoc}
          patientName={selectedPatient.fullName}
          patientId={selectedPatient.patientId}
          onClose={() => setInspectDoc(null)}
        />
      )}

      {idCardPatient && (
        <PatientCardModal
          patient={idCardPatient.patient}
          showDobHint={idCardPatient.showDobHint}
          onClose={() => setIdCardPatient(null)}
        />
      )}
    </div>
  );
};

/* --- Sub-modals for Doctor Workspace --- */

const NewPatientModal: React.FC<{
  token: string;
  currentDoctorId: string;
  doctors: DoctorPublicProfile[];
  existingCount: number;
  onClose: () => void;
  onCreated: (patient: PatientRecord) => void;
}> = ({ token, currentDoctorId, doctors, existingCount, onClose, onCreated }) => {
  const suggestedId = `PAT-${1110 + existingCount}`;
  const [patientId, setPatientId] = useState(suggestedId);
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('Female');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [phone, setPhone] = useState('');
  const [allergies, setAllergies] = useState('');
  const [appointedDoctorId, setAppointedDoctorId] = useState(currentDoctorId);
  const [primaryCondition, setPrimaryCondition] = useState('');
  const [initialDiagnosis, setInitialDiagnosis] = useState('');
  const [initialNotes, setInitialNotes] = useState('');
  const [initialPrescription, setInitialPrescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ patient: PatientRecord }>('/api/doctor/patients', {
        method: 'POST',
        token,
        body: {
          patientId,
          fullName,
          dateOfBirth,
          gender,
          bloodGroup,
          phone,
          allergies,
          appointedDoctorId,
          primaryCondition,
          initialDiagnosis,
          initialNotes,
          initialPrescription,
        },
      });
      onCreated(res.patient);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register patient.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-patient-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="new-patient-modal-title" className="font-display text-lg font-semibold text-slate-900">
              Register New Patient Account
            </h2>
            <p className="text-xs text-slate-500">
              Assign a Patient ID and Date of Birth (serves as the patient&apos;s login password)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close registration modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="np-id" className="block text-xs font-medium text-slate-700 mb-1">
                Patient ID (Username)
              </label>
              <input
                id="np-id"
                type="text"
                required
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="np-dob" className="block text-xs font-medium text-slate-700 mb-1">
                Date of Birth (Patient Password · YYYY-MM-DD)
              </label>
              <input
                id="np-dob"
                type="date"
                required
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="np-name" className="block text-xs font-medium text-slate-700 mb-1">
                Patient Full Name
              </label>
              <input
                id="np-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Jordan Mercer"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="np-doc" className="block text-xs font-medium text-slate-700 mb-1">
                Appointed Doctor
              </label>
              <select
                id="np-doc"
                value={appointedDoctorId}
                onChange={(e) => setAppointedDoctorId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {doctors.map((d) => (
                  <option key={d.doctorId} value={d.doctorId}>
                    {d.fullName} ({d.department})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="np-blood" className="block text-xs font-medium text-slate-700 mb-1">
                Blood Group
              </label>
              <select
                id="np-blood"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="np-gender" className="block text-xs font-medium text-slate-700 mb-1">
                Gender
              </label>
              <select
                id="np-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Non-binary">Non-binary</option>
              </select>
            </div>
            <div>
              <label htmlFor="np-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone Number
              </label>
              <input
                id="np-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (415) 555-0100"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="np-allergies" className="block text-xs font-medium text-slate-700 mb-1">
                Known Allergies (comma-separated)
              </label>
              <input
                id="np-allergies"
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="None Known or Penicillin"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="np-cond" className="block text-xs font-medium text-slate-700 mb-1">
              Primary Condition / Reason for Visit
            </label>
            <input
              id="np-cond"
              type="text"
              required
              value={primaryCondition}
              onChange={(e) => setPrimaryCondition(e.target.value)}
              placeholder="e.g. Annual Preventive Physical & Lipid Screening"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="np-diag" className="block text-xs font-medium text-slate-700 mb-1">
                Initial Diagnosis (optional)
              </label>
              <input
                id="np-diag"
                type="text"
                value={initialDiagnosis}
                onChange={(e) => setInitialDiagnosis(e.target.value)}
                placeholder="e.g. Mild Seasonal Allergic Rhinitis"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="np-rx" className="block text-xs font-medium text-slate-700 mb-1">
                Initial Prescription (comma-separated)
              </label>
              <input
                id="np-rx"
                type="text"
                value={initialPrescription}
                onChange={(e) => setInitialPrescription(e.target.value)}
                placeholder="e.g. Cetirizine 10mg daily"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="np-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Initial Clinical Notes (optional)
            </label>
            <textarea
              id="np-notes"
              rows={2}
              value={initialNotes}
              onChange={(e) => setInitialNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {submitting ? 'Creating Account...' : 'Create Patient & Generate Card'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const EditPatientProfileModal: React.FC<{
  token: string;
  patient: PatientRecord;
  doctors: DoctorPublicProfile[];
  onClose: () => void;
  onSaved: (patient: PatientRecord) => void;
}> = ({ token, patient, doctors, onClose, onSaved }) => {
  const [fullName, setFullName] = useState(patient.fullName);
  const [dateOfBirth, setDateOfBirth] = useState(patient.dateOfBirth);
  const [bloodGroup, setBloodGroup] = useState(patient.bloodGroup);
  const [phone, setPhone] = useState(patient.phone);
  const [primaryCondition, setPrimaryCondition] = useState(patient.primaryCondition);
  const [allergiesText, setAllergiesText] = useState(patient.allergies.join(', '));
  const [appointedDoctorId, setAppointedDoctorId] = useState(patient.appointedDoctorId);
  const [nextAppointment, setNextAppointment] = useState(patient.nextAppointment ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ patient: PatientRecord }>(
        `/api/doctor/patients/${encodeURIComponent(patient.patientId)}`,
        {
          method: 'PUT',
          token,
          body: {
            fullName,
            dateOfBirth,
            bloodGroup,
            phone,
            primaryCondition,
            allergies: allergiesText
              .split(',')
              .map((a) => a.trim())
              .filter(Boolean),
            appointedDoctorId,
            nextAppointment,
          },
        }
      );
      onSaved(res.patient);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="edit-profile-title" className="font-display text-base font-semibold text-slate-900">
            Edit Patient Profile · {patient.patientId}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit profile modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ep-name" className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="ep-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ep-dob" className="block text-xs font-medium text-slate-700 mb-1">
                Date of Birth (Password)
              </label>
              <input
                id="ep-dob"
                type="date"
                required
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ep-doc" className="block text-xs font-medium text-slate-700 mb-1">
                Appointed Doctor
              </label>
              <select
                id="ep-doc"
                value={appointedDoctorId}
                onChange={(e) => setAppointedDoctorId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {doctors.map((d) => (
                  <option key={d.doctorId} value={d.doctorId}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ep-appt" className="block text-xs font-medium text-slate-700 mb-1">
                Next Appointment
              </label>
              <input
                id="ep-appt"
                type="date"
                value={nextAppointment}
                onChange={(e) => setNextAppointment(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ep-blood" className="block text-xs font-medium text-slate-700 mb-1">
                Blood Group
              </label>
              <input
                id="ep-blood"
                type="text"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ep-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                id="ep-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ep-cond" className="block text-xs font-medium text-slate-700 mb-1">
              Primary Condition
            </label>
            <input
              id="ep-cond"
              type="text"
              required
              value={primaryCondition}
              onChange={(e) => setPrimaryCondition(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="ep-allergies" className="block text-xs font-medium text-slate-700 mb-1">
              Allergies (comma-separated)
            </label>
            <input
              id="ep-allergies"
              type="text"
              value={allergiesText}
              onChange={(e) => setAllergiesText(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const HistoryEntryModal: React.FC<{
  token: string;
  patientId: string;
  mode: 'add' | 'edit';
  entry?: MedicalHistoryEntry;
  onClose: () => void;
  onSaved: (patient: PatientRecord) => void;
}> = ({ token, patientId, mode, entry, onClose, onSaved }) => {
  const [date, setDate] = useState(entry?.date ?? new Date().toISOString().slice(0, 10));
  const [visitType, setVisitType] = useState(entry?.visitType ?? '');
  const [diagnosis, setDiagnosis] = useState(entry?.diagnosis ?? '');
  const [clinicalNotes, setClinicalNotes] = useState(entry?.clinicalNotes ?? '');
  const [prescriptionText, setPrescriptionText] = useState(
    entry?.prescription.join(', ') ?? ''
  );
  const [systolic, setSystolic] = useState('120');
  const [diastolic, setDiastolic] = useState('78');
  const [heartRate, setHeartRate] = useState('72');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const endpoint =
        mode === 'add'
          ? `/api/doctor/patients/${encodeURIComponent(patientId)}/history`
          : `/api/doctor/patients/${encodeURIComponent(patientId)}/history/${encodeURIComponent(
              entry!.id
            )}`;
      const res = await apiRequest<{ patient: PatientRecord }>(endpoint, {
        method: mode === 'add' ? 'POST' : 'PUT',
        token,
        body: {
          date,
          visitType,
          diagnosis,
          clinicalNotes,
          prescription: prescriptionText,
          ...(mode === 'add'
            ? {
                systolic: Number(systolic),
                diastolic: Number(diastolic),
                heartRate: Number(heartRate),
              }
            : {}),
        },
      });
      onSaved(res.patient);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save medical record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="history-modal-title" className="font-display text-base font-semibold text-slate-900">
            {mode === 'add' ? 'Add Medical History Record' : 'Edit Medical History Record'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close medical history modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="hm-visit" className="block text-xs font-medium text-slate-700 mb-1">
                Visit Type
              </label>
              <input
                id="hm-visit"
                type="text"
                required
                value={visitType}
                onChange={(e) => setVisitType(e.target.value)}
                placeholder="e.g. Follow-Up Consultation"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="hm-date" className="block text-xs font-medium text-slate-700 mb-1">
                Visit Date
              </label>
              <input
                id="hm-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="hm-diag" className="block text-xs font-medium text-slate-700 mb-1">
              Diagnosis
            </label>
            <input
              id="hm-diag"
              type="text"
              required
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g. Viral Upper Respiratory Tract Infection"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="hm-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Clinical Notes
            </label>
            <textarea
              id="hm-notes"
              rows={3}
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="hm-rx" className="block text-xs font-medium text-slate-700 mb-1">
              Prescription (comma-separated)
            </label>
            <input
              id="hm-rx"
              type="text"
              value={prescriptionText}
              onChange={(e) => setPrescriptionText(e.target.value)}
              placeholder="e.g. Amoxicillin 500mg TID, Vitamin C"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {mode === 'add' && (
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label htmlFor="hm-sys" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Systolic (mmHg)
                </label>
                <input
                  id="hm-sys"
                  type="number"
                  value={systolic}
                  onChange={(e) => setSystolic(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="hm-dia" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Diastolic (mmHg)
                </label>
                <input
                  id="hm-dia"
                  type="number"
                  value={diastolic}
                  onChange={(e) => setDiastolic(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="hm-hr" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Heart Rate (bpm)
                </label>
                <input
                  id="hm-hr"
                  type="number"
                  value={heartRate}
                  onChange={(e) => setHeartRate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : mode === 'add' ? 'Save Medical Record' : 'Update Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const UploadDocumentModal: React.FC<{
  token: string;
  patientId: string;
  onClose: () => void;
  onSaved: (patient: PatientRecord) => void;
}> = ({ token, patientId, onClose, onSaved }) => {
  const [kind, setKind] = useState<'receipt' | 'bill'>('receipt');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<'Paid' | 'Pending' | 'Insurance Covered'>('Paid');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [presetImage, setPresetImage] = useState<string>(
    '/src/assets/images/receipt_pharmacy_sample_1797574436632.jpg'
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      setError('Please select an image file smaller than 3.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ patient: PatientRecord }>(
        `/api/doctor/patients/${encodeURIComponent(patientId)}/documents`,
        {
          method: 'POST',
          token,
          body: {
            kind,
            title,
            date,
            amount: Number(amount),
            status,
            invoiceNumber,
            imageDataUrl: imageDataUrl ?? undefined,
            presetImage: !imageDataUrl && presetImage ? presetImage : undefined,
          },
        }
      );
      onSaved(res.patient);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload receipt/bill.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-doc-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="upload-doc-title" className="font-display text-base font-semibold text-slate-900">
            Attach Receipt or Medical Bill Photo
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="ud-kind" className="block text-xs font-medium text-slate-700 mb-1">
                Document Type
              </label>
              <select
                id="ud-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as 'receipt' | 'bill')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="receipt">Payment Receipt</option>
                <option value="bill">Hospital / Lab Bill</option>
              </select>
            </div>
            <div>
              <label htmlFor="ud-status" className="block text-xs font-medium text-slate-700 mb-1">
                Payment Status
              </label>
              <select
                id="ud-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'Paid' | 'Pending' | 'Insurance Covered')
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Insurance Covered">Insurance Covered</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ud-title" className="block text-xs font-medium text-slate-700 mb-1">
              Document Title
            </label>
            <input
              id="ud-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Outpatient Pharmacy Prescription Receipt"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="ud-amt" className="block text-xs font-medium text-slate-700 mb-1">
                Amount ($)
              </label>
              <input
                id="ud-amt"
                type="number"
                step="0.01"
                min="0"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="75.00"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ud-date" className="block text-xs font-medium text-slate-700 mb-1">
                Date
              </label>
              <input
                id="ud-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ud-inv" className="block text-xs font-medium text-slate-700 mb-1">
                Invoice #
              </label>
              <input
                id="ud-inv"
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="RX-4021"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label htmlFor="ud-file" className="block text-xs font-medium text-slate-700">
              Upload Receipt / Bill Photo (PNG, JPG, WEBP)
            </label>
            <input
              id="ud-file"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
            />
            {!imageDataUrl && (
              <div>
                <label htmlFor="ud-preset" className="block text-[11px] text-slate-500 mb-1 mt-2">
                  Or attach a verified clinic sample scan:
                </label>
                <select
                  id="ud-preset"
                  value={presetImage}
                  onChange={(e) => setPresetImage(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="/src/assets/images/receipt_pharmacy_sample_1797574436632.jpg">
                    Pharmacy Receipt Scan
                  </option>
                  <option value="/src/assets/images/receipt_lab_diagnostics_1797574438303.jpg">
                    Diagnostic Laboratory Receipt Scan
                  </option>
                  <option value="">Digital Itemized Bill (No Photo)</option>
                </select>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              {saving ? 'Uploading...' : 'Attach to Patient Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
