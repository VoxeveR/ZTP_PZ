export class CartDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Quantity below 1, more pieces than in stock, or checkout of an empty cart. */
export class CartValidationError extends CartDomainError {}
/** The product given in the request body does not exist. */
export class CartProductNotFoundError extends CartDomainError {}
/** The cart item does not exist in the user's cart. */
export class CartItemNotFoundError extends CartDomainError {}
