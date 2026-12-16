import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './index.css';
import App from './App.jsx';
import Login from './Pages/LoginPage.jsx';
import Register from './Pages/RegisterPage.jsx';
import Profile from './Pages/ProfilePage.jsx';
import ChatPage from './Pages/ChatPage.jsx';
import VerifyPendingPage from './Pages/VerifyPendingPage.jsx';
import VerifyEmailPage from './Pages/VerifyEmailPage.jsx';
import LandingPage from './Pages/LandingPage.jsx';
import LandlordRegisterPage from './Pages/LandlordRegisterPage.jsx';
import ForgotPasswordPage from './Pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from './Pages/ResetPasswordPage.jsx';
import HousingListPage from './Pages/housing/HousingListPage.jsx';
import HousingDetailPage from './Pages/housing/HousingDetailPage.jsx';
import HousingFormPage from './Pages/housing/HousingFormPage.jsx';
import MyHousingPage from './Pages/housing/MyHousingPage.jsx';
import MyStaysPage from './Pages/housing/MyStaysPage.jsx';
import AppFooter from './components/AppFooter.jsx';
import MarketFormPage from './Pages/marketplace/MarketFormPage.jsx';
import MyItemsPage from './Pages/marketplace/MyItemsPage.jsx';
import LikedItemsPage from './Pages/marketplace/LikedItemsPage.jsx';
import StudentProfilePage from './Pages/profile/StudentProfilePage.jsx';
import PublicProfilePage from './Pages/profile/PublicProfilePage.jsx';
import SettleInPage from './Pages/SettleInPage.jsx';
import GuidesPage from './Pages/settle/GuidesPage.jsx';
import GuidePage from './Pages/settle/GuidePage.jsx';
import CostPage from './Pages/settle/CostPage.jsx';
import ServicesPage from './Pages/services/ServicesPage.jsx';
import ServicePage from './Pages/services/ServicePage.jsx';
import ServiceFormPage from './Pages/services/ServiceFormPage.jsx';
import MyServicesPage from './Pages/services/MyServicesPage.jsx';
import ProviderProfilePage from './Pages/services/ProviderProfilePage.jsx';
import ProviderPage from './Pages/services/ProviderPage.jsx';
import ReviewPage from './Pages/admin/ReviewPage.jsx';
import ReportsPage from './Pages/admin/ReportsPage.jsx';
import PeoplePage from './Pages/admin/PeoplePage.jsx';
import PersonPage from './Pages/admin/PersonPage.jsx';
import ContentPage from './Pages/admin/ContentPage.jsx';
import HistoryPage from './Pages/admin/HistoryPage.jsx';
import LegalPage from './Pages/LegalPage.jsx';
import { RequireAuth, AdminOnly, PublicOnly, HomeSwitch, StudentOnly, SettleServicesRedirect } from './components/RouteGuards.jsx';
import { installFetchWrapper } from './lib/auth';
import { appLog } from './lib/logger';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import PageSlide from './components/PageSlide.jsx';
import RouteTitle from './components/RouteTitle.jsx';

installFetchWrapper();

// Errors that happen outside React (event handlers, timers, forgotten promises)
window.addEventListener('error', (event) => {
    appLog.error('Uncaught error:', event.error || event.message);
});
window.addEventListener('unhandledrejection', (event) => {
    appLog.error('Unhandled promise rejection:', event.reason);
});

// Errors inside React components: logged with the component that failed
const root = ReactDOM.createRoot(document.getElementById('root'), {
  onCaughtError: (error, info) => appLog.error('Page crashed (caught by ErrorBoundary):', error, info.componentStack),
  onUncaughtError: (error, info) => appLog.error('Uncaught React error:', error, info.componentStack),
  onRecoverableError: (error) => appLog.warn('React recovered from an error:', error),
});

// Where each page sits in the visitor's journey; PageSlide uses it to pick the slide direction
const STEP = { landing: 0, login: 1, register: 2, landlordRegister: 3, confirm: 4, app: 10 };
const slide = (step, page) => <PageSlide step={step}>{page}</PageSlide>;
// Logged-in pages also get the footer, once, here
const app = (page) => <PageSlide step={STEP.app}>{page}<AppFooter /></PageSlide>;
// Messages fills the window and doesn't scroll as a page, so it has no footer
const appNoFooter = (page) => <PageSlide step={STEP.app}>{page}</PageSlide>;
const admin = (page) => <RequireAuth><AdminOnly>{app(page)}</AdminOnly></RequireAuth>;

root.render(
  <BrowserRouter>
    <ErrorBoundary>
    <RouteTitle />
    <Routes>
      {/* Start page: the landing page for visitors; logged-in users go to their platform */}
      <Route path="/" element={<HomeSwitch landing={slide(STEP.landing, <LandingPage />)} />} />

      {/* Student platforms: landlords are sent to their housing listings instead */}
      {/* /marketplace/12 is the browse page with item 12 open on top. One catch-all route
          (not "/:id?", which React Router splits into two routes) so opening an
          item doesn't rebuild the page behind it. new, mine and :id/edit match first. */}
      {/* Browsing the marketplace and housing works without an account (trimmed lists, see lib/dto.js on the server) */}
      <Route path="/marketplace/*" element={<StudentOnly>{app(<App />)}</StudentOnly>} />
      <Route path="/marketplace/liked" element={<RequireAuth><StudentOnly>{app(<LikedItemsPage />)}</StudentOnly></RequireAuth>} />
      <Route path="/marketplace/new" element={<RequireAuth><StudentOnly>{app(<MarketFormPage key="new" />)}</StudentOnly></RequireAuth>} />
      <Route path="/marketplace/mine" element={<RequireAuth><StudentOnly>{app(<MyItemsPage />)}</StudentOnly></RequireAuth>} />
      <Route path="/marketplace/:id/edit" element={<RequireAuth><StudentOnly>{app(<MarketFormPage key="edit" />)}</StudentOnly></RequireAuth>} />
      {/* Settle In: the start page, guides and cost calculator are open to guests (the start page shows guests a sign-up version) */}
      <Route path="/settle-in" element={<StudentOnly>{app(<SettleInPage />)}</StudentOnly>} />
      <Route path="/settle-in/guides" element={<StudentOnly>{app(<GuidesPage />)}</StudentOnly>} />
      <Route path="/settle-in/guides/:slug" element={<StudentOnly>{app(<GuidePage />)}</StudentOnly>} />
      <Route path="/settle-in/cost" element={<StudentOnly>{app(<CostPage />)}</StudentOnly>} />
      <Route path="/settle-in/admin" element={<Navigate to="/admin/content" replace />} />
      {/* Services: open to every account (students, members, Sidro); browsing, a service and a provider's page work for guests too */}
      <Route path="/services" element={app(<ServicesPage />)} />
      <Route path="/services/new" element={<RequireAuth>{app(<ServiceFormPage key="new" />)}</RequireAuth>} />
      <Route path="/services/mine" element={<RequireAuth>{app(<MyServicesPage />)}</RequireAuth>} />
      <Route path="/services/profile" element={<RequireAuth>{app(<ProviderProfilePage />)}</RequireAuth>} />
      <Route path="/services/providers/:id" element={app(<ProviderPage />)} />
      <Route path="/services/:id/edit" element={<RequireAuth>{app(<ServiceFormPage key="edit" />)}</RequireAuth>} />
      <Route path="/services/:id" element={app(<ServicePage />)} />
      {/* Old Settle In addresses (links in old chats and bookmarks) */}
      <Route path="/settle-in/services" element={<SettleServicesRedirect />} />
      <Route path="/settle-in/services/*" element={<SettleServicesRedirect />} />

      {/* The rest of the app: only for logged-in users, everyone else goes to /login */}
      <Route path="/profilepage" element={<RequireAuth>{app(<Profile />)}</RequireAuth>} />
      <Route path="/chatpage" element={<RequireAuth>{appNoFooter(<ChatPage />)}</RequireAuth>} />

      {/* Housing */}
      <Route path="/housing" element={app(<HousingListPage mode="browse" key="browse" />)} />
      <Route path="/housing/saved" element={<RequireAuth><StudentOnly>{app(<HousingListPage mode="saved" key="saved" />)}</StudentOnly></RequireAuth>} />
      <Route path="/housing/mine" element={<RequireAuth>{app(<MyHousingPage />)}</RequireAuth>} />
      <Route path="/housing/stays" element={<RequireAuth><StudentOnly>{app(<MyStaysPage />)}</StudentOnly></RequireAuth>} />
      <Route path="/housing/new" element={<RequireAuth>{app(<HousingFormPage key="new" />)}</RequireAuth>} />
      <Route path="/housing/:id" element={app(<HousingDetailPage />)} />
      <Route path="/housing/:id/edit" element={<RequireAuth>{app(<HousingFormPage key="edit" />)}</RequireAuth>} />

      {/* Profiles */}
      <Route path="/profile/student" element={<RequireAuth><StudentOnly>{app(<StudentProfilePage />)}</StudentOnly></RequireAuth>} />
      <Route path="/users/:id" element={<RequireAuth>{app(<PublicProfilePage />)}</RequireAuth>} />

      {/* Admin */}
      <Route path="/admin" element={admin(<ReviewPage />)} />
      <Route path="/admin/reports" element={admin(<ReportsPage />)} />
      <Route path="/admin/people" element={admin(<PeoplePage />)} />
      <Route path="/admin/people/:id" element={admin(<PersonPage />)} />
      <Route path="/admin/content" element={admin(<ContentPage />)} />
      <Route path="/admin/history" element={admin(<HistoryPage />)} />

      {/* Privacy policy and terms: open to everyone */}
      <Route path="/privacy" element={app(<LegalPage kind="privacy" />)} />
      <Route path="/terms" element={app(<LegalPage kind="terms" />)} />

      {/* Login and register: logged-in users are sent to the app instead */}
      <Route path="/login" element={<PublicOnly>{slide(STEP.login, <Login />)}</PublicOnly>} />
      <Route path="/register" element={<PublicOnly>{slide(STEP.register, <Register />)}</PublicOnly>} />
      <Route path="/register/landlord" element={<PublicOnly>{slide(STEP.landlordRegister, <LandlordRegisterPage />)}</PublicOnly>} />

      {/* Email confirmation works either way */}
      <Route path="/verify-pending" element={slide(STEP.confirm, <VerifyPendingPage />)} />
      <Route path="/verify-email" element={slide(STEP.confirm, <VerifyEmailPage />)} />
      {/* Forgot password: ask for a link, then set a new password from the email */}
      <Route path="/forgot-password" element={<PublicOnly>{slide(STEP.login, <ForgotPasswordPage />)}</PublicOnly>} />
      <Route path="/reset-password" element={slide(STEP.confirm, <ResetPasswordPage />)} />

      {/* Any unknown address goes to the start */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </ErrorBoundary>
  </BrowserRouter>
);
