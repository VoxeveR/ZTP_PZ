import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { showError } from '../notify';
import { apiDelete, apiGet, apiPatch, apiPost } from '../api/client';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingState from '../components/LoadingState';
import useApiData from '../hooks/useApiData';
import { formatMoney } from '../format';

const loadCart = () => apiGet('/cart');

function CartPage() {
  const { data: cart, loading, error, reload, retry } = useApiData(loadCart);
  const [busyItemId, setBusyItemId] = useState(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const navigate = useNavigate();

  // Every change goes to the backend first; the view is then reloaded from GET /cart.
  async function runItemOperation(itemId, operation, successMessage) {
    setBusyItemId(itemId);
    try {
      await operation();
      if (successMessage) toast.success(successMessage);
    } catch (err) {
      showError(err);
    } finally {
      await reload();
      setBusyItemId(null);
    }
  }

  function changeQuantity(item, quantity) {
    return runItemOperation(item.id, () => apiPatch(`/cart/items/${item.id}`, { quantity }));
  }

  function removeItem(item) {
    return runItemOperation(
      item.id,
      () => apiDelete(`/cart/items/${item.id}`),
      `Usunięto z koszyka: ${item.productName}`,
    );
  }

  // Checkout: the backend creates a PENDING order, decreases the stock and empties the cart in one transaction.
  async function handleCheckout() {
    setCheckoutLoading(true);
    try {
      const order = await apiPost('/cart/checkout');
      toast.success(`Złożono zamówienie ${order.orderNumber}.`);
      navigate('/orders');
    } catch (err) {
      showError(err);
      await reload();
      setCheckoutLoading(false);
    }
  }

  if (loading) return <LoadingState message="Ładowanie koszyka..." />;
  if (error) return <ErrorState message={error} onRetry={retry} />;

  return (
    <section className="card wide-card">
      <h1>Koszyk</h1>

      {cart.items.length === 0 ? (
        <EmptyState title="Koszyk jest pusty." description="Dodaj produkty z listy produktów.">
          <Link className="button-link" to="/products">
            Przejdź do produktów
          </Link>
        </EmptyState>
      ) : (
        <>
          <table className="cart-table">
            <thead>
              <tr>
                <th>Produkt</th>
                <th>Cena jedn.</th>
                <th>Ilość</th>
                <th>Wartość</th>
                <th aria-label="Akcje" />
              </tr>
            </thead>
            <tbody>
              {cart.items.map((item) => {
                const busy = busyItemId === item.id;
                const overStock = item.quantity > item.availableQuantity;
                return (
                  <tr key={item.id} className={overStock ? 'row-warning' : undefined}>
                    <td>
                      <strong>{item.productName}</strong>
                      <p className="hint">
                        Na stanie: {item.availableQuantity} szt.
                        {overStock && ' - stan magazynu się zmienił'}
                      </p>
                      {overStock && item.availableQuantity > 0 && (
                        <button
                          type="button"
                          className="link-button"
                          disabled={busy}
                          onClick={() => changeQuantity(item, item.availableQuantity)}
                        >
                          Ustaw {item.availableQuantity} szt.
                        </button>
                      )}
                    </td>
                    <td>{formatMoney(item.unitPrice)}</td>
                    <td>
                      <div className="quantity-control">
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Zmniejsz ilość: ${item.productName}`}
                          disabled={busy || item.quantity <= 1}
                          onClick={() => changeQuantity(item, item.quantity - 1)}
                        >
                          −
                        </button>
                        <span className="quantity">{item.quantity}</span>
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Zwiększ ilość: ${item.productName}`}
                          disabled={busy || item.quantity >= item.availableQuantity}
                          onClick={() => changeQuantity(item, item.quantity + 1)}
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td>{formatMoney(item.lineTotal)}</td>
                    <td>
                      <button type="button" className="danger" disabled={busy} onClick={() => removeItem(item)}>
                        Usuń
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="cart-summary">
            <p>
              Liczba sztuk: <strong>{cart.itemsCount}</strong>
            </p>
            <p className="total">
              Suma: <strong>{formatMoney(cart.totalAmount)}</strong>
            </p>
          </div>

          <div className="actions-bar actions-end">
            <button type="button" disabled={checkoutLoading || busyItemId !== null} onClick={handleCheckout}>
              {checkoutLoading ? 'Składanie zamówienia...' : 'Złóż zamówienie'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export default CartPage;
