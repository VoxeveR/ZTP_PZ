import { useCallback, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { showError } from '../notify';
import { apiGet, apiPost } from '../api/client';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import useApiData from '../hooks/useApiData';
import { formatDate, formatMoney } from '../format';

function OrderDetailsPage() {
  // Dynamic segment of /orders/:orderId. The URL is not authorization: the backend returns only the
  // logged-in user's orders (404 for anyone else's).
  const { orderId } = useParams();
  const loadOrder = useCallback(() => apiGet(`/orders/${encodeURIComponent(orderId)}`), [orderId]);
  const { data: order, loading, error, errorStatus, reload, retry } = useApiData(loadOrder);

  const [completeLoading, setCompleteLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const actionRunning = completeLoading || cancelLoading;
  // One key per completion attempt: if the response is lost (no connection), the retry sends the same key
  // and the backend replays the result instead of completing twice.
  const completeKey = useRef(null);

  async function handleCompleteOrder() {
    setCompleteLoading(true);
    completeKey.current ??= crypto.randomUUID();
    try {
      await apiPost(`/orders/${order.id}/complete`, undefined, { 'Idempotency-Key': completeKey.current });
      completeKey.current = null;
      toast.success('Zamówienie zostało zakończone.');
    } catch (err) {
      if (err.status !== 0) completeKey.current = null;
      showError(err);
    } finally {
      await reload();
      setCompleteLoading(false);
    }
  }

  // Cancel: the backend changes PENDING → CANCELLED and returns the pieces to stock.
  async function handleCancelOrder() {
    if (!window.confirm(`Czy na pewno chcesz anulować zamówienie ${order.orderNumber}?`)) return;

    setCancelLoading(true);
    try {
      await apiPost(`/orders/${order.id}/cancel`);
      toast.success('Zamówienie zostało anulowane. Produkty wróciły do magazynu.');
    } catch (err) {
      showError(err);
    } finally {
      await reload();
      setCancelLoading(false);
    }
  }

  if (loading) return <LoadingState message="Ładowanie zamówienia..." />;
  if (error) {
    return (
      <section className="card wide-card">
        {/* 400 (bad ID) and 404 (no such order of this user) will not change on retry. */}
        <ErrorState message={error} onRetry={errorStatus === 400 || errorStatus === 404 ? undefined : retry} />
        <p>
          <Link to="/orders">← Wróć do historii zamówień</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="card wide-card">
      <p>
        <Link to="/orders">← Historia zamówień</Link>
      </p>
      <div className="card-header">
        <h1>Zamówienie {order.orderNumber}</h1>
        <StatusBadge status={order.status} />
      </div>
      <p className="muted">
        Złożone: {formatDate(order.createdAt)} · ostatnia zmiana: {formatDate(order.updatedAt)}
      </p>

      {order.items.length === 0 ? (
        <EmptyState title="Brak produktów w zamówieniu." />
      ) : (
        <table className="cart-table">
          <thead>
            <tr>
              <th>Produkt</th>
              <th>Cena jedn.</th>
              <th>Ilość</th>
              <th>Wartość</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id}>
                <td>{item.productName}</td>
                <td>{formatMoney(item.unitPrice)}</td>
                <td>{item.quantity} szt.</td>
                <td>{formatMoney(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="cart-summary">
        <p>
          Liczba sztuk: <strong>{order.itemsCount}</strong>
        </p>
        <p className="total">
          Suma: <strong>{formatMoney(order.totalAmount)}</strong>
        </p>
      </div>

      {order.status === 'PENDING' ? (
        <div className="actions-bar">
          <button type="button" disabled={actionRunning} onClick={handleCompleteOrder}>
            {completeLoading ? 'Kończenie zamówienia...' : 'Zakończ zamówienie'}
          </button>
          <button type="button" className="danger" disabled={actionRunning} onClick={handleCancelOrder}>
            {cancelLoading ? 'Anulowanie...' : 'Anuluj zamówienie'}
          </button>
        </div>
      ) : (
        <div className="info-box">
          <p>
            To zamówienie ma status <strong>{order.status}</strong>, więc nie można go już zakończyć ani anulować.
          </p>
        </div>
      )}
    </section>
  );
}

export default OrderDetailsPage;
