import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { showError } from '../notify';
import { apiGet, apiPost } from '../api/client';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingState from '../components/LoadingState';
import useApiData from '../hooks/useApiData';
import { formatMoney } from '../format';

const ALL = 'ALL';

// Products with their current stock, and the cart, to know how many pieces are already in it.
async function loadProductsAndCart() {
  const [products, cart] = await Promise.all([apiGet('/products'), apiGet('/cart')]);
  return { products, cart };
}

const NO_PRODUCTS = [];

function ProductsPage() {
  const { data, loading, error, reload, retry } = useApiData(loadProductsAndCart);
  const products = data?.products ?? NO_PRODUCTS;
  const cart = data?.cart ?? null;

  const [selectedCategory, setSelectedCategory] = useState(ALL);
  const [search, setSearch] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const [quantities, setQuantities] = useState({});
  const [addingId, setAddingId] = useState(null);

  // Category filter options come from the product list itself: no separate endpoint is needed.
  const categories = useMemo(() => {
    const byId = new Map(products.map((product) => [product.category.id, product.category]));
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  }, [products]);

  const inCartByProduct = useMemo(
    () => new Map((cart?.items ?? []).map((item) => [item.productId, item.quantity])),
    [cart],
  );

  const filteredProducts = useMemo(() => {
    const phrase = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory = selectedCategory === ALL || String(product.category.id) === selectedCategory;
      const matchesName = !phrase || product.name.toLowerCase().includes(phrase);
      const matchesStock = !onlyAvailable || product.quantity > 0;
      return matchesCategory && matchesName && matchesStock;
    });
  }, [products, selectedCategory, search, onlyAvailable]);

  async function handleAddToCart(product, quantity) {
    setAddingId(product.id);
    try {
      await apiPost('/cart/items', { productId: product.id, quantity });
      toast.success(`Dodano do koszyka: ${product.name} × ${quantity}`);
      setQuantities((current) => ({ ...current, [product.id]: 1 }));
      await reload();
    } catch (err) {
      // E.g. 422 when the stock changed and the cart would exceed it.
      showError(err);
      await reload();
    } finally {
      setAddingId(null);
    }
  }

  function resetFilters() {
    setSelectedCategory(ALL);
    setSearch('');
    setOnlyAvailable(false);
  }

  return (
    <section className="card wide-card">
      <div className="card-header">
        <h1>Produkty</h1>
        {cart && (
          <Link to="/cart" className="cart-pill">
            Koszyk: {cart.itemsCount} szt. · {formatMoney(cart.totalAmount)}
          </Link>
        )}
      </div>

      <div className="filters">
        <label>
          Kategoria
          <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}>
            <option value={ALL}>Wszystkie</option>
            {categories.map((category) => (
              <option key={category.id} value={String(category.id)}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nazwa
          <input type="search" placeholder="Szukaj..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} />
          Tylko dostępne
        </label>
      </div>

      {loading && <LoadingState message="Ładowanie produktów..." />}
      {!loading && error && <ErrorState message={error} onRetry={retry} />}

      {!loading && !error && filteredProducts.length === 0 && (
        <EmptyState
          title={products.length === 0 ? 'Brak produktów w sklepie.' : 'Żaden produkt nie pasuje do filtrów.'}
          description={products.length === 0 ? 'Produkty można dodać przez API (POST /products).' : undefined}
        >
          {products.length > 0 && (
            <button type="button" className="secondary" onClick={resetFilters}>
              Wyczyść filtry
            </button>
          )}
        </EmptyState>
      )}

      {!loading && !error && filteredProducts.length > 0 && (
        <div className="product-grid">
          {filteredProducts.map((product) => {
            const inCart = inCartByProduct.get(product.id) ?? 0;
            const remaining = Math.max(product.quantity - inCart, 0);
            const quantity = quantities[product.id] ?? 1;
            const quantityValid = Number.isInteger(quantity) && quantity >= 1 && quantity <= remaining;

            return (
              <article key={product.id} className="product-item">
                <div>
                  <strong>{product.name}</strong>
                  <p className="muted">{product.category.name}</p>
                  <p className="price">{formatMoney(product.price)}</p>
                  <p>
                    Na stanie: {product.quantity} szt.
                    {inCart > 0 && <> · w koszyku: {inCart} szt.</>}
                  </p>
                </div>

                {remaining === 0 ? (
                  <p className="badge-muted">{product.quantity === 0 ? 'Brak w magazynie' : 'Cały stan jest w koszyku'}</p>
                ) : (
                  <div className="add-to-cart">
                    <input
                      type="number"
                      min={1}
                      max={remaining}
                      value={Number.isNaN(quantity) ? '' : quantity}
                      aria-label={`Liczba sztuk: ${product.name}`}
                      onChange={(e) =>
                        setQuantities((current) => ({ ...current, [product.id]: e.target.valueAsNumber }))
                      }
                    />
                    <button
                      type="button"
                      disabled={!quantityValid || addingId === product.id}
                      onClick={() => handleAddToCart(product, quantity)}
                    >
                      {addingId === product.id ? 'Dodawanie...' : 'Dodaj do koszyka'}
                    </button>
                    {!quantityValid && <p className="hint">Możesz dodać od 1 do {remaining} szt.</p>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default ProductsPage;
