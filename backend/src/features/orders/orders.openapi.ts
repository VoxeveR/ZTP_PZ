import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ApiSession } from '../identity/identity.openapi';
import { OrderListItemDto, OrderResponseDto } from './order-response.dto';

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
