import { OrderStatus } from './order-status';
import { OrderTransitionError } from './orders.errors';

// PENDING is the only non-final state; COMPLETED and CANCELLED allow no further transitions.
export const ALLOWED_ORDER_TRANSITIONS: Readonly<Record<OrderStatus, ReadonlySet<OrderStatus>>> = {
  [OrderStatus.PENDING]: new Set([OrderStatus.COMPLETED, OrderStatus.CANCELLED]),
  [OrderStatus.COMPLETED]: new Set(),
  [OrderStatus.CANCELLED]: new Set(),
};

export function canTransition(current: OrderStatus, next: OrderStatus): boolean {
  return ALLOWED_ORDER_TRANSITIONS[current]?.has(next) ?? false;
}

/** Throws OrderTransitionError (422) for a transition the state machine does not allow. */
export function assertTransition(current: OrderStatus, next: OrderStatus): void {
  if (!(current in ALLOWED_ORDER_TRANSITIONS)) {
    throw new OrderTransitionError(`Unknown order status: ${current}`);
  }
  if (!canTransition(current, next)) {
    throw new OrderTransitionError(`Order status cannot change from ${current} to ${next}`);
  }
}
