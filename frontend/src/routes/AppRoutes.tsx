import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthLayout } from '../layouts/AuthLayout';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { DoctorDashboard } from '../pages/doctor/DoctorDashboardPage';
import { DoctorProfilePage } from '../pages/doctor/DoctorProfilePage';
import { DoctorQueuePage } from '../pages/doctor/DoctorQueuePage';
import { PatientDashboardPage } from '../pages/patient/PatientDashboardPage';
import { PatientProfilePage } from '../pages/patient/PatientProfilePage';
import { PatientQueuePage } from '../pages/patient/PatientQueuePage';
import { LandingPage } from '../pages/public/LandingPage';
import { StaffAnalyticsPage } from '../pages/staff/StaffAnalyticsPage';
import { StaffDashboardPage } from '../pages/staff/StaffDashboardPage';
import { StaffDoctorsPage } from '../pages/staff/StaffDoctorsPage';
import { StaffPatientsPage } from '../pages/staff/StaffPatientsPage';
import { StaffQueuePage } from '../pages/staff/StaffQueuePage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { ProtectedRoute } from './ProtectedRoute';

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
      </Route>

      {/* Authentication Routes */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      {/* Patient Portal Routes */}
      <Route element={<ProtectedRoute allowedRoles={['PATIENT']} />}>
        <Route element={<DashboardLayout role="PATIENT" />}>
          <Route path="/patient/dashboard" element={<PatientDashboardPage />} />
          <Route path="/patient/queue" element={<PatientQueuePage />} />
          <Route path="/patient/profile" element={<PatientProfilePage />} />
        </Route>
      </Route>

      {/* Doctor Portal Routes */}
      <Route element={<ProtectedRoute allowedRoles={['DOCTOR']} />}>
        <Route element={<DashboardLayout role="DOCTOR" />}>
          <Route path="/doctor/dashboard" element={<DoctorDashboard />} />
          <Route path="/doctor/queue" element={<DoctorQueuePage />} />
          <Route path="/doctor/profile" element={<DoctorProfilePage />} />
        </Route>
      </Route>

      {/* Staff Operations Routes */}
      <Route element={<ProtectedRoute allowedRoles={['STAFF']} />}>
        <Route element={<DashboardLayout role="STAFF" />}>
          <Route path="/staff/dashboard" element={<StaffDashboardPage />} />
          <Route path="/staff/patients" element={<StaffPatientsPage />} />
          <Route path="/staff/queue" element={<StaffQueuePage />} />
          <Route
            path="/staff/live-queue"
            element={<Navigate to="/staff/queue" replace />}
          />
          <Route path="/staff/doctors" element={<StaffDoctorsPage />} />
          <Route path="/staff/analytics" element={<StaffAnalyticsPage />} />
        </Route>
      </Route>

      {/* Administrator Routes */}
      <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
        <Route element={<DashboardLayout role="ADMIN" />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
        </Route>
      </Route>

      {/* Fallback Redirect */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
