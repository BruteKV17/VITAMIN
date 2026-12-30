import * as React from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from 'react-router-dom';
import { AuthContextProvider } from '@/contexts/AuthContext';
import { ProtectedRoute } from '@/app/ProtectedRoute';
import { AppLayout } from '@/app/AppLayout';
import { BrandMark } from '@/components/layout/Sidebar';

const LandingPage = React.lazy(() =>
  import('@/pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const LoginPage = React.lazy(() =>
  import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const SignupPage = React.lazy(() =>
  import('@/pages/SignupPage').then((m) => ({ default: m.SignupPage })),
);
const OnboardingPage = React.lazy(() =>
  import('@/pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage })),
);
const DashboardPage = React.lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const CoursesPage = React.lazy(() =>
  import('@/pages/CoursesPage').then((m) => ({ default: m.CoursesPage })),
);
const CourseCreatePage = React.lazy(() =>
  import('@/pages/CourseCreatePage').then((m) => ({ default: m.CourseCreatePage })),
);
const CourseDetailsPage = React.lazy(() =>
  import('@/pages/CourseDetailsPage').then((m) => ({ default: m.CourseDetailsPage })),
);
const ExplorePage = React.lazy(() =>
  import('@/pages/ExplorePage').then((m) => ({ default: m.ExplorePage })),
);
const AnalyticsPage = React.lazy(() =>
  import('@/pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);
const SettingsPage = React.lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

const RouteFallback: React.FC = () => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-background gap-3">
    <BrandMark />
    <p className="text-[14px] text-ink-black-3">Loading…</p>
  </div>
);

export default function App() {
  return (
    <AuthContextProvider>
      <BrowserRouter>
        <React.Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="courses" element={<CoursesPage />} />
              <Route path="courses/create" element={<CourseCreatePage />} />
              <Route path="courses/:id" element={<CourseDetailsPage />} />
              <Route path="explore" element={<ExplorePage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Routes>
        </React.Suspense>
      </BrowserRouter>
    </AuthContextProvider>
  );
}
