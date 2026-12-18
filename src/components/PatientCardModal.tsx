import React from 'react';
import { Printer, X } from 'lucide-react';
import type { PatientRecord } from '../shared/types';

interface PatientCardModalProps {
  patient: PatientRecord;
  showDobHint?: boolean;
  onClose: () => void;
}

export const PatientCardModal: React.FC<PatientCardModalProps> = ({
  patient,
  showDobHint = false,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-card-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="patient-card-title" className="font-display text-base font-semibold text-slate-900">
            Digital Patient Access Card
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Card</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close patient card"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="bg-slate-900 text-white rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-display text-base font-bold tracking-tight">
                  Alderbrook Health
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  Patient Medical Vault Credential
                </div>
              </div>
              <div className="font-mono text-xs text-teal-300 tabular-nums">
                {patient.patientId}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-800">
              <div>
                <div className="text-[11px] text-slate-400">Patient Name</div>
                <div className="text-sm font-semibold mt-0.5">{patient.fullName}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Blood Group</div>
                <div className="text-sm font-semibold font-mono mt-0.5">{patient.bloodGroup}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Appointed Doctor</div>
                <div className="text-sm font-medium mt-0.5">{patient.appointedDoctorName}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Date of Birth (Login Password)</div>
                <div className="text-sm font-mono tabular-nums mt-0.5">{patient.dateOfBirth}</div>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-4">
            {showDobHint ? (
              <p>
                Provide this Patient ID (<span className="font-mono font-semibold text-slate-900">{patient.patientId}</span>) and Date of Birth (<span className="font-mono font-semibold text-slate-900">{patient.dateOfBirth}</span>) to the patient. They can sign in via the Patient Portal to read their history, receipts, and bills.
              </p>
            ) : (
              <p>
                Sign in anytime on the Alderbrook Health home page using your Patient ID and Date of Birth (<span className="font-mono">YYYY-MM-DD</span>) to review your records and payment receipts.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
