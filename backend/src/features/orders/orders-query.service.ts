import { Injectable } from '@nestjs/common';
import { OrdersRepository } from './orders.repository';
import { OrderListItemDto, OrderResponseDto, toOrderListItem, toOrderResponse } from './order-response.dto';
import { OrderNotFoundError } from './orders.errors';
import { OrderDashboardSummaryDto, RECENT_ORDERS_LIMIT } from './order-dashboard.dto';
import { OrderStatus } from './order-status';

/**
 * CQRS, query side: read-only access to the order history of the logged-in user. Operations that change
 * an order are commands with handlers (CompleteOrderHandler); nothing here modifies data.
 */
@Injectable()
export class OrdersQueryService {
  constructor(private readonly orders: OrdersRepository) {}

  async findAll(userId: number): Promise<OrderListItemDto[]> {
    return (await this.orders.findByUser(userId)).map(toOrderListItem);
  }

  /** Another user's order is reported as missing, so its existence is not revealed. */
  async findById(userId: number, orderId: number): Promise<OrderResponseDto> {
    const order = await this.orders.findByIdForUser(orderId, userId);
    if (!order) throw new OrderNotFoundError(`Order with ID ${orderId} was not found`);
    return toOrderResponse(order);
  }

  /**
   * BFF endpoint for the dashboard: the counts come from one GROUP BY query and the newest orders from a
   * LIMIT 5 query, so the frontend needs one request instead of downloading and counting the whole history.
   */
  async getDashboardSummary(userId: number): Promise<OrderDashboardSummaryDto> {
    const [counts, recent] = await Promise.all([
      this.orders.countByStatus(userId),
      this.orders.findRecentByUser(userId, RECENT_ORDERS_LIMIT),
    ]);
    const recentOrders = recent.map(toOrderListItem);
    const pendingOrders = counts[OrderStatus.PENDING] ?? 0;
    const completedOrders = counts[OrderStatus.COMPLETED] ?? 0;
    const cancelledOrders = counts[OrderStatus.CANCELLED] ?? 0;
    return {
      totalOrders: pendingOrders + completedOrders + cancelledOrders,
      pendingOrders,
      completedOrders,
      cancelledOrders,
      lastOrder: recentOrders[0] ?? null,
      recentOrders,
    };
  }
}
