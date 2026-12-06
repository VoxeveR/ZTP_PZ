import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ToastContainer, toast } from 'react-toastify';
import { setUnauthorizedHandler } from './api/client';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import ProductsPage from './pages/ProductsPage';
import CartPage from './pages/CartPage';
import OrdersPage from './pages/OrdersPage';
import OrderDetailsPage from './pages/OrderDetailsPage';

/** A 401 from a protected endpoint means the session expired: go back to the login form. */
function SessionExpiryRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    setUnauthorizedHandler(() => {
      toast.warn('Sesja wygasła. Zaloguj się ponownie.', { toastId: 'session-expired' });
      navigate('/login', { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate]);
  return null;
}

function protectedView(page) {
  return <ProtectedRoute>{page}</ProtectedRoute>;
}

function App() {
  return (
    <BrowserRouter>
      <SessionExpiryRedirect />
      <ToastContainer position="top-right" autoClose={3000} />
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/dashboard" element={protectedView(<DashboardPage />)} />
        <Route path="/products" element={protectedView(<ProductsPage />)} />
        <Route path="/cart" element={protectedView(<CartPage />)} />
        <Route path="/orders" element={protectedView(<OrdersPage />)} />
        <Route path="/orders/:orderId" element={protectedView(<OrderDetailsPage />)} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
