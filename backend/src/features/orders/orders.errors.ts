export class OrderDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class OrderNotFoundError extends OrderDomainError {}
/** The state machine does not allow the status change (e.g. completing a COMPLETED order). */
export class OrderTransitionError extends OrderDomainError {}
/** The Idempotency-Key was already used for a different order or by another user. */
export class OrderIdempotencyConflictError extends OrderDomainError {}
