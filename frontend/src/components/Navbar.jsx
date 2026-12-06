import { NavLink, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { showError } from '../notify';
import { apiPost } from '../api/client';
import { useCurrentUser } from '../hooks/useCurrentUser';

function Navbar() {
  const navigate = useNavigate();
  const user = useCurrentUser();

  async function handleLogout() {
    try {
      await apiPost('/auth/logout');
      toast.info('Wylogowano.');
    } catch (err) {
      showError(err);
    } finally {
      navigate('/login', { replace: true });
    }
  }

  return (
    <nav className="navbar">
      <span className="brand">ZTP Sklep</span>
      <div className="navbar-links">
        <NavLink to="/dashboard">Dashboard</NavLink>
        <NavLink to="/products">Produkty</NavLink>
        <NavLink to="/cart">Koszyk</NavLink>
        <NavLink to="/orders">Zamówienia</NavLink>
      </div>
      <div className="navbar-user">
        <span title={user.email}>
          {user.firstName} {user.lastName}
        </span>
        <button type="button" className="secondary" onClick={handleLogout}>
          Wyloguj
        </button>
      </div>
    </nav>
  );
}

export default Navbar;
