import { Link } from 'react-router-dom';
import { apiGet } from '../api/client';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingState from '../components/LoadingState';
import OrderListItem from '../components/OrderListItem';
import useApiData from '../hooks/useApiData';

const loadOrders = () => apiGet('/orders');

function OrdersPage() {
  const { data: orders, loading, error, retry } = useApiData(loadOrders);

  return (
    <section className="card wide-card">
      <h1>Historia zamówień</h1>

      {loading && <LoadingState message="Ładowanie zamówień..." />}
      {!loading && error && <ErrorState message={error} onRetry={retry} />}

      {!loading && !error && orders.length === 0 && (
        <EmptyState
          title="Nie masz jeszcze żadnych zamówień."
          description="Dodaj produkty do koszyka i złóż zamówienie."
        >
          <Link className="button-link" to="/products">
            Przejdź do produktów
          </Link>
        </EmptyState>
      )}

      {!loading && !error && orders.length > 0 && (
        <div className="order-list">
          {orders.map((order) => (
            <OrderListItem key={order.id} order={order} />
          ))}
        </div>
      )}
    </section>
  );
}

export default OrdersPage;
