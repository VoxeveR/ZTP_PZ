import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { DateTime } from 'luxon';
import { EntityManager } from 'typeorm';
import { ProductsRepository } from '../products/products.repository';
import { buildProductSnapshot } from '../products/product.snapshot';
import { Product } from '../products/product.entity';
import { ProductHistoryService } from '../product-history/product-history.service';
import { ProductHistoryAction } from '../product-history/product-history.entity';
import { OrdersRepository, OrderItemValues } from '../orders/orders.repository';
import { OrderStatus } from '../orders/order-status';
import { OrderResponseDto, toOrderResponse } from '../orders/order-response.dto';
import { formatCents, toCents } from '../orders/money';
import { CartRepository } from './cart.repository';
import { Cart } from './cart.entity';
import { CheckoutCommand } from './checkout.command';
import { CartValidationError } from './cart.errors';
import { ensureInStock } from './cart.service';

interface CheckoutLine {
  product: Product;
  quantity: number;
}

/**
 * Checkout: one request, one transaction, several steps. If any step fails, nothing is saved:
 * no order, no stock change, and the cart keeps its items.
 */
@Injectable()
export class CheckoutHandler {
  private readonly logger = new Logger(CheckoutHandler.name);

  constructor(
    private readonly carts: CartRepository,
    private readonly products: ProductsRepository,
    private readonly orders: OrdersRepository,
    private readonly history: ProductHistoryService,
  ) {}

  execute(command: CheckoutCommand): Promise<OrderResponseDto> {
    return this.carts.transaction(async (manager) => {
      const cart = await this.getNonEmptyCart(manager, command.userId);
      const lines = await this.lockAndCheckStock(manager, cart);
      const orderId = await this.createOrder(manager, command.userId, lines);
      await this.decreaseStock(manager, lines);
      await this.carts.clear(manager, cart.id);
      await this.carts.touch(manager, cart.id);

      const order = (await this.orders.findByIdForUser(orderId, command.userId, manager))!;
      this.logger.log(`User ${command.userId} checked out cart ${cart.id} as order ${order.orderNumber}`);
      return toOrderResponse(order);
    });
  }

  /** Step 1: the user's cart, locked so a parallel checkout or cart change waits; it must not be empty. */
  private async getNonEmptyCart(manager: EntityManager, userId: number): Promise<Cart> {
    const locked = await this.carts.getOrCreateLocked(manager, userId);
    const cart = await this.carts.findWithItems(locked.id, manager);
    if (cart.items.length === 0) throw new CartValidationError('Cannot check out an empty cart');
    return cart;
  }

  /**
   * Step 2: locks every product row (in ID order, so two checkouts cannot deadlock) and checks the stock
   * again, because it may have changed since the items were added to the cart.
   */
  private async lockAndCheckStock(manager: EntityManager, cart: Cart): Promise<CheckoutLine[]> {
    const lines: CheckoutLine[] = [];
    for (const item of [...cart.items].sort((a, b) => a.productId - b.productId)) {
      const product = await this.products.findById(item.productId, manager, true);
      if (!product) throw new CartValidationError(`Product with ID ${item.productId} no longer exists`);
      ensureInStock(product, item.quantity);
      lines.push({ product, quantity: item.quantity });
    }
    return lines;
  }

  /** Steps 3-4: the order with totals, its number ZAM-YYYYMMDD-NNNNNN, and the product snapshots. */
  private async createOrder(manager: EntityManager, userId: number, lines: CheckoutLine[]): Promise<number> {
    const items: OrderItemValues[] = lines.map(({ product, quantity }) => ({
      productId: product.id,
      productName: product.name,
      unitPrice: product.price,
      quantity,
      lineTotal: formatCents(toCents(product.price) * quantity),
    }));
    const order = await this.orders.create(
      manager,
      {
        userId,
        // Temporary unique value: the final number needs the ID, which exists only after the insert.
        orderNumber: `TMP-${randomUUID()}`,
        status: OrderStatus.PENDING,
        itemsCount: items.reduce((sum, item) => sum + item.quantity, 0),
        totalAmount: formatCents(items.reduce((sum, item) => sum + toCents(item.lineTotal), 0)),
      },
      items,
    );
    await this.orders.setOrderNumber(manager, order.id, generateOrderNumber(order.id));
    return order.id;
  }

  /** Step 5: subtracts the ordered pieces; each change gets a product history entry in the same transaction. */
  private async decreaseStock(manager: EntityManager, lines: CheckoutLine[]): Promise<void> {
    for (const { product, quantity } of lines) {
      const previousState = buildProductSnapshot(product);
      const updated = await this.products.replace(
        product.id,
        { name: product.name, price: product.price, quantity: product.quantity - quantity, category: product.category },
        manager,
      );
      await this.history.append(
        manager,
        product.id,
        ProductHistoryAction.UPDATE,
        previousState,
        buildProductSnapshot(updated!),
      );
    }
  }
}

/** ZAM-YYYYMMDD-000001: the date in Polish time and the order ID padded to 6 digits. */
export function generateOrderNumber(orderId: number, now = DateTime.now()): string {
  return `ZAM-${now.setZone('Europe/Warsaw').toFormat('yyyyLLdd')}-${String(orderId).padStart(6, '0')}`;
}
