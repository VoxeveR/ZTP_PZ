import { Link } from 'react-router-dom';
import { formatDate, formatMoney } from '../format';
import StatusBadge from './StatusBadge';

/** One row of an order list: used by the order history and the dashboard. */
function OrderListItem({ order }) {
  return (
    <article className="order-item">
      <div>
        <strong>{order.orderNumber}</strong>
        <p className="muted">{formatDate(order.createdAt)}</p>
        <p>
          Liczba produktów: {order.itemsCount} szt. · Suma: <strong>{formatMoney(order.totalAmount)}</strong>
        </p>
      </div>
      <div className="order-actions">
        <StatusBadge status={order.status} />
        <Link to={`/orders/${order.id}`}>Szczegóły</Link>
      </div>
    </article>
  );
}

export default OrderListItem;
