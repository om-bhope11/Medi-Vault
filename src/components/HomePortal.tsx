import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import type { AuthSession, DoctorPublicProfile } from '../shared/types';
import { apiRequest, getDeviceLabel, getOrCreateDeviceId } from '../utils/api';

interface HomePortalProps {
  doctors: DoctorPublicProfile[];
  pendingDoctorRequest: {
    requestId: string;
    doctorId: string;
    doctorName: string;
    deviceLabel: string;
    challengeToken: string;
    status: 'pending' | 'rejected';
  } | null;
  onSetPendingDoctorRequest: (
    req: {
      requestId: string;
      doctorId: string;
      doctorName: string;
      deviceLabel: string;
      challengeToken: string;
      status: 'pending' | 'rejected';
    } | null
  ) => void;
  onLoginSuccess: (session: AuthSession) => void;
  onOpenAdminLaptop: () => void;
}

export const HomePortal: React.FC<HomePortalProps> = ({
  doctors,
  pendingDoctorRequest,
  onSetPendingDoctorRequest,
  onLoginSuccess,
  onOpenAdminLaptop,
}) => {
  const [heroImgError, setHeroImgError] = useState(false);

  // Patient login state
  const [patientId, setPatientId] = useState('');
  const [patientDob, setPatientDob] = useState('');
  const [showPatientDob, setShowPatientDob] = useState(false);
  const [patientLoading, setPatientLoading] = useState(false);
  const [patientError, setPatientError] = useState<string | null>(null);

  // Doctor login state
  const [doctorId, setDoctorId] = useState('');
  const [doctorPassword, setDoctorPassword] = useState('');
  const [showDoctorPassword, setShowDoctorPassword] = useState(false);
  const [doctorLoading, setDoctorLoading] = useState(false);
  const [doctorError, setDoctorError] = useState<string | null>(null);

  // Poll approval status while doctor request is pending
  useEffect(() => {
    if (!pendingDoctorRequest || pendingDoctorRequest.status !== 'pending') {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await apiRequest<{ status: 'pending' | 'approved' | 'rejected' }>(
          `/api/auth/doctor/approval-status?requestId=${encodeURIComponent(
            pendingDoctorRequest.requestId
          )}`
        );
        if (cancelled) return;

        if (res.status === 'approved') {
          const session = await apiRequest<AuthSession>('/api/auth/doctor/exchange', {
            method: 'POST',
            body: { challengeToken: pendingDoctorRequest.challengeToken },
          });
          if (!cancelled) {
            onSetPendingDoctorRequest(null);
            onLoginSuccess(session);
          }
        } else if (res.status === 'rejected') {
          onSetPendingDoctorRequest({
            ...pendingDoctorRequest,
            status: 'rejected',
          });
        }
      } catch {
        // Keep polling gently if transient network error
      }
    };

    poll();
    const timer = window.setInterval(poll, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [pendingDoctorRequest, onLoginSuccess, onSetPendingDoctorRequest]);

  const handlePatientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPatientError(null);
    if (!patientId.trim() || !patientDob.trim()) {
      setPatientError('Please enter both your Patient ID and Date of Birth.');
      return;
    }
    setPatientLoading(true);
    try {
      const session = await apiRequest<AuthSession>('/api/auth/patient/login', {
        method: 'POST',
        body: {
          patientId: patientId.trim(),
          password: patientDob.trim(),
        },
      });
      onLoginSuccess(session);
    } catch (err) {
      setPatientError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setPatientLoading(false);
    }
  };

  const handleDoctorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDoctorError(null);
    if (!doctorId.trim() || !doctorPassword) {
      setDoctorError('Please enter both your Doctor ID and Doctor Password.');
      return;
    }
    setDoctorLoading(true);
    try {
      const deviceId = getOrCreateDeviceId();
      const deviceLabel = getDeviceLabel();
      const res = await apiRequest<{
        status: 'approved' | 'pending';
        token?: string;
        role?: 'doctor';
        userId?: string;
        displayName?: string;
        deviceId?: string;
        requestId?: string;
        doctorId?: string;
        doctorName?: string;
        deviceLabel?: string;
        challengeToken?: string;
      }>('/api/auth/doctor/login', {
        method: 'POST',
        body: {
          doctorId: doctorId.trim(),
          password: doctorPassword,
          deviceId,
          deviceLabel,
        },
      });

      if (res.status === 'approved' && res.token && res.userId && res.displayName) {
        onSetPendingDoctorRequest(null);
        onLoginSuccess({
          token: res.token,
          role: 'doctor',
          userId: res.userId,
          displayName: res.displayName,
          deviceId: res.deviceId,
        });
      } else if (res.status === 'pending' && res.requestId && res.challengeToken) {
        onSetPendingDoctorRequest({
          requestId: res.requestId,
          doctorId: res.doctorId ?? doctorId.trim().toUpperCase(),
          doctorName: res.doctorName ?? doctorId.trim().toUpperCase(),
          deviceLabel: res.deviceLabel ?? deviceLabel,
          challengeToken: res.challengeToken,
          status: 'pending',
        });
      }
    } catch (err) {
      setDoctorError(err instanceof Error ? err.message : 'Doctor verification failed.');
    } finally {
      setDoctorLoading(false);
    }
  };

  return (
    <div className="space-y-16 pb-20">
      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 lg:pt-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <div className="text-xs font-medium text-teal-800 tracking-wide">
              Alderbrook Clinical Records System · Patient &amp; Physician Access
            </div>
            <h1
              className="font-display font-bold text-slate-900 tracking-tight leading-[1.12]"
              style={{ fontSize: 'clamp(2.25rem, 3.6vw, 3.35rem)', textWrap: 'balance' }}
            >
              Unified medical records with verified device access.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Patients sign in with their Patient ID and Date of Birth to inspect medical histories, appointed physicians, and itemized receipt photos in strict read-only safety. Doctors authenticate through Admin Laptop device approval to register patients and manage clinical care.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-2 text-xs text-slate-500">
              <span>Read-only patient privacy</span>
              <span aria-hidden="true">·</span>
              <span>Admin-approved doctor devices</span>
              <span aria-hidden="true">·</span>
              <span>Verified receipt &amp; bill vault</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[260px] lg:min-h-[360px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              {!heroImgError ? (
                <img
                  src="/src/assets/images/hero_clinic_atrium_1797574436788.jpg"
                  alt="Alderbrook Health sunlit modern clinical reception atrium"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-teal-50">
                  <Stethoscope className="w-10 h-10 text-teal-700 mb-3" />
                  <div className="font-display text-lg font-semibold text-slate-800">
                    Alderbrook Health Outpatient Center
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Dual Login Portals (Primary User Requirement) */}
      <section id="portals-section" className="max-w-7xl mx-auto px-4 sm:px-6 scroll-mt-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Choose Your Access Portal
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Select Patient Login to view your personal health vault, or Doctor Login for clinical administration.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAdminLaptop}
            className="text-xs font-medium text-slate-600 hover:text-teal-800 underline underline-offset-4 cursor-pointer"
          >
            Administrator? Open Admin Laptop Console
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Option 1: Patient Login */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-4 mb-6">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    Patient Login
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Medical history · Receipt &amp; bill photos · Appointed doctor
                  </p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-100 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5 text-teal-700" />
                </div>
              </div>

              <form onSubmit={handlePatientSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="patient-login-id"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Patient ID
                  </label>
                  <input
                    id="patient-login-id"
                    type="text"
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    placeholder="e.g. PAT-1042"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-700"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="patient-login-dob"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Password (Date of Birth)
                    </label>
                    <span className="text-xs text-slate-500 font-mono">YYYY-MM-DD</span>
                  </div>
                  <div className="relative">
                    <input
                      id="patient-login-dob"
                      type={showPatientDob ? 'text' : 'password'}
                      value={patientDob}
                      onChange={(e) => setPatientDob(e.target.value)}
                      placeholder="1992-05-14"
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPatientDob((s) => !s)}
                      aria-label={showPatientDob ? 'Hide date of birth password' : 'Show date of birth password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPatientDob ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {patientError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{patientError}</span>
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={patientLoading}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {patientLoading ? 'Verifying Record...' : 'Sign In as Patient'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPatientId('PAT-1042');
                      setPatientDob('1992-05-14');
                      setPatientError(null);
                    }}
                    className="text-xs font-medium text-teal-800 hover:text-teal-900 underline underline-offset-4 cursor-pointer"
                  >
                    Fill Demo Patient (PAT-1042)
                  </button>
                </div>
              </form>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                Strict read-only vault: patients cannot edit, alter, or delete medical records.
              </span>
            </div>
          </div>

          {/* Option 2: Doctor Login */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-4 mb-6">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    Doctor Login
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Admin Laptop approval · Register patients · Edit medical charts &amp; receipts
                  </p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                  <Stethoscope className="w-5 h-5 text-slate-800" />
                </div>
              </div>

              {pendingDoctorRequest ? (
                <div className="space-y-4">
                  {pendingDoctorRequest.status === 'pending' ? (
                    <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                        <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>Waiting for Admin Laptop Approval</span>
                      </div>
                      <p className="text-xs text-amber-900/90 leading-relaxed">
                        Credentials verified for <span className="font-semibold">{pendingDoctorRequest.doctorName}</span>. Your device request has been dispatched to the Admin Laptop. This screen will unlock automatically once approved.
                      </p>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-amber-200/70 text-xs">
                        <div>
                          <span className="text-amber-800/70">Request ID:</span>{' '}
                          <span className="font-mono font-semibold text-amber-950">
                            {pendingDoctorRequest.requestId}
                          </span>
                        </div>
                        <div>
                          <span className="text-amber-800/70">Device:</span>{' '}
                          <span className="font-medium text-amber-950">
                            {pendingDoctorRequest.deviceLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-red-50 border border-red-200 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-red-900">
                        <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                        <span>Device Request Declined</span>
                      </div>
                      <p className="text-xs text-red-800">
                        The administrator declined access for {pendingDoctorRequest.deviceLabel}. Contact clinic administration or submit a new request.
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={onOpenAdminLaptop}
                      className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      Open Admin Laptop Console
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetPendingDoctorRequest(null)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      Back to Doctor Login
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleDoctorSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="doctor-login-id"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Doctor ID
                    </label>
                    <input
                      id="doctor-login-id"
                      type="text"
                      value={doctorId}
                      onChange={(e) => setDoctorId(e.target.value)}
                      placeholder="e.g. DOC-201"
                      autoComplete="username"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-slate-800"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="doctor-login-password"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Doctor Password
                    </label>
                    <div className="relative">
                      <input
                        id="doctor-login-password"
                        type={showDoctorPassword ? 'text' : 'password'}
                        value={doctorPassword}
                        onChange={(e) => setDoctorPassword(e.target.value)}
                        placeholder="Enter physician password"
                        autoComplete="current-password"
                        className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDoctorPassword((s) => !s)}
                        aria-label={showDoctorPassword ? 'Hide doctor password' : 'Show doctor password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showDoctorPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {doctorError && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                      <span>{doctorError}</span>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="submit"
                      disabled={doctorLoading}
                      className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {doctorLoading ? 'Checking Device...' : 'Sign In as Doctor'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDoctorId('DOC-201');
                        setDoctorPassword('Doctor@2026');
                        setDoctorError(null);
                      }}
                      className="text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                    >
                      Fill Demo Doctor (DOC-201)
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-slate-700 shrink-0" />
              <span>
                First-time devices require one-time Admin Laptop approval before clinical login.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Attractive & Useful Clinic Capabilities + Physician Directory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-slate-200">
          <div className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900">
              01. Interactive Vitals &amp; Visit Timeline
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every patient vault plots blood pressure and heart rate trajectories across appointments alongside prescribed medications and physician notes.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900">
              02. Photo Receipt &amp; Bill Inspector
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              High-resolution pharmacy receipts and hospital billing statements open in a zoomable document viewer with itemized breakdowns and print support.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900">
              03. Digital Patient Access Cards
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              When doctors onboard a new patient, the portal issues a printable Digital Access Card pairing their Patient ID with their Date of Birth credential.
            </p>
          </div>
        </div>

        {doctors.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Appointed Clinic Physicians
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Board-certified specialists assigned to patient medical charts
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-teal-800 font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>Verified Medical Staff</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {doctors.map((doc) => (
                <div
                  key={doc.doctorId}
                  className="flex items-center gap-4 p-4 rounded-lg border border-slate-200 bg-slate-50/50"
                >
                  {doc.avatarUrl ? (
                    <img
                      src={doc.avatarUrl}
                      alt={doc.fullName}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-lg bg-slate-200 flex items-center justify-center font-display font-bold text-slate-700 shrink-0">
                      {doc.fullName
                        .replace('Dr. ', '')
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-display text-sm font-semibold text-slate-900 truncate">
                      {doc.fullName}
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {doc.department} · {doc.specialization}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                      {doc.doctorId} · {doc.licenseNumber}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
