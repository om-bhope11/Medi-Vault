import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CreditCard,
  FileImage,
  Lock,
  Receipt,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import type { BillingDocument, PatientRecord } from '../shared/types';
import { DocumentInspectorModal } from './DocumentInspectorModal';
import { PatientCardModal } from './PatientCardModal';
import { VitalsTrendChart } from './VitalsTrendChart';

interface PatientPortalViewProps {
  patient: PatientRecord;
  isDoctorPreview?: boolean;
  onExitPreview?: () => void;
}

export const PatientPortalView: React.FC<PatientPortalViewProps> = ({
  patient,
  isDoctorPreview = false,
  onExitPreview,
}) => {
  const [activeTab, setActiveTab] = useState<'history' | 'documents'>('history');
  const [docFilter, setDocFilter] = useState<'all' | 'receipt' | 'bill'>('all');
  const [selectedDoc, setSelectedDoc] = useState<BillingDocument | null>(null);
  const [showIdCard, setShowIdCard] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const filteredDocuments = useMemo(() => {
    if (docFilter === 'all') return patient.documents;
    return patient.documents.filter((d) => d.kind === docFilter);
  }, [docFilter, patient.documents]);

  const billingSummary = useMemo(() => {
    let totalAmount = 0;
    let receipts = 0;
    let bills = 0;
    for (const d of patient.documents) {
      totalAmount += d.amount;
      if (d.kind === 'receipt') receipts += 1;
      else bills += 1;
    }
    return { totalAmount, receipts, bills };
  }, [patient.documents]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {isDoctorPreview && onExitPreview ? (
        <div className="bg-slate-900 text-white rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm">
            <UserCheck className="w-4 h-4 text-teal-300 shrink-0" />
            <span>
              Doctor Preview Mode — Viewing the exact read-only portal for{' '}
              <span className="font-semibold">{patient.fullName}</span> ({patient.patientId})
            </span>
          </div>
          <button
            type="button"
            onClick={onExitPreview}
            className="px-3.5 py-1.5 text-xs font-medium bg-white text-slate-900 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Doctor Editor</span>
          </button>
        </div>
      ) : (
        <div className="bg-teal-50/70 border border-teal-200 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-teal-900">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-teal-700 shrink-0" />
            <span>
              Read-Only Patient Vault — You can inspect your medical records, doctor notes, receipts, and bills. Editing is restricted to your appointed doctor.
            </span>
          </div>
          <span className="font-mono text-teal-800 tabular-nums">{patient.patientId}</span>
        </div>
      )}

      {/* Patient Overview & Appointed Doctor */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Patient ID · {patient.patientId} · DOB {patient.dateOfBirth}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                {patient.fullName}
              </h1>
              <p className="text-sm text-slate-600 mt-1">{patient.primaryCondition}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowIdCard(true)}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Digital ID Card</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-sm">
            <div>
              <div className="text-xs text-slate-500">Blood Group</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5">
                {patient.bloodGroup}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Gender</div>
              <div className="font-medium text-slate-900 mt-0.5">{patient.gender}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Known Allergies</div>
              <div className="font-medium text-slate-900 mt-0.5">
                {patient.allergies.join(', ')}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Next Appointment</div>
              <div className="font-mono text-slate-900 mt-0.5 tabular-nums">
                {patient.nextAppointment ?? 'Not scheduled'}
              </div>
            </div>
          </div>
        </div>

        {/* Appointed Doctor Card */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
              <Stethoscope className="w-4 h-4" />
              <span>Appointed Physician</span>
            </div>
            <div>
              <div className="font-display text-xl font-bold text-slate-900">
                {patient.appointedDoctorName}
              </div>
              <div className="text-sm text-slate-600 mt-0.5">
                {patient.appointedDoctorDepartment}
              </div>
              <div className="text-xs font-mono text-slate-400 mt-1 tabular-nums">
                Doctor ID · {patient.appointedDoctorId}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4 mt-4 border-t border-slate-100 text-xs">
            <div>
              <div className="text-slate-500">Medical Visits</div>
              <div className="font-mono text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                {patient.medicalHistory.length}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Receipts &amp; Bills</div>
              <div className="font-mono text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                {patient.documents.length}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Vitals Trajectory */}
      <VitalsTrendChart vitals={patient.vitals} />

      {/* Main Content Tabs: Medical History vs Receipts & Bills */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Medical History ({patient.medicalHistory.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'documents'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Receipts &amp; Bill Photos ({patient.documents.length})
            </button>
          </div>

          {activeTab === 'documents' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'receipt', 'bill'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setDocFilter(kind)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    docFilter === kind
                      ? 'bg-white text-teal-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {kind === 'all'
                    ? `All (${patient.documents.length})`
                    : kind === 'receipt'
                      ? `Receipts (${billingSummary.receipts})`
                      : `Bills (${billingSummary.bills})`}
                </button>
              ))}
            </div>
          )}
        </div>

        {activeTab === 'history' ? (
          patient.medicalHistory.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              No consultation history entries recorded yet.
            </div>
          ) : (
            <div className="space-y-4">
              {patient.medicalHistory.map((entry) => (
                <article
                  key={entry.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {entry.date} · {entry.doctorName} ({entry.doctorId})
                      </div>
                      <h3 className="font-display text-lg font-semibold text-slate-900 mt-1">
                        {entry.visitType}
                      </h3>
                    </div>
                    {entry.followUpDate && (
                      <div className="text-xs text-teal-800 font-mono tabular-nums inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Follow-up: {entry.followUpDate}</span>
                      </div>
                    )}
                  </div>

                  <div className="text-sm">
                    <span className="font-medium text-slate-900">Diagnosis: </span>
                    <span className="text-slate-700">{entry.diagnosis}</span>
                  </div>

                  {entry.clinicalNotes && (
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {entry.clinicalNotes}
                    </p>
                  )}

                  {entry.prescription.length > 0 && (
                    <div className="pt-3 border-t border-slate-100">
                      <div className="text-xs font-medium text-slate-500 mb-1.5">
                        Prescribed Medications &amp; Regimen
                      </div>
                      <ul className="text-sm text-slate-800 space-y-1">
                        {entry.prescription.map((med, i) => (
                          <li key={i} className="flex items-center gap-2">
                            <span className="text-teal-700 font-mono text-xs">•</span>
                            <span>{med}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )
        ) : filteredDocuments.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            No receipts or bills match this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDocuments.map((doc) => {
              const imgFailed = Boolean(brokenImages[doc.id]);
              return (
                <article
                  key={doc.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div className="aspect-[4/3] bg-slate-100 border-b border-slate-200 overflow-hidden relative flex items-center justify-center">
                    {doc.imageUrl && !imgFailed ? (
                      <img
                        src={doc.imageUrl}
                        alt={`${doc.title} photo`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [doc.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full p-5 bg-gradient-to-br from-slate-50 to-slate-100 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
                          <span>{doc.invoiceNumber}</span>
                          <span>{doc.date}</span>
                        </div>
                        <div className="space-y-1.5">
                          <Receipt className="w-6 h-6 text-teal-700" />
                          <div className="font-display text-sm font-semibold text-slate-800">
                            Digital {doc.kind === 'receipt' ? 'Payment Receipt' : 'Medical Bill'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {doc.lineItems.length} itemized clinical entries
                          </div>
                        </div>
                        <div className="text-xs font-mono text-slate-700">
                          Total: ${doc.amount.toFixed(2)}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {doc.kind === 'receipt' ? 'Receipt' : 'Bill'} · {doc.invoiceNumber} ·{' '}
                        {doc.date}
                      </div>
                      <h3 className="font-display text-base font-semibold text-slate-900 mt-1">
                        {doc.title}
                      </h3>
                      <div className="text-xs text-slate-600 mt-1">
                        Issued by {doc.issuedByDoctor} · {doc.status}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                      <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                        ${doc.amount.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedDoc(doc)}
                        className="px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FileImage className="w-3.5 h-3.5" />
                        <span>Inspect {doc.kind === 'receipt' ? 'Receipt' : 'Bill'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {selectedDoc && (
        <DocumentInspectorModal
          documentItem={selectedDoc}
          patientName={patient.fullName}
          patientId={patient.patientId}
          onClose={() => setSelectedDoc(null)}
        />
      )}

      {showIdCard && (
        <PatientCardModal patient={patient} onClose={() => setShowIdCard(false)} />
      )}
    </div>
  );
};
