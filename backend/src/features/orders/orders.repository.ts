import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { OrderStatus } from './order-status';

export type OrderValues = Pick<Order, 'userId' | 'orderNumber' | 'status' | 'itemsCount' | 'totalAmount'>;
export type OrderItemValues = Pick<OrderItem, 'productId' | 'productName' | 'unitPrice' | 'quantity' | 'lineTotal'>;

@Injectable()
export class OrdersRepository {
  constructor(@InjectRepository(Order) private readonly orders: Repository<Order>) {}

  findByUser(userId: number): Promise<Order[]> {
    return this.orders.find({ where: { userId }, order: { createdAt: 'DESC', id: 'DESC' } });
  }

  /** Number of the user's orders per status, counted in the database; statuses without orders are absent. */
  async countByStatus(userId: number): Promise<Partial<Record<OrderStatus, number>>> {
    const rows = await this.orders
      .createQueryBuilder('order')
      .select('order.status', 'status')
      .addSelect('COUNT(*)::int', 'count')
      .where('order.userId = :userId', { userId })
      .groupBy('order.status')
      .getRawMany<{ status: OrderStatus; count: number }>();
    return Object.fromEntries(rows.map((row) => [row.status, row.count]));
  }

  /** The user's newest orders (without items), newest first. */
  findRecentByUser(userId: number, limit: number): Promise<Order[]> {
    return this.orders.find({ where: { userId }, order: { createdAt: 'DESC', id: 'DESC' }, take: limit });
  }

  /** Order with its items, only if it belongs to the user. */
  findByIdForUser(id: number, userId: number, manager?: EntityManager): Promise<Order | null> {
    return (manager?.getRepository(Order) ?? this.orders).findOne({
      where: { id, userId },
      relations: { items: true },
      order: { items: { id: 'ASC' } },
    });
  }

  /** Locks the user's order row (without items) until the transaction ends. */
  findByIdForUserLocked(manager: EntityManager, id: number, userId: number): Promise<Order | null> {
    return manager.getRepository(Order).findOne({ where: { id, userId }, lock: { mode: 'pessimistic_write' } });
  }

  transaction<T>(operation: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.orders.manager.transaction(operation);
  }

  /** Inserts the order and its items inside the caller's transaction. */
  async create(manager: EntityManager, values: OrderValues, items: OrderItemValues[]): Promise<Order> {
    const orders = manager.getRepository(Order);
    const order = await orders.save(orders.create(values));
    const orderItems = manager.getRepository(OrderItem);
    await orderItems.save(items.map((item) => orderItems.create({ ...item, order: { id: order.id } })));
    return order;
  }

  async setOrderNumber(manager: EntityManager, id: number, orderNumber: string): Promise<void> {
    await manager.getRepository(Order).update(id, { orderNumber });
  }

  async setStatus(manager: EntityManager, id: number, status: OrderStatus): Promise<void> {
    await manager.getRepository(Order).update(id, { status });
  }
}
