import React, { useState } from 'react';
import { Printer, X, ZoomIn, ZoomOut, FileText } from 'lucide-react';
import type { BillingDocument } from '../shared/types';

interface DocumentInspectorModalProps {
  documentItem: BillingDocument;
  patientName: string;
  patientId: string;
  onClose: () => void;
}

export const DocumentInspectorModal: React.FC<DocumentInspectorModalProps> = ({
  documentItem,
  patientName,
  patientId,
  onClose,
}) => {
  const [zoomed, setZoomed] = useState(false);
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-inspector-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="doc-inspector-title"
              className="font-display text-lg font-semibold text-slate-900 truncate"
            >
              {documentItem.title}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {documentItem.kind === 'receipt' ? 'Payment Receipt' : 'Medical Bill'} ·{' '}
              {documentItem.invoiceNumber} · {documentItem.date}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {documentItem.imageUrl && !imgError && (
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                <span>{zoomed ? 'Fit View' : 'Zoom Photo'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document viewer"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Photo of Receipt/Bill or Archival Statement Sheet */}
          <div className="lg:col-span-7 bg-slate-100 border border-slate-200 rounded-xl p-4 flex items-center justify-center overflow-auto max-h-[65vh]">
            {documentItem.imageUrl && !imgError ? (
              <img
                src={documentItem.imageUrl}
                alt={`${documentItem.title} photo`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className={`rounded-lg shadow-sm transition-transform duration-200 ${
                  zoomed ? 'w-full scale-125 origin-top' : 'max-h-[58vh] w-auto object-contain'
                }`}
              />
            ) : (
              <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 shadow-xs space-y-5">
                <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                  <div>
                    <div className="font-display text-base font-bold text-slate-900">
                      Alderbrook Health
                    </div>
                    <div className="text-xs text-slate-500">
                      Clinical Billing & Outpatient Archive
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs text-slate-600 tabular-nums">
                    <div>{documentItem.invoiceNumber}</div>
                    <div>{documentItem.date}</div>
                  </div>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div>
                    <span className="text-slate-400">Patient:</span> {patientName} ({patientId})
                  </div>
                  <div>
                    <span className="text-slate-400">Attending Physician:</span>{' '}
                    {documentItem.issuedByDoctor}
                  </div>
                </div>
                <div className="border-t border-b border-slate-200 py-3 space-y-2">
                  {documentItem.lineItems.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-xs text-slate-700 gap-4">
                      <span>{item.label}</span>
                      <span className="font-mono tabular-nums font-medium">
                        ${item.cost.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-teal-800 uppercase tracking-wide">
                    Status: {documentItem.status}
                  </span>
                  <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    ${documentItem.amount.toFixed(2)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Right: Structured Summary */}
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <FileText className="w-4 h-4 text-teal-700" />
                <span>Verified Clinical Billing Record</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Patient</div>
                  <div className="font-medium text-slate-900">{patientName}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Patient ID</div>
                  <div className="font-mono text-slate-900 tabular-nums">{patientId}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Issuing Doctor</div>
                  <div className="font-medium text-slate-900">{documentItem.issuedByDoctor}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Settlement Status</div>
                  <div className="font-medium text-teal-800">{documentItem.status}</div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-3">
                Itemized Breakdown
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {documentItem.lineItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="text-slate-700">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-900 font-medium shrink-0">
                      {item.cost < 0 ? `-$${Math.abs(item.cost).toFixed(2)}` : `$${item.cost.toFixed(2)}`}
                    </span>
                  </div>
                ))}
                <div className="px-3.5 py-3 bg-slate-50 flex items-center justify-between font-semibold text-slate-900">
                  <span>Total Amount</span>
                  <span className="font-mono tabular-nums text-base">
                    ${documentItem.amount.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
