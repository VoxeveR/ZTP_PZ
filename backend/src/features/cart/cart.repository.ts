import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Cart } from './cart.entity';
import { CartItem } from './cart-item.entity';

@Injectable()
export class CartRepository {
  constructor(@InjectRepository(Cart) private readonly carts: Repository<Cart>) {}

  transaction<T>(operation: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.carts.manager.transaction(operation);
  }

  /**
   * Returns the user's cart, creating it on first use, and locks its row until the transaction ends.
   * The lock serializes all changes to one cart (adding the same product twice, checkout).
   */
  async getOrCreateLocked(manager: EntityManager, userId: number): Promise<Cart> {
    await manager
      .createQueryBuilder()
      .insert()
      .into(Cart)
      .values({ userId })
      .orIgnore() // ON CONFLICT DO NOTHING: two first requests at once still create one cart.
      .execute();
    return manager.getRepository(Cart).findOneOrFail({
      where: { userId },
      lock: { mode: 'pessimistic_write' },
    });
  }

  /** Cart with items and their current products (name, price, stock), oldest item first. */
  findWithItems(cartId: number, manager?: EntityManager): Promise<Cart> {
    return (manager?.getRepository(Cart) ?? this.carts).findOneOrFail({
      where: { id: cartId },
      relations: { items: { product: true } },
      order: { items: { id: 'ASC' } },
    });
  }

  findItem(manager: EntityManager, cartId: number, itemId: number): Promise<CartItem | null> {
    return manager.getRepository(CartItem).findOne({ where: { id: itemId, cartId }, relations: { product: true } });
  }

  findItemByProduct(manager: EntityManager, cartId: number, productId: number): Promise<CartItem | null> {
    return manager.getRepository(CartItem).findOne({ where: { cartId, productId } });
  }

  async addItem(manager: EntityManager, cartId: number, productId: number, quantity: number): Promise<void> {
    await manager.getRepository(CartItem).insert({ cartId, productId, quantity });
  }

  async setItemQuantity(manager: EntityManager, itemId: number, quantity: number): Promise<void> {
    await manager.getRepository(CartItem).update(itemId, { quantity });
  }

  async deleteItem(manager: EntityManager, itemId: number): Promise<void> {
    await manager.getRepository(CartItem).delete(itemId);
  }

  async clear(manager: EntityManager, cartId: number): Promise<void> {
    await manager.getRepository(CartItem).delete({ cartId });
  }

  /** Marks the cart as changed (updated_at = now). */
  async touch(manager: EntityManager, cartId: number): Promise<void> {
    await manager.getRepository(Cart).update(cartId, { updatedAt: new Date() });
  }
}
