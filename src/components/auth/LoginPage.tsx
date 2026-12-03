import React, { useState } from 'react';
import {
  CalendarClock,
  ClipboardCheck,
  HeartPulse,
  Pill,
  ShieldCheck,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { useHealthcare } from '../../store/HealthcareContext';

export const LoginPage: React.FC = () => {
  const { signInWithGoogle, connectionStatus } = useHealthcare();
  const [portal, setPortal] = useState<'staff' | 'patient'>('staff');
  const [patientMode, setPatientMode] = useState<'login' | 'register'>('login');
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [patientPassword, setPatientPassword] = useState('');

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setNotice(null);
    setSigningIn(true);
    try {
      const result = await signInWithGoogle();
      if (!result.ok) setAuthError(result.error ?? 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handlePatientSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError(null);
    setNotice(null);
    setSigningIn(true);
    try {
      if (patientMode === 'register') {
        sessionStorage.setItem('medicare_pending_patient_name', patientName.trim());
        sessionStorage.setItem('medicare_pending_patient_phone', patientPhone.trim());
        const credential = await createUserWithEmailAndPassword(
          auth,
          patientEmail.trim(),
          patientPassword
        );
        await sendEmailVerification(credential.user);
        setNotice('Account created. Verify your email, then sign in to link your clinic record.');
        return;
      }
      await signInWithEmailAndPassword(auth, patientEmail.trim(), patientPassword);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Patient sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handlePasswordReset = async () => {
    setAuthError(null);
    setNotice(null);
    if (!patientEmail.trim()) {
      setAuthError('Enter your email address first to request a password reset.');
      return;
    }
    setSigningIn(true);
    try {
      await sendPasswordResetEmail(auth, patientEmail.trim());
      setNotice('Password reset instructions have been sent if this account exists.');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to send a password reset email.');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <div className="lg:w-[46%] bg-[#0F2544] text-white p-8 sm:p-12 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300">
              <HeartPulse className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight text-white">MediCare AI</span>
          </div>

          <div className="mt-12 max-w-md">
            <p className="text-xs font-medium text-teal-300 tracking-wide">
              Post-Discharge Care Coordination Platform
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
              Continuity of care after every hospital discharge.
            </h1>
            <p className="mt-4 text-slate-300 text-sm sm:text-base leading-relaxed">
              Coordinate prescriptions, medicine reminders and follow-up appointments from one secure care platform.
            </p>
          </div>

          <div className="mt-10 space-y-5 max-w-md border-t border-white/10 pt-8">
            <div className="flex items-start gap-3.5">
              <Pill className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-white">Medicine Adherence Tracking</h2>
                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  Daily dose schedules, reminder timings, and taken or missed dose tracking.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <CalendarClock className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-white">Follow-up & Visit Coordination</h2>
                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  See upcoming appointments, treatment history and messages from your care team.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <ClipboardCheck className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-white">Secure Patient Access</h2>
                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  Patient health records are available only after account verification and clinic-record matching.
                </p>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-10 pt-6 border-t border-white/10 text-xs text-slate-400">
          Patient access is linked to a clinic-created record. Staff use a separate Google-authenticated workspace.
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 sm:p-8">
          <div className="border-b border-slate-100 pb-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-slate-900">
                {portal === 'staff' ? 'Staff Portal Sign In' : 'Patient Portal'}
              </h2>
              <div className="inline-flex p-1 rounded-lg bg-slate-100">
                {(['staff', 'patient'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setPortal(type);
                      setAuthError(null);
                      setNotice(null);
                    }}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold capitalize ${
                      portal === type ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {portal === 'staff'
                ? 'Sign in with your verified Google account to access the clinical workspace.'
                : 'Use your verified patient account to access prescriptions and follow-ups.'}
            </p>
          </div>

          {authError && (
            <div role="alert" className="mt-5 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {authError}
            </div>
          )}
          {notice && (
            <div role="status" className="mt-5 px-3.5 py-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs font-medium text-teal-800">
              {notice}
            </div>
          )}

          {portal === 'staff' ? (
            <div className="mt-6 space-y-4">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={signingIn}
                className="w-full py-3 px-4 bg-[#0F2544] hover:bg-[#16335c] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-3"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 4.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>Authenticated Clinical Workspace</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Staff access is protected by Firebase Authentication and tenant-scoped Firestore
                  rules. Demo records are only seeded for staff accounts.
                </p>
                {connectionStatus && (
                  <p className="text-[11px] font-mono text-slate-500 pt-1">
                    Database: {connectionStatus.projectId} ·{' '}
                    {connectionStatus.status === 'connected' ? 'Reachable' : connectionStatus.status}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handlePatientSubmit} className="mt-6 space-y-4">
              {patientMode === 'register' && (
                <>
                  <label className="block text-xs font-semibold text-slate-700">
                    Full name
                    <input
                      value={patientName}
                      onChange={(event) => setPatientName(event.target.value)}
                      autoComplete="name"
                      required
                      maxLength={120}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-normal focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    Phone number used at the clinic
                    <input
                      value={patientPhone}
                      onChange={(event) => setPatientPhone(event.target.value)}
                      autoComplete="tel"
                      type="tel"
                      required
                      maxLength={40}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-normal focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </label>
                </>
              )}
              <label className="block text-xs font-semibold text-slate-700">
                Email
                <input
                  value={patientEmail}
                  onChange={(event) => setPatientEmail(event.target.value)}
                  autoComplete="email"
                  type="email"
                  required
                  maxLength={160}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-normal focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Password
                <input
                  value={patientPassword}
                  onChange={(event) => setPatientPassword(event.target.value)}
                  autoComplete={patientMode === 'register' ? 'new-password' : 'current-password'}
                  type="password"
                  required
                  minLength={8}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-normal focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </label>
              <button
                type="submit"
                disabled={signingIn}
                className="w-full py-3 px-4 bg-[#0F2544] hover:bg-[#16335c] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {signingIn
                  ? 'Please wait...'
                  : patientMode === 'register'
                    ? 'Create patient account'
                    : 'Sign in to patient portal'}
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setPatientMode(patientMode === 'login' ? 'register' : 'login');
                    setAuthError(null);
                    setNotice(null);
                  }}
                  className="font-semibold text-teal-800 hover:text-teal-950"
                >
                  {patientMode === 'login' ? 'Create a patient account' : 'Already registered? Sign in'}
                </button>
                {patientMode === 'login' && (
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    disabled={signingIn}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Registration must use the email and phone number recorded by clinic staff. Email
                verification is required before accessing health information.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
