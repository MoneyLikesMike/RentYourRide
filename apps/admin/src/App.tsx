import { type ReactElement } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import AppLayout from './layout/AppLayout';
import ContentPage from './pages/ContentPage';
import LicencesPage from './pages/LicencesPage';
import ListingDetailPage from './pages/ListingDetailPage';
import ListingsPage from './pages/ListingsPage';
import LoginPage from './pages/LoginPage';
import MembersPage from './pages/MembersPage';
import MemberDetailPage from './pages/MemberDetailPage';
import OverviewPage from './pages/OverviewPage';
import PayoutsPage from './pages/PayoutsPage';
import SupportPage from './pages/SupportPage';
import TripsPage from './pages/TripsPage';
import TripDetailPage from './pages/TripDetailPage';

function RequireAuth({ children }: { children: ReactElement }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<OverviewPage />} />
        <Route path="/trips" element={<TripsPage />} />
        <Route path="/trips/:id" element={<TripDetailPage />} />
        <Route path="/members" element={<MembersPage />} />
        <Route path="/members/:id" element={<MemberDetailPage />} />
        <Route path="/listings" element={<ListingsPage />} />
        <Route path="/listings/:id" element={<ListingDetailPage />} />
        <Route path="/payouts" element={<PayoutsPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/licences" element={<LicencesPage />} />
        <Route path="/content" element={<ContentPage />} />
        <Route
          path="/members/profile/info/:id"
          element={<MemberProfileRedirect />}
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function MemberProfileRedirect() {
  const location = useLocation();
  const id = location.pathname.split('/').pop();
  return <Navigate to={`/members/${id}`} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}