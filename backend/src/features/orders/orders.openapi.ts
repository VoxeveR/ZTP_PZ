import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiSession } from '../identity/identity.openapi';
import { OrderListItemDto, OrderResponseDto } from './order-response.dto';
import { OrderDashboardSummaryDto } from './order-dashboard.dto';

export function ApiOrderId() {
  return applyDecorators(
    ApiParam({ name: 'id', schema: { type: 'integer', minimum: 1, maximum: 2147483647, example: 1 } }),
    ApiBadRequestResponse({ description: 'ID is not a valid positive PostgreSQL integer' }),
    ApiNotFoundResponse({ description: 'The order does not exist or belongs to another user' }),
  );
}

export function ApiOrders() {
  return applyDecorators(ApiTags('orders'), ApiSession());
}

export function ApiListOrders() {
  return applyDecorators(
    ApiOperation({ summary: "List the logged-in user's orders", description: 'Newest first, without items.' }),
    ApiOkResponse({ type: OrderListItemDto, isArray: true }),
  );
}

export function ApiOrderDashboardSummary() {
  return applyDecorators(
    ApiOperation({
      summary: 'Dashboard summary of the logged-in user (BFF)',
      description:
        'Read model prepared for the frontend dashboard: number of all, PENDING, COMPLETED and CANCELLED orders, ' +
        'the newest order (null if there is none) and up to 5 newest orders. Counted in the database with one ' +
        'GROUP BY query.',
    }),
    ApiOkResponse({ type: OrderDashboardSummaryDto }),
  );
}

export function ApiGetOrder() {
  return applyDecorators(
    ApiOperation({
      summary: 'Order details',
      description: 'Order number, status, items with unit prices, quantities and line totals, and the order total.',
    }),
    ApiOrderId(),
    ApiOkResponse({ type: OrderResponseDto }),
  );
}

export function ApiCompleteOrder() {
  return applyDecorators(
    ApiOperation({
      summary: 'Complete an order (command, idempotent)',
      description:
        'CompleteOrderCommand → CompleteOrderHandler. Changes the status PENDING → COMPLETED, saves the command ' +
        'in processed_commands and creates EMAIL (to your address) and PUSH notifications that the worker sends. ' +
        'Repeating the request with the same Idempotency-Key returns the order again (header ' +
        'Idempotent-Replayed: true) without changing anything or creating notifications. A new key for an order ' +
        'that is not PENDING is rejected by the state machine (422). A missing or malformed key returns 400.',
    }),
    ApiOrderId(),
    ApiHeader({
      name: 'Idempotency-Key',
      required: true,
      // No `example`: Swagger UI would pre-fill it, so every request would reuse the same key.
      description: 'Client operation ID, 1-255 visible ASCII characters, e.g. complete-order-1-001.',
    }),
    ApiOkResponse({ type: OrderResponseDto, description: 'Order completed, or a replay with the same key' }),
    ApiConflictResponse({ description: 'The Idempotency-Key was already used for a different order' }),
    ApiUnprocessableEntityResponse({ description: 'Transition not allowed: the order is not PENDING' }),
  );
}

export function ApiCancelOrder() {
  return applyDecorators(
    ApiOperation({
      summary: 'Cancel an order (command)',
      description:
        'CancelOrderCommand → CancelOrderHandler. Changes the status PENDING → CANCELLED and returns the ordered ' +
        'pieces to stock (each change gets a product history entry), all in one transaction. An order that is ' +
        'COMPLETED or already CANCELLED is rejected by the state machine (422), so stock is never returned twice.',
    }),
    ApiOrderId(),
    ApiOkResponse({ type: OrderResponseDto, description: 'Order cancelled' }),
    ApiUnprocessableEntityResponse({ description: 'Transition not allowed: the order is not PENDING' }),
  );
}
