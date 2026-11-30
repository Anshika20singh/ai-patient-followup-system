import { auth } from './firebase';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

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
};
