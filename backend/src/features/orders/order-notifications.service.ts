import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EntityManager } from 'typeorm';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationChannel } from '../notifications/notification-channel';
import { Order } from './order.entity';
import { CompleteOrderCommand } from './complete-order.command';

/** Builds the notifications sent when an order is completed and hands them to the notifications module. */
@Injectable()
export class OrderNotificationsService {
  private readonly pushTopic: string;

  constructor(
    private readonly notifications: NotificationsService,
    config: ConfigService,
  ) {
    this.pushTopic = config.getOrThrow<string>('ORDER_PUSH_TOPIC');
  }

  /**
   * Creates PENDING EMAIL and PUSH notifications in the caller's transaction, scheduled 1 s ahead in UTC;
   * the notification worker sends them. Each has a fixed Idempotency-Key per order and channel, so
   * the database cannot hold two notifications for the same completion.
   */
  async createOrderCompleted(manager: EntityManager, order: Order, command: CompleteOrderCommand): Promise<void> {
    const content =
      `Order ${order.orderNumber} has been completed. Items: ${order.itemsCount}. ` +
      `Total: ${order.totalAmount} PLN. Status: ${order.status}.` +
      (command.note ? ` ${command.note}` : '');
    const scheduledAt = new Date(Date.now() + 1000).toISOString();
    const channels: [NotificationChannel, string, boolean][] = [
      [NotificationChannel.EMAIL, command.completedBy, command.notifyEmail],
      [NotificationChannel.PUSH, this.pushTopic, command.notifyPush],
    ];
    for (const [channel, recipient, enabled] of channels) {
      if (!enabled) continue;
      await this.notifications.create(
        { content, channel, recipient, scheduledAt, timezone: 'UTC' },
        `order-${order.id}-completed-${channel.toLowerCase()}`,
        manager,
      );
    }
  }
}
