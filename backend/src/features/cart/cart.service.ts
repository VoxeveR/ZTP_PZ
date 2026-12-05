import { Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ProductsRepository } from '../products/products.repository';
import { Product } from '../products/product.entity';
import { CartRepository } from './cart.repository';
import { CartItemCreateDto, CartItemUpdateDto } from './cart-item.dto';
import { CartResponseDto, toCartResponse } from './cart-response.dto';
import { CartItemNotFoundError, CartProductNotFoundError, CartValidationError } from './cart.errors';

/** Cart contents of the logged-in user. Checkout is a separate command (CheckoutHandler). */
@Injectable()
export class CartService {
  private readonly logger = new Logger(CartService.name);

  constructor(
    private readonly carts: CartRepository,
    private readonly products: ProductsRepository,
  ) {}

  getCart(userId: number): Promise<CartResponseDto> {
    return this.carts.transaction(async (manager) => {
      const cart = await this.carts.getOrCreateLocked(manager, userId);
      return toCartResponse(await this.carts.findWithItems(cart.id, manager));
    });
  }

  /** Adds pieces of a product. A product already in the cart gets the new pieces added to its quantity. */
  addItem(userId: number, payload: CartItemCreateDto): Promise<CartResponseDto> {
    return this.carts.transaction(async (manager) => {
      const cart = await this.carts.getOrCreateLocked(manager, userId);
      validateQuantity(payload.quantity);
      const product = await this.products.findById(payload.productId, manager);
      if (!product) throw new CartProductNotFoundError(`Product with ID ${payload.productId} does not exist`);

      const existing = await this.carts.findItemByProduct(manager, cart.id, product.id);
      const inCart = existing?.quantity ?? 0;
      ensureInStock(product, inCart + payload.quantity, inCart);
      if (existing) await this.carts.setItemQuantity(manager, existing.id, inCart + payload.quantity);
      else await this.carts.addItem(manager, cart.id, product.id, payload.quantity);
      this.logger.log(`Cart ${cart.id}: +${payload.quantity} × product ${product.id}`);
      return this.finish(manager, cart.id);
    });
  }

  /** Sets the number of pieces of one cart item. */
  updateItem(userId: number, itemId: number, payload: CartItemUpdateDto): Promise<CartResponseDto> {
    return this.carts.transaction(async (manager) => {
      const cart = await this.carts.getOrCreateLocked(manager, userId);
      const item = await this.carts.findItem(manager, cart.id, itemId);
      if (!item) throw new CartItemNotFoundError(`Cart item with ID ${itemId} was not found in your cart`);
      validateQuantity(payload.quantity);
      ensureInStock(item.product, payload.quantity);
      await this.carts.setItemQuantity(manager, item.id, payload.quantity);
      return this.finish(manager, cart.id);
    });
  }

  removeItem(userId: number, itemId: number): Promise<void> {
    return this.carts.transaction(async (manager) => {
      const cart = await this.carts.getOrCreateLocked(manager, userId);
      const item = await this.carts.findItem(manager, cart.id, itemId);
      if (!item) throw new CartItemNotFoundError(`Cart item with ID ${itemId} was not found in your cart`);
      await this.carts.deleteItem(manager, item.id);
      await this.carts.touch(manager, cart.id);
    });
  }

  private async finish(manager: EntityManager, cartId: number): Promise<CartResponseDto> {
    await this.carts.touch(manager, cartId);
    return toCartResponse(await this.carts.findWithItems(cartId, manager));
  }
}

/** The DTO already rejects non-integers (400); here only the business range is checked. */
function validateQuantity(quantity: number): void {
  if (quantity < 1) throw new CartValidationError('Quantity must be a whole number of at least 1');
}

export function ensureInStock(product: Product, requested: number, alreadyInCart = 0): void {
  if (requested > product.quantity) {
    const inCart = alreadyInCart ? ` (${alreadyInCart} already in the cart)` : '';
    throw new CartValidationError(
      `Only ${product.quantity} piece(s) of ${product.name} are in stock; requested ${requested}${inCart}`,
    );
  }
}
