import { Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ProductsRepository } from '../products/products.repository';
import { buildProductSnapshot } from '../products/product.snapshot';
import { ProductHistoryService } from '../product-history/product-history.service';
import { ProductHistoryAction } from '../product-history/product-history.entity';
import { OrdersRepository } from './orders.repository';
import { CancelOrderCommand } from './cancel-order.command';
import { OrderStatus } from './order-status';
import { assertTransition } from './order-state-machine';
import { OrderItem } from './order-item.entity';
import { OrderResponseDto, toOrderResponse } from './order-response.dto';
import { OrderNotFoundError } from './orders.errors';

/**
 * Cancels an order: status transition PENDING → CANCELLED and the ordered pieces go back to stock, each
 * stock change with a product history entry. One transaction, so either all of it happens or nothing.
 * Repeating the request is safe: the state machine rejects CANCELLED → CANCELLED (422), so stock is
 * never returned twice.
 */
@Injectable()
export class CancelOrderHandler {
  private readonly logger = new Logger(CancelOrderHandler.name);

  constructor(
    private readonly orders: OrdersRepository,
    private readonly products: ProductsRepository,
    private readonly history: ProductHistoryService,
  ) {}

  execute(command: CancelOrderCommand): Promise<OrderResponseDto> {
    return this.orders.transaction(async (manager) => {
      // 1. The user's order, locked: a parallel complete or cancel of the same order waits here.
      const order = await this.orders.findByIdForUserLocked(manager, command.orderId, command.userId);
      if (!order) throw new OrderNotFoundError(`Order with ID ${command.orderId} was not found`);

      // 2. State machine: only PENDING can become CANCELLED (422 for COMPLETED or CANCELLED).
      assertTransition(order.status, OrderStatus.CANCELLED);

      // 3. Return the pieces to stock, 4. change the status.
      const { items } = (await this.orders.findByIdForUser(order.id, command.userId, manager))!;
      await this.restoreStock(manager, items);
      await this.orders.setStatus(manager, order.id, OrderStatus.CANCELLED);

      this.logger.log(`Order ${order.orderNumber} cancelled (${command.reason})`);
      const cancelled = (await this.orders.findByIdForUser(order.id, command.userId, manager))!;
      return toOrderResponse(cancelled);
    });
  }

  /**
   * Locks the products in ID order (like checkout, so the two cannot deadlock) and adds the ordered quantity
   * back. A product deleted since checkout (productId null or no row) has no stock to return.
   */
  private async restoreStock(manager: EntityManager, items: OrderItem[]): Promise<void> {
    const returned = new Map<number, number>();
    for (const item of items) {
      if (item.productId !== null) returned.set(item.productId, (returned.get(item.productId) ?? 0) + item.quantity);
    }
    for (const [productId, quantity] of [...returned].sort(([a], [b]) => a - b)) {
      const product = await this.products.findById(productId, manager, true);
      if (!product) continue;
      const previousState = buildProductSnapshot(product);
      const updated = await this.products.replace(
        product.id,
        { name: product.name, price: product.price, quantity: product.quantity + quantity, category: product.category },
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
