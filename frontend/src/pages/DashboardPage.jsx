import { Link } from 'react-router-dom';
import { apiGet } from '../api/client';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingState from '../components/LoadingState';
import OrderListItem from '../components/OrderListItem';
import useApiData from '../hooks/useApiData';
import { useCurrentUser } from '../hooks/useCurrentUser';

// One request to the BFF endpoint instead of downloading and counting the whole order history here.
const loadSummary = () => apiGet('/orders/dashboard/summary');

function DashboardPage() {
  const user = useCurrentUser();
  const { data: summary, loading, error, retry } = useApiData(loadSummary);

  return (
    <section className="card wide-card">
      <h1>Dashboard</h1>
      <p>
        Witaj, <strong>{user.firstName} {user.lastName}</strong> ({user.email}).
      </p>

      {loading && <LoadingState message="Ładowanie podsumowania..." />}
      {!loading && error && <ErrorState message={error} onRetry={retry} />}

      {!loading && !error && (
        <>
          <div className="summary-grid">
            <div className="summary-card">
              <span>Wszystkie zamówienia</span>
              <strong>{summary.totalOrders}</strong>
            </div>
            <div className="summary-card status-card-pending">
              <span>Oczekujące</span>
              <strong>{summary.pendingOrders}</strong>
            </div>
            <div className="summary-card status-card-completed">
              <span>Zakończone</span>
              <strong>{summary.completedOrders}</strong>
            </div>
            <div className="summary-card status-card-cancelled">
              <span>Anulowane</span>
              <strong>{summary.cancelledOrders}</strong>
            </div>
          </div>

          <h2>Ostatnie zamówienia</h2>
          {summary.recentOrders.length > 0 ? (
            <div className="order-list">
              {summary.recentOrders.map((order) => (
                <OrderListItem key={order.id} order={order} />
              ))}
              {summary.totalOrders > summary.recentOrders.length && (
                <Link to="/orders">Zobacz wszystkie zamówienia ({summary.totalOrders})</Link>
              )}
            </div>
          ) : (
            <EmptyState
              title="Brak ostatnich zamówień."
              description="Historia ostatnich zamówień pojawi się po złożeniu pierwszego zamówienia."
            >
              <Link className="button-link" to="/products">
                Przeglądaj produkty
              </Link>
            </EmptyState>
          )}
        </>
      )}
    </section>
  );
}

export default DashboardPage;
