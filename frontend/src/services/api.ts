import axios, { type AxiosError } from 'axios';

export const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000/api';

export const TOKEN_STORAGE_KEY = 'cliniqueue_auth_token';
export const AUTH_UNAUTHORIZED_EVENT = 'cliniqueue:unauthorized';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
    }
    return Promise.reject(error);
  }
);

export function extractApiErrorMessage(
  error: unknown,
  fallback = 'An unexpected error occurred. Please try again.'
): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | {
          message?: string;
          error?: string;
          errors?: Array<{ msg?: string; message?: string }>;
        }
      | undefined;

    if (data?.message) return data.message;
    if (data?.error) return data.error;
    if (Array.isArray(data?.errors) && data.errors.length > 0) {
      const firstMsg = data.errors[0]?.msg || data.errors[0]?.message;
      if (firstMsg) return firstMsg;
    }

    if (!error.response) {
      return `Unable to reach the server at ${API_BASE_URL}. Please ensure the backend service is running.`;
    }

    if (error.response.status === 401) {
      return 'Invalid credentials or expired session. Please sign in again.';
    }
    if (error.response.status === 403) {
      return 'You do not have permission to perform this action.';
    }
    if (error.response.status === 409) {
      return 'An account with this email already exists.';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export default apiClient;
