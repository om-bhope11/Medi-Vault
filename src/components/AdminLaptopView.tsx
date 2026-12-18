import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Laptop,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AuditLogEntry,
  AuthSession,
  DoctorApprovalRequest,
  DoctorPublicProfile,
} from '../shared/types';
import { apiRequest } from '../utils/api';

interface AdminLaptopViewProps {
  session: AuthSession | null;
  onAdminLoginSuccess: (session: AuthSession) => void;
}

interface AdminDashboardData {
  doctors: DoctorPublicProfile[];
  approvals: DoctorApprovalRequest[];
  auditLogs: AuditLogEntry[];
  stats: {
    patientCount: number;
    doctorCount: number;
    pendingApprovals: number;
    approvedDevices: number;
  };
}

export const AdminLaptopView: React.FC<AdminLaptopViewProps> = ({
  session,
  onAdminLoginSuccess,
}) => {
  const [adminStatus, setAdminStatus] = useState<{
    configured: boolean;
    mode: 'env' | 'claimed' | 'unclaimed';
  } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [showAddDoctorModal, setShowAddDoctorModal] = useState(false);

  const isAdminAuthenticated = session?.role === 'admin';

  useEffect(() => {
    if (isAdminAuthenticated) return;
    apiRequest<{ configured: boolean; mode: 'env' | 'claimed' | 'unclaimed' }>('/api/admin/status')
      .then((res) => setAdminStatus(res))
      .catch(() => setAdminStatus({ configured: true, mode: 'claimed' }));
  }, [isAdminAuthenticated]);

  const fetchDashboard = useCallback(async () => {
    if (!session || session.role !== 'admin') return;
    setLoadingDash(true);
    try {
      const data = await apiRequest<AdminDashboardData>('/api/admin/dashboard', {
        token: session.token,
      });
      setDashboard(data);
    } catch {
      // ignore transient poll failures
    } finally {
      setLoadingDash(false);
    }
  }, [session]);

  useEffect(() => {
    if (!isAdminAuthenticated) return;
    fetchDashboard();
    const timer = window.setInterval(fetchDashboard, 2500);
    return () => window.clearInterval(timer);
  }, [isAdminAuthenticated, fetchDashboard]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passcode.trim()) {
      setAuthError('Please enter an administrator passcode.');
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint =
        adminStatus?.mode === 'unclaimed' ? '/api/admin/claim' : '/api/admin/login';
      const newSession = await apiRequest<AuthSession>(endpoint, {
        method: 'POST',
        body: { passcode: passcode.trim() },
      });
      setPasscode('');
      onAdminLoginSuccess(newSession);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDecision = async (requestId: string, decision: 'approved' | 'rejected') => {
    if (!session) return;
    await apiRequest(`/api/admin/approvals/${encodeURIComponent(requestId)}/decision`, {
      method: 'POST',
      token: session.token,
      body: { decision },
    });
    await fetchDashboard();
  };

  const handleRevoke = async (requestId: string) => {
    if (!session) return;
    await apiRequest(`/api/admin/approvals/${encodeURIComponent(requestId)}/revoke`, {
      method: 'POST',
      token: session.token,
    });
    await fetchDashboard();
  };

  const handleToggleDoctor = async (doctor: DoctorPublicProfile) => {
    if (!session) return;
    await apiRequest(`/api/admin/doctors/${encodeURIComponent(doctor.doctorId)}`, {
      method: 'PATCH',
      token: session.token,
      body: { active: !doctor.active },
    });
    await fetchDashboard();
  };

  if (!isAdminAuthenticated) {
    const isUnclaimed = adminStatus?.mode === 'unclaimed';
    return (
      <div className="max-w-lg mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Clinic Hardware Security Gatekeeper
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
                {isUnclaimed ? 'Set Up Admin Laptop' : 'Admin Laptop Sign-In'}
              </h1>
            </div>
            <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
              <Laptop className="w-5 h-5 text-slate-800" />
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            {isUnclaimed
              ? 'First-run setup: create an administrator passcode (minimum 6 characters) to lock this Admin Laptop console. Once claimed, doctors must receive approval here before accessing patient charts from new devices.'
              : 'Enter the administrator passcode to review incoming Doctor login requests, approve clinical workstations, and manage physician accounts.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-passcode-input"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                {isUnclaimed ? 'Create Administrator Passcode' : 'Administrator Passcode'}
              </label>
              <input
                id="admin-passcode-input"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={isUnclaimed ? 'Choose passcode (min 6 chars)' : 'Enter passcode'}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>

            {authError && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {authLoading
                ? 'Verifying...'
                : isUnclaimed
                  ? 'Initialize Admin Laptop Console'
                  : 'Unlock Admin Laptop Console'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const pendingList = dashboard?.approvals.filter((a) => a.status === 'pending') ?? [];
  const approvedList = dashboard?.approvals.filter((a) => a.status === 'approved') ?? [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Admin Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-slate-500">
            Admin Laptop Console · Live Device Approval Gate
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            Physician Access &amp; Device Authorization
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => fetchDashboard()}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDash ? 'animate-spin' : ''}`} />
            <span>Refresh Queue</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddDoctorModal(true)}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add New Doctor</span>
          </button>
        </div>
      </div>

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Pending Approvals</div>
          <div className="font-mono text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {dashboard?.stats.pendingApprovals ?? 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Approved Doctor Devices</div>
          <div className="font-mono text-2xl font-bold text-teal-800 tabular-nums mt-1">
            {dashboard?.stats.approvedDevices ?? 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Registered Doctors</div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {dashboard?.stats.doctorCount ?? 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Managed Patient Vaults</div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {dashboard?.stats.patientCount ?? 0}
          </div>
        </div>
      </div>

      {/* Pending Doctor Login Requests */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Pending Doctor Device Requests ({pendingList.length})
            </h2>
            <p className="text-xs text-slate-500">
              Approve a physician&apos;s workstation to allow them to sign in from their own device
            </p>
          </div>
        </div>

        {pendingList.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
            No pending doctor login requests right now. When a doctor attempts to sign in from a new device, their approval request appears here automatically.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-amber-200 bg-amber-50/40 rounded-lg">
            {pendingList.map((req) => (
              <div
                key={req.requestId}
                className="p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="font-display text-base font-semibold text-slate-900">
                      {req.doctorName}
                    </span>
                    <span className="font-mono text-xs text-slate-500">({req.doctorId})</span>
                  </div>
                  <div className="text-xs text-slate-600 font-mono tabular-nums">
                    {req.department} · Device: {req.deviceLabel} · Request {req.requestId} ·{' '}
                    {req.requestedAt.slice(0, 19).replace('T', ' ')}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDecision(req.requestId, 'approved')}
                    className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Device</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision(req.requestId, 'rejected')}
                    className="px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Approved Devices & Doctor Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Authorized Doctor Devices ({approvedList.length})
          </h2>
          {approvedList.length === 0 ? (
            <p className="text-xs text-slate-500">No devices authorized yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {approvedList.map((dev) => (
                <div
                  key={dev.requestId}
                  className="p-3.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {dev.doctorName} ({dev.doctorId})
                    </div>
                    <div className="text-slate-500 font-mono mt-0.5">{dev.deviceLabel}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRevoke(dev.requestId)}
                    className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Doctor Accounts ({dashboard?.doctors.length ?? 0})
            </h2>
            <button
              type="button"
              onClick={() => setShowAddDoctorModal(true)}
              className="text-xs font-medium text-teal-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Doctor</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {(dashboard?.doctors ?? []).map((doc) => (
              <div
                key={doc.doctorId}
                className="p-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {doc.fullName}{' '}
                    <span className="font-mono text-slate-500 font-normal">({doc.doctorId})</span>
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {doc.department} · {doc.licenseNumber}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleDoctor(doc)}
                  className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                    doc.active
                      ? 'bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100'
                      : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {doc.active ? 'Active' : 'Suspended'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Security Audit Log */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-slate-700" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Clinic Security &amp; Access Audit Log
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                <th className="py-2.5 pr-4 font-medium">Actor</th>
                <th className="py-2.5 pr-4 font-medium">Action</th>
                <th className="py-2.5 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(dashboard?.auditLogs ?? []).map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-4 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                    {log.timestamp.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                    {log.actorName}
                  </td>
                  <td className="py-2.5 pr-4 text-teal-800 whitespace-nowrap">{log.action}</td>
                  <td className="py-2.5 text-slate-600">{log.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showAddDoctorModal && session && (
        <AddDoctorModal
          token={session.token}
          onClose={() => setShowAddDoctorModal(false)}
          onCreated={() => {
            setShowAddDoctorModal(false);
            fetchDashboard();
          }}
        />
      )}
    </div>
  );
};

const AddDoctorModal: React.FC<{
  token: string;
  onClose: () => void;
  onCreated: () => void;
}> = ({ token, onClose, onCreated }) => {
  const [doctorId, setDoctorId] = useState('DOC-203');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Pediatrics');
  const [specialization, setSpecialization] = useState('Outpatient Care');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/admin/doctors', {
        method: 'POST',
        token,
        body: { doctorId, fullName, department, specialization, password },
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register doctor.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-doc-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="add-doc-title" className="font-display text-base font-semibold text-slate-900">
            Register New Doctor Account
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add doctor modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="ad-id" className="block text-xs font-medium text-slate-700 mb-1">
              Doctor ID
            </label>
            <input
              id="ad-id"
              type="text"
              required
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="ad-name" className="block text-xs font-medium text-slate-700 mb-1">
              Full Name
            </label>
            <input
              id="ad-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Dr. Priya Nair"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-dept" className="block text-xs font-medium text-slate-700 mb-1">
                Department
              </label>
              <input
                id="ad-dept"
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ad-spec" className="block text-xs font-medium text-slate-700 mb-1">
                Specialization
              </label>
              <input
                id="ad-spec"
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label htmlFor="ad-pw" className="block text-xs font-medium text-slate-700 mb-1">
              Doctor Password (min 6 characters)
            </label>
            <input
              id="ad-pw"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
              className="px-5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              {saving ? 'Registering...' : 'Create Doctor Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
