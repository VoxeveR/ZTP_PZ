import { Injectable, Logger } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { OrdersRepository } from './orders.repository';
import { ProcessedCommandsRepository } from './processed-commands.repository';
import { ProcessedCommand } from './processed-command.entity';
import { OrderNotificationsService } from './order-notifications.service';
import { CompleteOrderCommand } from './complete-order.command';
import { OrderStatus } from './order-status';
import { assertTransition } from './order-state-machine';
import { OrderResponseDto, toOrderResponse } from './order-response.dto';
import { OrderIdempotencyConflictError, OrderNotFoundError } from './orders.errors';

export interface CompleteOrderResult {
  order: OrderResponseDto;
  /** True when the Idempotency-Key was already processed and nothing was executed again. */
  replayed: boolean;
}

/**
 * Completes an order: idempotency check, status transition PENDING → COMPLETED, processed_commands entry,
 * EMAIL and PUSH notifications. All steps share one transaction, so either all of them happen or none.
 */
@Injectable()
export class CompleteOrderHandler {
  private readonly logger = new Logger(CompleteOrderHandler.name);

  constructor(
    private readonly orders: OrdersRepository,
    private readonly processedCommands: ProcessedCommandsRepository,
    private readonly notifications: OrderNotificationsService,
  ) {}

  async execute(command: CompleteOrderCommand): Promise<CompleteOrderResult> {
    try {
      return await this.orders.transaction(async (manager) => {
        // 1. Already processed? Return the current order without executing anything again.
        const processed = await this.processedCommands.find(command.commandName, command.idempotencyKey, manager);
        if (processed) return this.replay(processed, command);

        // 2. The user's order, locked: a parallel request for the same order waits here.
        const order = await this.orders.findByIdForUserLocked(manager, command.orderId, command.userId);
        if (!order) throw new OrderNotFoundError(`Order with ID ${command.orderId} was not found`);

        // 3. A parallel request with the same key may have finished while this one waited for the lock.
        const processedMeanwhile = await this.processedCommands.find(
          command.commandName,
          command.idempotencyKey,
          manager,
        );
        if (processedMeanwhile) return this.replay(processedMeanwhile, command);

        // 4. State machine: only PENDING can become COMPLETED (422 otherwise).
        assertTransition(order.status, OrderStatus.COMPLETED);
        await this.orders.setStatus(manager, order.id, OrderStatus.COMPLETED);
        order.status = OrderStatus.COMPLETED;

        // 5. Record the executed command, 6. create the notifications.
        await this.processedCommands.add(manager, {
          commandName: command.commandName,
          idempotencyKey: command.idempotencyKey,
          userId: command.userId,
          orderId: order.id,
        });
        await this.notifications.createOrderCompleted(manager, order, command);

        this.logger.log(`Order ${order.orderNumber} completed (Idempotency-Key ${command.idempotencyKey})`);
        const completed = (await this.orders.findByIdForUser(order.id, command.userId, manager))!;
        return { order: toOrderResponse(completed), replayed: false };
      });
    } catch (error) {
      // The same key was used at the same moment for another order: the unique constraint rejected
      // this insert. Answer from the row that won (replay or 409).
      if (isProcessedCommandKeyViolation(error)) {
        const processed = await this.processedCommands.find(command.commandName, command.idempotencyKey);
        if (processed) return this.replay(processed, command);
      }
      throw error;
    }
  }

  private async replay(processed: ProcessedCommand, command: CompleteOrderCommand): Promise<CompleteOrderResult> {
    if (processed.orderId !== command.orderId || processed.userId !== command.userId) {
      throw new OrderIdempotencyConflictError(
        `Idempotency-Key ${command.idempotencyKey} was already used for a different order`,
      );
    }
    const order = await this.orders.findByIdForUser(command.orderId, command.userId);
    if (!order) throw new OrderNotFoundError(`Order with ID ${command.orderId} was not found`);
    this.logger.log(`Idempotent replay of ${command.commandName} for order ${order.orderNumber}`);
    return { order: toOrderResponse(order), replayed: true };
  }
}

function isProcessedCommandKeyViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const { code, constraint } = error.driverError as { code?: string; constraint?: string };
  return code === '23505' && constraint === 'processed_commands_command_key_unique';
}
