import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ROLE_HOME_ROUTES } from '../../components/navigation/navConfig';
import type { UserRole } from '../../utils/theme';

const ROLE_ROUTE_PREFIX: Record<UserRole, string> = {
  PATIENT: '/patient/',
  DOCTOR: '/doctor/',
  STAFF: '/staff/',
  ADMIN: '/admin/',
};

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function LoginPage() {
  useDocumentTitle('Sign In');
  const { login, isAuthenticated, isInitializing, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const requestedFrom = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (!isInitializing && isAuthenticated && user) {
      const targetHome = ROLE_HOME_ROUTES[user.role];
      const canUseRequestedRoute =
        requestedFrom && requestedFrom.startsWith(ROLE_ROUTE_PREFIX[user.role]);
      navigate(canUseRequestedRoute ? requestedFrom : targetHome, {
        replace: true,
      });
    }
  }, [isInitializing, isAuthenticated, user, navigate, requestedFrom]);

  const validate = (): boolean => {
    const errors: { email?: string; password?: string } = {};
    if (!email.trim()) {
      errors.email = 'Please enter your email address.';
    } else if (!isValidEmail(email)) {
      errors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Please enter your password.';
    } else if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setApiError(null);

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const authenticatedUser = await login({
        email: email.trim(),
        password,
      });

      const targetHome = ROLE_HOME_ROUTES[authenticatedUser.role];
      const canUseRequestedRoute =
        requestedFrom &&
        requestedFrom.startsWith(ROLE_ROUTE_PREFIX[authenticatedUser.role]);

      navigate(canUseRequestedRoute ? requestedFrom : targetHome, {
        replace: true,
      });
    } catch (error) {
      setApiError(
        error instanceof Error
          ? error.message
          : 'Unable to sign in. Please check your email and password.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="glass-panel rounded-3xl p-7 sm:p-9">
      <div>
        <p className="text-xs font-medium text-[#0D9488]">CliniQueue Care Portal</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#0F355D]">
          Welcome back
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Sign in to access your patient visit tracker, physician workspace, or
          care coordination desk.
        </p>
      </div>

      {apiError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{apiError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-slate-700"
          >
            Email address
          </label>
          <div className="relative mt-1.5">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
              placeholder="name@hospital.org"
              autoComplete="email"
              aria-invalid={Boolean(fieldErrors.email)}
              className={`w-full rounded-xl border bg-white/90 py-3 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.email
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                  : 'border-slate-200 focus:border-[#0F355D] focus:ring-[#0F355D]/15'
              }`}
            />
          </div>
          {fieldErrors.email && (
            <p className="mt-1.5 text-xs text-rose-600">{fieldErrors.email}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-sm font-medium text-slate-700"
          >
            Password
          </label>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              placeholder="Enter your password"
              autoComplete="current-password"
              aria-invalid={Boolean(fieldErrors.password)}
              className={`w-full rounded-xl border bg-white/90 py-3 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.password
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                  : 'border-slate-200 focus:border-[#0F355D] focus:ring-[#0F355D]/15'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition-colors hover:text-slate-600"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          {fieldErrors.password && (
            <p className="mt-1.5 text-xs text-rose-600">{fieldErrors.password}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F355D] px-4 py-3 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B2746] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F355D] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{isSubmitting ? 'Signing In...' : 'Sign In'}</span>
        </button>
      </form>

      <div className="mt-6 border-t border-sky-100/80 pt-5 text-center">
        <p className="text-sm text-slate-600">
          Visiting for the first time?{' '}
          <Link
            to="/register"
            className="font-medium text-[#0F355D] hover:underline"
          >
            Create a patient account
          </Link>
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Physician and hospital staff accounts are issued by hospital administration.
        </p>
      </div>
    </div>
  );
}
