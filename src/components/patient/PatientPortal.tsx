import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bell,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  HeartPulse,
  Home,
  KeyRound,
  LogOut,
  Menu,
  MessageSquareText,
  Pill,
  RefreshCw,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  reload,
  updatePassword,
} from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { api, PatientPortalData } from '../../lib/api';
import { useHealthcare } from '../../store/HealthcareContext';
import { Appointment, DoseStatus, MedicineDoseLog, MedicineSchedule } from '../../types/healthcare';
import { formatTime12h, getTodayISO } from '../../utils/dateUtils';

type PatientRoute = 'dashboard' | 'medicines' | 'appointments' | 'history' | 'notifications' | 'profile';
type DoseRow = {
  medicine: MedicineSchedule;
  logId: string;
  date: string;
  time: string;
  status: DoseStatus;
  displayStatus: DoseStatus;
};

const ROUTE_LABELS: Record<PatientRoute, string> = {
  dashboard: 'Overview',
  medicines: 'My Medicines',
  appointments: 'Appointments',
  history: 'Health History',
  notifications: 'Notifications',
  profile: 'My Profile',
};

const today = () => getTodayISO();
const displayDate = (date: string) => {
  if (!date) return '—';
  const parsed = new Date(`${date.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

function getDoseRows(medicines: MedicineSchedule[], now: Date): DoseRow[] {
  const date = today();
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return medicines
    .filter((medicine) => medicine.startDate <= date && medicine.endDate >= date)
    .flatMap((medicine) =>
      medicine.reminderTimings.map((time) => {
        const existing = (medicine.logs ?? []).find((log) => log.date === date && log.time === time);
        const status = existing?.status ?? 'Pending';
        const displayStatus: DoseStatus =
          status === 'Pending' && time < currentTime ? 'Missed' : status;
        return {
          medicine,
          logId: existing?.id ?? `TODAY-${medicine.id}-${time.replace(':', '')}`,
          date,
          time,
          status,
          displayStatus,
        };
      })
    )
    .sort((a, b) => a.time.localeCompare(b.time));
}

function getUpcomingAppointments(appointments: Appointment[]) {
  const date = today();
  return appointments
    .filter((appointment) => appointment.status === 'Upcoming' && appointment.appointmentDate >= date)
    .sort((a, b) =>
      `${a.appointmentDate}T${a.appointmentTime}`.localeCompare(`${b.appointmentDate}T${b.appointmentTime}`)
    );
}

function StatusPill({ status }: { status: string }) {
  const palette =
    status === 'Taken' || status === 'Completed'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'Missed'
        ? 'bg-rose-50 text-rose-700 border-rose-200'
        : status === 'Pending'
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-slate-50 text-slate-600 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${palette}`}>
      {status}
    </span>
  );
}

export const PatientPortal: React.FC = () => {
  const { logout } = useHealthcare();
  const [data, setData] = useState<PatientPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notLinked, setNotLinked] = useState(false);
  const [emailUnverified, setEmailUnverified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [activeRoute, setActiveRoute] = useState<PatientRoute>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [linkName, setLinkName] = useState(() => sessionStorage.getItem('medicare_pending_patient_name') ?? '');
  const [linkPhone, setLinkPhone] = useState(() => sessionStorage.getItem('medicare_pending_patient_phone') ?? '');
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileAddress, setProfileAddress] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [clock, setClock] = useState(() => new Date());

  const loadPatientData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setNotLinked(false);
    setEmailUnverified(false);
    try {
      const portalData = await api.getPatientPortal();
      setData(portalData);
      setProfileName(portalData.patient.name);
      setProfilePhone(portalData.patient.phone);
      setProfileAddress(portalData.patient.address);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load patient information.';
      if (message.includes('No patient record is linked')) {
        setNotLinked(true);
      } else if (message.toLowerCase().includes('verified email')) {
        setEmailUnverified(true);
      } else {
        setLoadError(message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPatientData();
  }, [loadPatientData]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const doseRows = useMemo(
    () => getDoseRows(data?.medicines ?? [], clock),
    [data?.medicines, clock]
  );
  const upcomingAppointments = useMemo(
    () => getUpcomingAppointments(data?.appointments ?? []),
    [data?.appointments]
  );

  const runAction = async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    setActionError('');
    setSuccessMessage('');
    try {
      await action();
      if (success) setSuccessMessage(success);
      await loadPatientData();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The requested change could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const handleLinkRecord = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setActionError('');
    const user = auth.currentUser;
    try {
      if (!user) throw new Error('Sign in before linking your patient record.');
      await reload(user);
      if (!user.emailVerified) {
        setEmailUnverified(true);
        throw new Error('Verify your email address, then return here to link your clinic record.');
      }
      await user.getIdToken(true);
      await api.linkPatientAccount(linkName.trim(), linkPhone.trim());
      sessionStorage.removeItem('medicare_pending_patient_name');
      sessionStorage.removeItem('medicare_pending_patient_phone');
      await loadPatientData();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to link this patient record.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmail = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setBusy(true);
    setActionError('');
    try {
      await reload(user);
      if (!user.emailVerified) {
        setEmailUnverified(true);
        setActionError('Your email is not verified yet. Open the verification link and try again.');
        return;
      }
      await user.getIdToken(true);
      await loadPatientData();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to verify your email status.');
    } finally {
      setBusy(false);
    }
  };

  const handleProfileSave = async (event: React.FormEvent) => {
    event.preventDefault();
    await runAction(
      () => api.updatePatientProfile({
        name: profileName.trim(),
        phone: profilePhone.trim(),
        address: profileAddress.trim(),
      }),
      'Profile details updated.'
    );
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    setActionError('');
    setSuccessMessage('');
    const user = auth.currentUser;
    if (!user?.email) {
      setActionError('A signed-in patient account is required to change the password.');
      return;
    }
    if (newPassword.length < 8) {
      setActionError('Your new password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setActionError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMessage('Password updated securely.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update your password.');
    } finally {
      setBusy(false);
    }
  };

  const notifications = useMemo(() => {
    const items: { id: string; tone: 'urgent' | 'info' | 'message'; title: string; detail: string }[] = [];
    for (const dose of doseRows) {
      if (dose.displayStatus === 'Missed') {
        items.push({
          id: `missed-${dose.logId}`,
          tone: 'urgent',
          title: `Missed ${dose.medicine.medicineName} reminder`,
          detail: `${dose.medicine.dosageInstructions} · scheduled for ${formatTime12h(dose.time)}`,
        });
      } else if (dose.status === 'Pending') {
        const [hours, minutes] = dose.time.split(':').map(Number);
        const scheduled = new Date(clock);
        scheduled.setHours(hours, minutes, 0, 0);
        const minutesUntil = (scheduled.getTime() - clock.getTime()) / 60_000;
        if (minutesUntil >= 0 && minutesUntil <= 60) {
          items.push({
            id: `due-${dose.logId}`,
            tone: 'info',
            title: `Upcoming ${dose.medicine.medicineName} dose`,
            detail: `Scheduled for ${formatTime12h(dose.time)} · ${dose.medicine.dosageInstructions}`,
          });
        }
      }
    }
    for (const appointment of upcomingAppointments) {
      const daysUntil = Math.ceil(
        (new Date(`${appointment.appointmentDate}T00:00:00`).getTime() -
          new Date(`${today()}T00:00:00`).getTime()) / 86_400_000
      );
      if (daysUntil <= 7) {
        items.push({
          id: `appointment-${appointment.id}`,
          tone: 'info',
          title: 'Upcoming follow-up appointment',
          detail: `${appointment.title} · ${displayDate(appointment.appointmentDate)} at ${formatTime12h(appointment.appointmentTime)}`,
        });
      }
    }
    for (const message of data?.messages ?? []) {
      items.push({
        id: `message-${message.id}`,
        tone: 'message',
        title: `Message from ${message.authorName || 'your care team'}`,
        detail: message.message,
      });
    }
    return items;
  }, [data?.messages, doseRows, upcomingAppointments, clock]);

  const activityTimeline = useMemo(() => {
    if (!data) return [];
    return [
      ...data.medicines.map((medicine) => ({
        id: `medicine-${medicine.id}`,
        date: medicine.startDate || medicine.createdAt,
        title: `Prescription: ${medicine.medicineName}`,
        detail: `${medicine.dosageInstructions} · ${medicine.frequency}`,
        icon: Pill,
      })),
      ...data.appointments.map((appointment) => ({
        id: `appointment-${appointment.id}`,
        date: appointment.appointmentDate,
        title: appointment.title,
        detail: `${appointment.doctorName} · ${appointment.hospitalName || appointment.department} · ${appointment.status}`,
        icon: CalendarClock,
      })),
      ...data.followups.map((followup) => ({
        id: `followup-${followup.id}`,
        date: followup.completedAt || followup.dueDate,
        title: followup.title,
        detail: `${followup.status} · ${followup.assignedStaff}`,
        icon: Activity,
      })),
      ...data.messages.map((message) => ({
        id: `message-${message.id}`,
        date: message.createdAt,
        title: `Care team message from ${message.authorName}`,
        detail: message.message,
        icon: MessageSquareText,
      })),
    ].sort((a, b) => b.date.localeCompare(a.date));
  }, [data]);

  const activePrescriptions = (data?.medicines ?? []).filter(
    (medicine) => medicine.startDate <= today() && medicine.endDate >= today()
  ).length;
  const takenCount = doseRows.filter((dose) => dose.status === 'Taken').length;
  const pendingCount = doseRows.filter((dose) => dose.displayStatus === 'Pending').length;
  const missedCount = doseRows.filter((dose) => dose.displayStatus === 'Missed').length;

  const navigation: { id: PatientRoute; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', icon: Home },
    { id: 'medicines', icon: Pill },
    { id: 'appointments', icon: CalendarDays },
    { id: 'history', icon: Activity },
    { id: 'notifications', icon: Bell },
    { id: 'profile', icon: UserRound },
  ];

  const navigate = (route: PatientRoute) => {
    setActiveRoute(route);
    setMobileMenuOpen(false);
    setActionError('');
    setSuccessMessage('');
  };

  const renderDoses = (rows: DoseRow[]) => (
    rows.length ? (
      <div className="divide-y divide-slate-100">
        {rows.map((dose) => (
          <div key={dose.logId} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{dose.medicine.medicineName}</p>
              <p className="mt-1 text-xs text-slate-500">
                {dose.medicine.dosageInstructions} · {formatTime12h(dose.time)}
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <StatusPill status={dose.displayStatus} />
              {dose.status === 'Pending' && dose.time <= `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}` && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction(
                      () => api.updatePatientDose(dose.medicine.id, {
                        logId: dose.logId,
                        date: dose.date,
                        time: dose.time,
                        status: 'Taken',
                      })
                    )}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" /> Taken
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction(
                      () => api.updatePatientDose(dose.medicine.id, {
                        logId: dose.logId,
                        date: dose.date,
                        time: dose.time,
                        status: 'Missed',
                      })
                    )}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Missed
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    ) : (
      <EmptyState icon={Pill} text="No medicine reminders are scheduled for today." />
    )
  );

  const renderAppointments = (appointments: Appointment[], showHistory = false) => (
    appointments.length ? (
      <div className="grid gap-3 md:grid-cols-2">
        {appointments.map((appointment) => (
          <article key={appointment.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">{appointment.title}</h3>
                <p className="mt-1 text-xs text-slate-600">{appointment.doctorName}</p>
              </div>
              <StatusPill status={appointment.status} />
            </div>
            <div className="mt-4 space-y-2 text-xs text-slate-600">
              <p className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5 text-teal-700" />{displayDate(appointment.appointmentDate)} at {formatTime12h(appointment.appointmentTime)}</p>
              <p className="flex items-center gap-2"><HeartPulse className="h-3.5 w-3.5 text-teal-700" />{appointment.hospitalName || appointment.department}{appointment.hospitalName ? ` · ${appointment.department}` : ''} · {appointment.type}</p>
              {appointment.notes && <p className="pt-1 text-slate-500">{appointment.notes}</p>}
            </div>
            {!showHistory && appointment.status === 'Upcoming' && appointment.appointmentDate <= today() && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction(
                  () => api.completePatientAppointment(appointment.id, today()),
                  'Appointment marked completed.'
                )}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Mark completed
              </button>
            )}
          </article>
        ))}
      </div>
    ) : (
      <EmptyState icon={CalendarDays} text={showHistory ? 'No appointment history is available yet.' : 'No upcoming appointments are scheduled.'} />
    )
  );

  const renderNotifications = () => (
    notifications.length ? (
      <div className="space-y-3">
        {notifications.map((item) => (
          <article
            key={item.id}
            className={`flex gap-3 rounded-xl border p-4 ${
              item.tone === 'urgent'
                ? 'border-rose-200 bg-rose-50'
                : item.tone === 'message'
                  ? 'border-teal-200 bg-teal-50'
                  : 'border-slate-200 bg-white'
            }`}
          >
            {item.tone === 'urgent'
              ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              : item.tone === 'message'
                ? <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                : <Bell className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />}
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.detail}</p>
            </div>
          </article>
        ))}
      </div>
    ) : <EmptyState icon={Bell} text="You are all caught up. New medicine and appointment reminders will appear here." />
  );

  const renderDashboard = () => (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-r from-[#0F2544] to-[#176d78] p-6 text-white sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-200">Your care, in one place</p>
        <div className="mt-2 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-bold sm:text-3xl">Welcome, {data?.patient.name}</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-200">
              Keep track of your treatment plan, daily medicines and upcoming care-team visits.
            </p>
          </div>
          <p className="text-xs text-teal-100">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={Pill} title="Active prescriptions" value={activePrescriptions} detail="Current treatment plan" />
        <MetricCard icon={Clock3} title="Today's schedule" value={doseRows.length} detail={`${pendingCount} pending · ${missedCount} missed`} />
        <MetricCard icon={CalendarClock} title="Upcoming visits" value={upcomingAppointments.length} detail="Scheduled follow-ups" />
        <MetricCard icon={CheckCircle2} title="Doses taken today" value={takenCount} detail="Recorded reminders" />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <SectionHeading icon={Pill} title="Today's medicine schedule" action="View medicines" onAction={() => navigate('medicines')} />
          {renderDoses(doseRows.slice(0, 6))}
        </section>
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <SectionHeading icon={Bell} title="Important notifications" action="View all" onAction={() => navigate('notifications')} />
          <div className="p-4">{renderNotifications()}</div>
        </section>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <SectionHeading icon={CalendarDays} title="Next follow-up appointments" action="View appointments" onAction={() => navigate('appointments')} />
        <div className="p-5">
          {renderAppointments(upcomingAppointments.slice(0, 2))}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <SectionHeading icon={Activity} title="Recent health activity" action="Full history" onAction={() => navigate('history')} />
        <div className="p-5">
          <Timeline items={activityTimeline.slice(0, 4)} />
        </div>
      </section>
    </div>
  );

  const renderMedicines = () => (
    <div className="space-y-5">
      <PageIntro title="My medicines" subtitle="Prescriptions and schedules entered by your care team. Only authorized staff can change the prescribed treatment." />
      {data?.medicines.length ? data.medicines.map((medicine) => {
        const medicineDoses = doseRows.filter((dose) => dose.medicine.id === medicine.id);
        const active = medicine.startDate <= today() && medicine.endDate >= today();
        return (
          <article key={medicine.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900">{medicine.medicineName}</h3>
                  <StatusPill status={active ? 'Active' : 'Completed'} />
                </div>
                <p className="mt-1 text-sm text-slate-600">{medicine.dosageInstructions} · {medicine.frequency}</p>
              </div>
              <div className="text-xs text-slate-500 sm:text-right">
                <p>{displayDate(medicine.startDate)} – {displayDate(medicine.endDate)}</p>
                <p className="mt-1">Times: {medicine.reminderTimings.map(formatTime12h).join(', ') || 'Not specified'}</p>
              </div>
            </div>
            {medicine.notes && <p className="px-5 pt-4 text-xs leading-relaxed text-slate-600">{medicine.notes}</p>}
            {medicineDoses.length > 0 && (
              <div className="px-2 pb-2 pt-1">{renderDoses(medicineDoses)}</div>
            )}
            <div className="border-t border-slate-100 px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Dose history</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(medicine.logs ?? []).slice(-8).reverse().map((log: MedicineDoseLog) => (
                  <span key={log.id} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                    {displayDate(log.date)} · {formatTime12h(log.time)} <StatusPill status={log.status} />
                  </span>
                ))}
                {!medicine.logs?.length && <span className="text-xs text-slate-400">No recorded doses yet.</span>}
              </div>
            </div>
          </article>
        );
      }) : <EmptyState icon={Pill} text="Your care team has not added any prescriptions yet." />}
    </div>
  );

  const renderHistory = () => (
    <div className="space-y-5">
      <PageIntro title="Health history" subtitle="A chronological summary of prescriptions, appointments, follow-ups and care-team messages." />
      {data?.patient.medicalCondition && (
        <section className="rounded-xl border border-teal-200 bg-teal-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Care information</p>
          <h3 className="mt-2 font-display text-base font-bold text-slate-900">{data.patient.medicalCondition}</h3>
          {data.patient.careSummary && <p className="mt-2 text-sm leading-relaxed text-slate-700">{data.patient.careSummary}</p>}
          <p className="mt-3 text-xs text-slate-600">Attending clinician: {data.patient.attendingPhysician || 'Not listed'}</p>
        </section>
      )}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <Timeline items={activityTimeline} />
      </section>
    </div>
  );

  const renderProfile = () => (
    <div className="space-y-6">
      <PageIntro title="My profile" subtitle="Keep your contact details current. Changes to treatment and medical information must be made by authorized staff." />
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <form onSubmit={handleProfileSave} className="grid gap-4 md:grid-cols-2">
          <Field label="Full name" value={profileName} onChange={setProfileName} required />
          <Field label="Phone number" value={profilePhone} onChange={setProfilePhone} required />
          <Field label="Email address" value={data?.patient.email ?? ''} readOnly />
          <Field label="Address" value={profileAddress} onChange={setProfileAddress} />
          <div className="md:col-span-2 rounded-lg bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-800">Medical information</p>
            <p className="mt-1 text-sm text-slate-700">{data?.patient.medicalCondition || 'No medical condition recorded.'}</p>
            <p className="mt-2 text-xs text-slate-500">Attending clinician: {data?.patient.attendingPhysician || 'Not listed'}</p>
            {data?.patient.careSummary && <p className="mt-2 text-xs leading-relaxed text-slate-600">{data.patient.careSummary}</p>}
          </div>
          <div className="md:col-span-2">
            <button type="submit" disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
              {busy ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </form>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><KeyRound className="h-5 w-5" /></div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Change password</h3>
            <p className="mt-0.5 text-xs text-slate-500">Confirm your current password before choosing a new one.</p>
          </div>
        </div>
        <form onSubmit={handlePasswordChange} className="grid gap-4 md:grid-cols-3">
          <Field label="Current password" type="password" value={currentPassword} onChange={setCurrentPassword} required />
          <Field label="New password" type="password" value={newPassword} onChange={setNewPassword} required />
          <Field label="Confirm new password" type="password" value={confirmPassword} onChange={setConfirmPassword} required />
          <div className="md:col-span-3">
            <button type="submit" disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              {busy ? 'Updating...' : 'Update password'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );

  const renderActiveView = () => {
    switch (activeRoute) {
      case 'dashboard': return renderDashboard();
      case 'medicines': return renderMedicines();
      case 'appointments':
        return <div className="space-y-5"><PageIntro title="Appointments" subtitle="Review upcoming clinic visits and your previous appointment history." /><h3 className="font-display text-sm font-bold text-slate-800">Upcoming</h3>{renderAppointments(upcomingAppointments)}<h3 className="pt-3 font-display text-sm font-bold text-slate-800">Previous visits</h3>{renderAppointments((data?.appointments ?? []).filter((item) => item.status !== 'Upcoming').sort((a, b) => b.appointmentDate.localeCompare(a.appointmentDate)), true)}</div>;
      case 'history': return renderHistory();
      case 'notifications': return <div className="space-y-5"><PageIntro title="Notifications" subtitle="Medicine reminders, appointment alerts and important updates from your care team." />{renderNotifications()}</div>;
      case 'profile': return renderProfile();
    }
  };

  const renderSidebar = () => (
    <div className="flex h-full flex-col bg-[#0F2544] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-teal-400/30 bg-teal-500/20 text-teal-300"><HeartPulse className="h-4 w-4" /></div>
          <span className="font-display text-base font-bold text-white">MediCare AI</span>
        </div>
        <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation" className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"><X className="h-5 w-5" /></button>
      </div>
      <p className="px-5 pb-2 pt-5 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Patient portal</p>
      <nav className="flex-1 space-y-1 px-3" aria-label="Patient navigation">
        {navigation.map(({ id, icon: Icon }) => (
          <button key={id} type="button" onClick={() => navigate(id)} className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${activeRoute === id ? 'bg-teal-600 text-white' : 'text-slate-300 hover:bg-white/8 hover:text-white'}`}>
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{ROUTE_LABELS[id]}</span>
            {id === 'notifications' && notifications.length > 0 && <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] text-rose-200">{notifications.length}</span>}
          </button>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg bg-white/5 px-2.5 py-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-semibold text-white">
            {(data?.patient.name ?? 'P').split(' ').slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{data?.patient.name || auth.currentUser?.displayName || 'Patient'}</p>
            <p className="truncate text-[11px] text-slate-300">Patient account</p>
          </div>
          <button type="button" onClick={() => void logout()} title="Sign out" aria-label="Sign out" className="shrink-0 rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  );

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6"><div className="w-full max-w-lg animate-pulse space-y-4 rounded-xl border border-slate-200 bg-white p-7"><div className="h-5 w-44 rounded bg-slate-200" /><div className="h-3 w-full rounded bg-slate-100" /><div className="h-3 w-4/5 rounded bg-slate-100" /></div></div>;
  }

  if (emailUnverified) {
    return (
      <AuthStateCard
        icon={ShieldCheck}
        title="Verify your email"
        detail="We sent a verification link to your patient account. Verify your email, then refresh verification status to access your health information."
        error={actionError}
        actionLabel={busy ? 'Checking...' : 'I verified my email'}
        onAction={() => void handleVerifyEmail()}
        secondaryLabel="Sign out"
        onSecondary={() => void logout()}
      />
    );
  }

  if (notLinked || loadError) {
    const canLink = notLinked;
    return (
      <AuthStateCard
        icon={canLink ? UserRound : AlertCircle}
        title={canLink ? 'Link your clinic record' : 'Patient portal is unavailable'}
        detail={canLink
          ? `Signed in as ${auth.currentUser?.email ?? 'your patient account'}. Enter the name and phone number recorded by clinic staff.`
          : loadError}
        error={actionError}
        onAction={canLink ? undefined : () => void loadPatientData()}
        actionLabel={canLink ? undefined : 'Try again'}
        secondaryLabel="Sign out"
        onSecondary={() => void logout()}
      >
        {canLink && (
          <form onSubmit={handleLinkRecord} className="mt-5 space-y-3 text-left">
            <Field label="Full name" value={linkName} onChange={setLinkName} required />
            <Field label="Phone number on your clinic record" value={linkPhone} onChange={setLinkPhone} required />
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
              {busy ? 'Linking record...' : 'Verify and link record'}
            </button>
          </form>
        )}
      </AuthStateCard>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{renderSidebar()}</aside>
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button type="button" aria-label="Close menu backdrop" className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 h-full w-64 max-w-[82vw] shadow-2xl">{renderSidebar()}</aside>
        </div>
      )}
      <div className="min-w-0 flex-1 lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Open navigation menu" className="-ml-2 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"><Menu className="h-5 w-5" /></button>
            <div className="min-w-0">
              <p className="hidden text-[10px] font-medium uppercase tracking-wide text-slate-400 sm:block">MediCare AI · Patient portal</p>
              <h1 className="truncate font-display text-sm font-semibold text-slate-900 sm:text-base">{ROUTE_LABELS[activeRoute]}</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => void loadPatientData()} disabled={loading} title="Refresh your health information" aria-label="Refresh" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
            <button type="button" onClick={() => navigate('notifications')} className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50" aria-label="Notifications">
              <Bell className="h-4 w-4" />
              {notifications.length > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">{notifications.length}</span>}
            </button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] p-4 sm:p-6 lg:p-8">
          {actionError && (
            <div role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              <span>{actionError}</span>
              <button type="button" onClick={() => setActionError('')} aria-label="Dismiss error"><X className="h-4 w-4" /></button>
            </div>
          )}
          {successMessage && <div role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">{successMessage}</div>}
          {renderActiveView()}
        </main>
      </div>
    </div>
  );
};

function EmptyState({ icon: Icon, text }: { icon: React.ComponentType<{ className?: string }>; text: string }) {
  return <div className="flex flex-col items-center justify-center px-6 py-10 text-center"><div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Icon className="h-5 w-5" /></div><p className="mt-3 max-w-sm text-xs leading-relaxed text-slate-500">{text}</p></div>;
}

function MetricCard({ icon: Icon, title, value, detail }: { icon: React.ComponentType<{ className?: string }>; title: string; value: number; detail: string }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-slate-500">{title}</p><p className="mt-2 font-display text-2xl font-bold text-slate-900">{value}</p></div><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700"><Icon className="h-4 w-4" /></div></div><p className="mt-2 text-[11px] text-slate-500">{detail}</p></article>;
}

function SectionHeading({ icon: Icon, title, action, onAction }: { icon: React.ComponentType<{ className?: string }>; title: string; action?: string; onAction?: () => void }) {
  return <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div className="flex items-center gap-2"><Icon className="h-4 w-4 text-teal-700" /><h2 className="font-display text-sm font-semibold text-slate-900">{title}</h2></div>{action && onAction && <button type="button" onClick={onAction} className="text-xs font-semibold text-teal-800 hover:text-teal-950">{action}</button>}</div>;
}

function PageIntro({ title, subtitle }: { title: string; subtitle: string }) {
  return <div><h2 className="font-display text-xl font-bold text-slate-900">{title}</h2><p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-500">{subtitle}</p></div>;
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  readOnly = false,
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  type?: string;
  required?: boolean;
  readOnly?: boolean;
}) {
  return <label className="block text-xs font-semibold text-slate-700">{label}<input type={type} value={value} onChange={onChange ? (event) => onChange(event.target.value) : undefined} required={required} readOnly={readOnly} maxLength={type === 'password' ? undefined : 240} minLength={type === 'password' ? 8 : undefined} className={`mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 ${readOnly ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-slate-300 bg-white focus:border-teal-600 focus:ring-teal-600/20'}`} /></label>;
}

function Timeline({
  items,
}: {
  items: { id: string; date: string; title: string; detail: string; icon: React.ComponentType<{ className?: string }> }[];
}) {
  return items.length ? (
    <div className="space-y-0">
      {items.map(({ id, date, title, detail, icon: Icon }, index) => (
        <div key={id} className="relative flex gap-3 pb-5 last:pb-0">
          {index < items.length - 1 && <span className="absolute bottom-0 left-[15px] top-8 w-px bg-slate-200" />}
          <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-teal-100 bg-teal-50 text-teal-700"><Icon className="h-3.5 w-3.5" /></div>
          <div className="min-w-0 flex-1 pt-0.5 sm:flex sm:items-start sm:justify-between sm:gap-4">
            <div><p className="text-sm font-semibold text-slate-800">{title}</p><p className="mt-1 text-xs leading-relaxed text-slate-500">{detail}</p></div>
            <time className="mt-1 block shrink-0 text-[11px] text-slate-400 sm:mt-0">{displayDate(date)}</time>
          </div>
        </div>
      ))}
    </div>
  ) : <EmptyState icon={Activity} text="Your health activity will appear here as your care plan is updated." />;
}

function AuthStateCard({
  icon: Icon,
  title,
  detail,
  error,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  detail: string;
  error: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel: string;
  onSecondary: () => void;
  children?: React.ReactNode;
}) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-50 p-5"><section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><Icon className="h-6 w-6" /></div><h1 className="mt-4 text-center font-display text-xl font-bold text-slate-900">{title}</h1><p className="mt-2 text-center text-sm leading-relaxed text-slate-600">{detail}</p>{error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}{children}{actionLabel && onAction && <button type="button" onClick={onAction} className="mt-5 w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">{actionLabel}</button>}<button type="button" onClick={onSecondary} className="mt-3 w-full rounded-lg px-4 py-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-50">{secondaryLabel}</button></section></div>;
}
