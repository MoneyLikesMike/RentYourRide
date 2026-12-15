import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom';
import type { AuthLocationState } from './auth/authModal';
import { AuthProvider } from './auth/AuthContext';
import AuthGate from './components/auth/AuthGate';
import AppErrorBoundary from './components/AppErrorBoundary';
import OfflineCover from './components/OfflineCover';
import { ChromeProvider, ToastProvider, useOwnsChrome } from './components/ui';
import AnalyticsRouteTracker from './components/AnalyticsRouteTracker';
import CrispChat from './components/CrispChat';
import MotionObserver from './components/MotionObserver';
import ScrollToTop from './components/ScrollToTop';
import SiteFooter from './components/SiteFooter';
import CheckoutPage from './pages/CheckoutPage';
import DiditCallbackPage from './pages/DiditCallbackPage';
import VerifyLicencePage from './pages/VerifyLicencePage';
import LicenceUnderReviewPage from './pages/LicenceUnderReviewPage';
import BookingOutcomePage from './pages/BookingOutcomePage';
import FindYourCarPage from './pages/FindYourCarPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import HomePage from './pages/HomePage';
import ListingDetailPage from './pages/ListingDetailPage';
import ListYourRidePage from './pages/ListYourRidePage';
import ListRideWizardPage from './pages/hosting/ListRideWizardPage';
import LoginPage from './pages/LoginPage';
import ReferralLandingPage from './pages/ReferralLandingPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import SignupPage from './pages/SignupPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import ConfirmEmailChangePage from './pages/ConfirmEmailChangePage';
import ConfirmEmailPage from './pages/ConfirmEmailPage';
import NotFoundPage from './pages/NotFoundPage';
import SessionExpiredPage from './pages/SessionExpiredPage';
import VerifyPhonePage from './pages/VerifyPhonePage';
import MessagesPage from './pages/MessagesPage';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import DownloadPage from './pages/DownloadPage';
import HowItWorksPage from './pages/HowItWorksPage';
import HostLandingPage from './pages/HostLandingPage';
import InsurancePage from './pages/InsurancePage';
import LearnPage from './pages/LearnPage';
import HelpHomePage from './pages/help/HelpHomePage';
import HelpTopicPage from './pages/help/HelpTopicPage';
import HelpArticlePage from './pages/help/HelpArticlePage';
import HelpAccidentPage from './pages/help/HelpAccidentPage';
import HelpMessagePage from './pages/help/HelpMessagePage';
import ArticlePage from './pages/ArticlePage';
import NewsPage from './pages/NewsPage';
import StudioPage from './pages/StudioPage';
import WhatsNewPage from './pages/WhatsNewPage';
import TermsConditionsPage from './pages/TermsConditionsPage';
import TripsListPage from './pages/trips/TripsListPage';
import TripPage from './pages/trips/TripPage';
import TripsPayoutsPage from './pages/TripsPayoutsPage';
import DevUiPage from './pages/DevUiPage';
import DevResultsPage from './pages/DevResultsPage';
import HostingRidesPage from './pages/hosting/HostingRidesPage';
import HostingCalendarPage from './pages/hosting/HostingCalendarPage';
import HostingPayoutsPage from './pages/hosting/HostingPayoutsPage';
import HostingPayoutSetupPage from './pages/hosting/HostingPayoutSetupPage';
import HostingPayoutSettingsPage from './pages/hosting/HostingPayoutSettingsPage';
import HostingPayoutTaxPage from './pages/hosting/HostingPayoutTaxPage';
import HostingPayoutBankPage from './pages/hosting/HostingPayoutBankPage';
import HostingPayoutDetailPage from './pages/hosting/HostingPayoutDetailPage';
import HostingMessagesPage from './pages/hosting/HostingMessagesPage';
import HostingManageRidePage from './pages/hosting/HostingManageRidePage';
import HostingPreviewPage from './pages/hosting/HostingPreviewPage';
import { MessagingUnreadProvider } from './auth/MessagingUnreadContext';
import { NotificationsUnreadProvider } from './auth/NotificationsUnreadContext';
import FavouritesPage from './pages/account/FavouritesPage';
import InvitePage from './pages/account/InvitePage';
import NotificationSettingsPage from './pages/account/NotificationSettingsPage';
import NotificationsInboxPage from './pages/account/NotificationsInboxPage';
import PaymentsPage from './pages/account/PaymentsPage';
import PersonalInfoPage from './pages/account/PersonalInfoPage';
import ProfileHubPage from './pages/account/ProfileHubPage';
import PublicProfilePage, { OwnPublicProfilePage } from './pages/account/PublicProfilePage';
import SecurityPage from './pages/account/SecurityPage';
import TravelCreditPage from './pages/account/TravelCreditPage';

function RedirectPayoutsKeepQuery() {
  const location = useLocation();
  return <Navigate to={{ pathname: '/hosting/payouts', search: location.search }} replace />;
}

function RedirectEditRide() {
  const { listingId } = useParams<{ listingId: string }>();
  return <Navigate to={`/hosting/rides/${listingId || ''}`} replace />;
}

function AppRoutes() {
  const location = useLocation();
  const state = location.state as AuthLocationState | null;
  /** Log in and sign up are dialogs only when opened from another page; direct visits are pages. */
  const background = state?.backgroundLocation;
  const isStudio = location.pathname.startsWith('/studio');
  /** Redesigned pages bring their own footer (src/components/ui/SiteFooter). */
  const ownsChrome = useOwnsChrome();

  return (
    <>
      <ScrollToTop />
      <AnalyticsRouteTracker />
      <MotionObserver />
      <AuthGate />
      <OfflineCover />
      <AppErrorBoundary resetKey={location.pathname}>
      <Routes location={background ?? location}>
        <Route path="/" element={<HomePage />} />
        <Route path="/home" element={<Navigate to="/" replace />} />
        <Route path="/messages" element={<MessagesPage />} />
        <Route path="/messages/search" element={<MessagesPage mode="search" />} />
        <Route path="/messages/:conversationId" element={<MessagesPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/download" element={<DownloadPage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/host" element={<HostLandingPage />} />
        <Route path="/learn" element={<LearnPage />} />
        <Route path="/help" element={<HelpHomePage />} />
        <Route path="/help/topic/:topic" element={<HelpTopicPage />} />
        <Route path="/help/article/:slug" element={<HelpArticlePage />} />
        <Route path="/help/accident" element={<HelpAccidentPage />} />
        <Route path="/help/message" element={<HelpMessagePage />} />
        <Route path="/news" element={<NewsPage />} />
        <Route path="/news/:slug" element={<ArticlePage />} />
        <Route path="/whats-new" element={<WhatsNewPage />} />
        <Route path="/studio" element={<StudioPage />} />
        <Route path="/insurance" element={<InsurancePage />} />
        <Route path="/faq" element={<Navigate to="/help" replace />} />
        <Route path="/terms-conditions" element={<TermsConditionsPage />} />
        <Route path="/find-your-car" element={<FindYourCarPage />} />
        <Route
          path="/find-your-car/:listingId"
          element={<ListingDetailPage />}
        />
        <Route
          path="/find-your-car/:listingId/checkout"
          element={<CheckoutPage />}
        />
        <Route
          path="/find-your-car/:listingId/result/:kind"
          element={<BookingOutcomePage />}
        />
        <Route path="/notifications" element={<NotificationsInboxPage />} />
        <Route path="/profile" element={<ProfileHubPage />} />
        <Route path="/profile/overview" element={<Navigate to="/profile" replace />} />
        <Route path="/profile/edit" element={<Navigate to="/profile/personal-info" replace />} />
        <Route path="/profile/personal-info" element={<PersonalInfoPage />} />
        <Route path="/profile/public" element={<OwnPublicProfilePage />} />
        <Route path="/u/:userId" element={<PublicProfilePage />} />
        <Route path="/profile/security" element={<SecurityPage />} />
        <Route path="/profile/contact-information" element={<Navigate to="/profile/security" replace />} />
        <Route path="/profile/notifications" element={<NotificationSettingsPage />} />
        <Route path="/profile/trips" element={<TripsListPage />} />
        <Route
          path="/profile/trips/requests"
          element={<Navigate to="/profile/trips?role=host&tab=upcoming" replace />}
        />
        <Route
          path="/profile/trips/active"
          element={<Navigate to="/profile/trips?role=guest&tab=upcoming" replace />}
        />
        <Route
          path="/profile/trips/history"
          element={<Navigate to="/profile/trips?role=guest&tab=past" replace />}
        />
        <Route
          path="/profile/trips/agreements"
          element={<Navigate to="/profile/trips?role=guest&tab=past" replace />}
        />
        <Route path="/profile/trips/payouts" element={<RedirectPayoutsKeepQuery />} />
        {/* Hidden design-review pages. Testing builds only (not --mode production): they are not in the production bundle. */}
        {import.meta.env.MODE !== 'production' ? (
          <Route path="/dev/ui" element={<DevUiPage />} />
        ) : null}
        {import.meta.env.MODE !== 'production' ? (
          <Route path="/dev/results/:kind" element={<DevResultsPage />} />
        ) : null}
        <Route path="/profile/trips/:bookingId/:action?" element={<TripPage />} />
        <Route path="/profile/account-settings" element={<Navigate to="/profile/security" replace />} />
        <Route path="/profile/payments" element={<PaymentsPage />} />
        <Route path="/profile/payment-information" element={<Navigate to="/profile/payments" replace />} />
        <Route path="/profile/credit" element={<TravelCreditPage />} />
        <Route path="/profile/invite" element={<InvitePage />} />
        <Route path="/profile/referrals-credits" element={<Navigate to="/profile/invite" replace />} />
        <Route path="/profile/referrals-&-credits" element={<Navigate to="/profile/invite" replace />} />
        <Route path="/profile/your-rides" element={<Navigate to="/hosting" replace />} />
        <Route path="/profile/favourites" element={<FavouritesPage />} />
        <Route
          path="/profile/favorites"
          element={<Navigate to="/profile/favourites" replace />}
        />
        <Route
          path="/profile/list-your-ride"
          element={<Navigate to="/list-your-ride" replace />}
        />
        <Route path="/profile/edit-ride/:listingId" element={<RedirectEditRide />} />
        {/* W5 · Hosting */}
        <Route path="/hosting" element={<HostingRidesPage />} />
        <Route path="/hosting/calendar" element={<HostingCalendarPage />} />
        <Route path="/hosting/payouts" element={<HostingPayoutsPage />} />
        <Route path="/hosting/payouts/setup" element={<HostingPayoutSetupPage />} />
        <Route path="/hosting/payouts/settings" element={<HostingPayoutSettingsPage />} />
        <Route path="/hosting/payouts/tax" element={<HostingPayoutTaxPage />} />
        <Route path="/hosting/payouts/bank" element={<HostingPayoutBankPage />} />
        <Route path="/hosting/payouts/:payoutId" element={<HostingPayoutDetailPage />} />
        <Route path="/hosting/messages" element={<HostingMessagesPage />} />
        <Route path="/hosting/rides/:listingId" element={<HostingManageRidePage />} />
        <Route path="/hosting/rides/:listingId/preview" element={<HostingPreviewPage />} />
        <Route path="/list-your-ride" element={<ListRideWizardPage />} />
        <Route path="/list-your-ride/:listingId/:step" element={<ListRideWizardPage />} />
        <Route path="/list-your-ride-legacy" element={<ListYourRidePage />} />
        {/* Keep old payouts page reachable for the stub's "current page" link during rebuild */}
        <Route path="/hosting/payouts-legacy" element={<TripsPayoutsPage />} />
        {/* Auth modals render in the overlay Routes below so the page behind stays visible. */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        {/* Referral / invite landings — keep the code (RYRA-437); apply credits = RYRA-100 */}
        <Route path="/invite" element={<ReferralLandingPage />} />
        <Route path="/i/:code" element={<ReferralLandingPage />} />
        <Route path="/r/:code" element={<ReferralLandingPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route
          path="/confirm-email-change"
          element={<ConfirmEmailChangePage />}
        />
        <Route path="/didit/callback" element={<DiditCallbackPage />} />
        <Route path="/verify-phone" element={<VerifyPhonePage />} />
        <Route path="/verify-licence" element={<VerifyLicencePage />} />
        <Route path="/licence-under-review" element={<LicenceUnderReviewPage />} />
        <Route path="/confirm-email" element={<ConfirmEmailPage />} />
        <Route path="/session-expired" element={<SessionExpiredPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </AppErrorBoundary>
      {isStudio || ownsChrome ? null : <SiteFooter />}
      {background ? (
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
        </Routes>
      ) : null}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MessagingUnreadProvider>
        <NotificationsUnreadProvider>
        <ToastProvider>
          <ChromeProvider>
            <CrispChat />
            <AppRoutes />
          </ChromeProvider>
        </ToastProvider>
        </NotificationsUnreadProvider>
      </MessagingUnreadProvider>
    </AuthProvider>
  );
}
