import { Injectable } from '@nestjs/common';
import { OrdersRepository } from './orders.repository';
import { OrderListItemDto, OrderResponseDto, toOrderListItem, toOrderResponse } from './order-response.dto';
import { OrderNotFoundError } from './orders.errors';

/** Order history of the logged-in user. */
@Injectable()
export class OrdersService {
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
}
