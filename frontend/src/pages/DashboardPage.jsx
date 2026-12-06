import { Link } from 'react-router-dom';
import { useCurrentUser } from '../hooks/useCurrentUser';

function DashboardPage() {
  const user = useCurrentUser();

  return (
    <section className="card wide-card">
      <h1>Dashboard</h1>
      <p>
        Zalogowano jako <strong>{user.firstName} {user.lastName}</strong> ({user.email}).
      </p>
      <div className="actions-bar">
        <Link className="button-link" to="/products">
          Przeglądaj produkty
        </Link>
        <Link className="button-link secondary" to="/cart">
          Przejdź do koszyka
        </Link>
      </div>
    </section>
  );
}

export default DashboardPage;
