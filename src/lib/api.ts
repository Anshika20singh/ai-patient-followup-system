import { auth } from './firebase';
import type {
  Appointment,
  Followup,
  MedicineSchedule,
  Patient,
} from '../types/healthcare';

const configuredApiUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '');
const API_BASE_URL = configuredApiUrl || (import.meta.env.DEV ? 'http://localhost:8000' : '');

export interface PatientMessage {
  id: string;
  patientId: string;
  message: string;
  authorName: string;
  authorRole: string;
  messageType: 'staff_message';
  createdAt: string;
}

export interface PatientPortalData {
  patient: Patient;
  medicines: MedicineSchedule[];
  appointments: Appointment[];
  followups: Omit<Followup, 'staffNotes' | 'completedBy'>[];
  messages: PatientMessage[];
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return token
    ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    : { 'Content-Type': 'application/json' };
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = await getAuthHeaders();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) },
  });
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      detail = typeof body.detail === 'string' ? body.detail : body.message || detail;
    } catch {
      // Keep the status-based fallback.
    }
    throw new Error(detail);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export interface AiAssistanceResponse {
  answer: string;
}

export const api = {
  health: () => apiRequest<{ status: string; service: string; environment: string }>('/api/health'),
  askPatientAssistant: (patientId: string, question: string) =>
    apiRequest<AiAssistanceResponse>('/api/ai/assist', {
      method: 'POST',
      body: JSON.stringify({ patientId, question }),
    }),
  listPatients: () => apiRequest<unknown[]>('/api/patients'),
  listMedicines: () => apiRequest<unknown[]>('/api/medicines'),
  listAppointments: () => apiRequest<unknown[]>('/api/appointments'),
  listFollowups: () => apiRequest<unknown[]>('/api/followups'),
  linkPatientAccount: (name: string, phone: string) =>
    apiRequest<{ patientId: string; name: string; email: string; phone: string }>(
      '/api/patient-auth/link',
      { method: 'POST', body: JSON.stringify({ name, phone }) }
    ),
  getPatientPortal: () => apiRequest<PatientPortalData>('/api/patient/me'),
  updatePatientProfile: (updates: { name?: string; phone?: string; address?: string }) =>
    apiRequest<Patient>('/api/patient/me', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),
  updatePatientDose: (
    medicineId: string,
    dose: { logId: string; date: string; time: string; status: 'Taken' | 'Missed' }
  ) =>
    apiRequest<MedicineSchedule>(`/api/patient/medicines/${encodeURIComponent(medicineId)}/dose`, {
      method: 'PATCH',
      body: JSON.stringify(dose),
    }),
  completePatientAppointment: (appointmentId: string, onDate: string) =>
    apiRequest<Appointment>(
      `/api/patient/appointments/${encodeURIComponent(appointmentId)}/complete?today=${encodeURIComponent(onDate)}`,
      { method: 'PATCH' }
    ),
};
