import React, { useCallback, useEffect, useState } from 'react';
import { AdminLaptopView } from './components/AdminLaptopView';
import { DoctorWorkspaceView } from './components/DoctorWorkspaceView';
import { HomePortal } from './components/HomePortal';
import { PatientPortalView } from './components/PatientPortalView';
import { TopBar, type AppView } from './components/TopBar';
import type { AuthSession, DoctorPublicProfile, PatientRecord } from './shared/types';
import { apiRequest } from './utils/api';

interface PendingDoctorRequest {
  requestId: string;
  doctorId: string;
  doctorName: string;
  deviceLabel: string;
  challengeToken: string;
  status: 'pending' | 'rejected';
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [publicDoctors, setPublicDoctors] = useState<DoctorPublicProfile[]>([]);
  const [pendingDoctorRequest, setPendingDoctorRequest] =
    useState<PendingDoctorRequest | null>(null);

  // Patient portal data
  const [patientRecord, setPatientRecord] = useState<PatientRecord | null>(null);
  const [patientLoading, setPatientLoading] = useState(false);

  // Doctor workspace data
  const [doctorProfile, setDoctorProfile] = useState<DoctorPublicProfile | null>(null);
  const [workspaceDoctors, setWorkspaceDoctors] = useState<DoctorPublicProfile[]>([]);
  const [workspacePatients, setWorkspacePatients] = useState<PatientRecord[]>([]);
  const [doctorLoading, setDoctorLoading] = useState(false);

  const [portalError, setPortalError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ doctors: DoctorPublicProfile[] }>('/api/public/clinic-summary')
      .then((res) => setPublicDoctors(res.doctors ?? []))
      .catch(() => {
        // Keep empty list gracefully on transient network issue
      });
  }, []);

  const loadPatientPortal = useCallback(async (activeSession: AuthSession) => {
    setPatientLoading(true);
    setPortalError(null);
    try {
      const res = await apiRequest<{ patient: PatientRecord }>('/api/patient/me', {
        token: activeSession.token,
      });
      setPatientRecord(res.patient);
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : 'Unable to load patient vault.');
    } finally {
      setPatientLoading(false);
    }
  }, []);

  const loadDoctorWorkspace = useCallback(async (activeSession: AuthSession) => {
    setDoctorLoading(true);
    setPortalError(null);
    try {
      const res = await apiRequest<{
        doctor: DoctorPublicProfile | null;
        doctors: DoctorPublicProfile[];
        patients: PatientRecord[];
      }>('/api/doctor/workspace', {
        token: activeSession.token,
      });
      setDoctorProfile(res.doctor);
      setWorkspaceDoctors(res.doctors);
      setWorkspacePatients(res.patients);
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : 'Unable to load doctor workspace.');
    } finally {
      setDoctorLoading(false);
    }
  }, []);

  const handleLoginSuccess = useCallback(
    async (newSession: AuthSession) => {
      setSession(newSession);
      setPortalError(null);
      if (newSession.role === 'patient') {
        setActiveView('patient');
        await loadPatientPortal(newSession);
      } else if (newSession.role === 'doctor') {
        setActiveView('doctor');
        await loadDoctorWorkspace(newSession);
      } else if (newSession.role === 'admin') {
        setActiveView('admin');
      }
    },
    [loadDoctorWorkspace, loadPatientPortal]
  );

  const handleSignOut = () => {
    setSession(null);
    setPatientRecord(null);
    setWorkspacePatients([]);
    setDoctorProfile(null);
    setPortalError(null);
    setActiveView('home');
  };

  const scrollToPortals = (focusId?: string) => {
    setActiveView('home');
    window.setTimeout(() => {
      const section = document.getElementById('portals-section');
      if (section) {
        section.scrollIntoView({ behavior: 'smooth' });
      }
      if (focusId) {
        const input = document.getElementById(focusId);
        if (input instanceof HTMLElement) {
          input.focus({ preventScroll: true });
        }
      }
    }, 50);
  };

  const handleNavigate = (view: AppView) => {
    if (view === 'home') {
      setActiveView('home');
      return;
    }
    if (view === 'admin') {
      setActiveView('admin');
      return;
    }
    if (view === 'patient') {
      if (session?.role === 'patient') {
        setActiveView('patient');
      } else {
        scrollToPortals('patient-login-id');
      }
      return;
    }
    if (view === 'doctor') {
      if (session?.role === 'doctor') {
        setActiveView('doctor');
      } else {
        scrollToPortals('doctor-login-id');
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        activeView={activeView}
        session={session}
        onNavigate={handleNavigate}
        onAccessPortals={() => scrollToPortals('patient-login-id')}
        onSignOut={handleSignOut}
      />

      <div className="flex-1">
        {portalError && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
            <div
              role="alert"
              className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800"
            >
              {portalError}
            </div>
          </div>
        )}

        {activeView === 'home' && (
          <HomePortal
            doctors={publicDoctors}
            pendingDoctorRequest={pendingDoctorRequest}
            onSetPendingDoctorRequest={setPendingDoctorRequest}
            onLoginSuccess={handleLoginSuccess}
            onOpenAdminLaptop={() => setActiveView('admin')}
          />
        )}

        {activeView === 'patient' && session?.role === 'patient' && (
          patientLoading || !patientRecord ? (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
              <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <PatientPortalView patient={patientRecord} />
          )
        )}

        {activeView === 'doctor' && session?.role === 'doctor' && (
          doctorLoading && workspacePatients.length === 0 ? (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
              <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <DoctorWorkspaceView
              session={session}
              initialDoctor={doctorProfile}
              doctors={workspaceDoctors}
              initialPatients={workspacePatients}
              onRefreshWorkspace={() => loadDoctorWorkspace(session)}
            />
          )
        )}

        {activeView === 'admin' && (
          <AdminLaptopView
            session={session}
            onAdminLoginSuccess={handleLoginSuccess}
          />
        )}
      </div>

      <footer className="border-t border-slate-200 bg-white no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            Alderbrook Health · Outpatient Medical Records &amp; Billing Archive
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => handleNavigate('patient')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Patient Portal
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('doctor')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Doctor Portal
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('admin')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Admin Laptop
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
