import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import LandingPage from './pages/LandingPage';
import CollectionsPage from './pages/CollectionsPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AdminDashboard from './pages/AdminDashboard';
import AccountPage from './pages/AccountPage';
import AboutUs from './pages/AboutUs';
import BookingPage from './pages/BookingPage';
import ServicesPage from './pages/ServicesPage';
import ContactPage from './pages/ContactPage';
import ScrollToTop from './components/ScrollToTop';
import BookingDetailPage from './pages/BookingDetailPage';
import PaymentVerificationPage from './pages/PaymentVerificationPage';

import { ThemeProvider } from './components/theme-provider';

function App() {
  return (
    <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
      <AuthProvider>
        <BrowserRouter>
          <ScrollToTop />
          <Navbar />
          <main>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/collections" element={<CollectionsPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/booking/:id" element={<BookingDetailPage />} />
              <Route path="/admin/payments" element={<PaymentVerificationPage />} />
              <Route path="/verify-payment" element={<PaymentVerificationPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/about" element={<AboutUs />} />
              <Route path="/booking" element={<BookingPage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/contact" element={<ContactPage />} />
            </Routes>
          </main>
          <Footer />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
