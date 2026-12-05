import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiSession } from '../identity/identity.openapi';
import { OrderResponseDto } from '../orders/order-response.dto';
import { CartItemCreateDto, CartItemUpdateDto } from './cart-item.dto';
import { CartResponseDto } from './cart-response.dto';

function ApiCartItemId() {
  return applyDecorators(
    ApiParam({ name: 'itemId', schema: { type: 'integer', minimum: 1, maximum: 2147483647, example: 1 } }),
    ApiNotFoundResponse({ description: 'The item is not in your cart' }),
  );
}

export function ApiCart() {
  return applyDecorators(ApiTags('cart'), ApiSession());
}

export function ApiGetCart() {
  return applyDecorators(
    ApiOperation({
      summary: 'Get your cart',
      description: 'Created automatically on first use. Items show current prices and stock; totals are computed.',
    }),
    ApiOkResponse({ type: CartResponseDto }),
  );
}

export function ApiAddCartItem() {
  return applyDecorators(
    ApiOperation({
      summary: 'Add a product to the cart',
      description:
        'quantity must be a whole number of at least 1. If the product is already in the cart, the pieces are ' +
        'added to it; the total may not exceed the stock.',
    }),
    ApiBody({ type: CartItemCreateDto }),
    ApiCreatedResponse({ type: CartResponseDto, description: 'The whole cart after the change' }),
    ApiBadRequestResponse({ description: 'Missing fields, non-integer quantity, or the product does not exist' }),
    ApiUnprocessableEntityResponse({ description: 'Quantity below 1 or more pieces than in stock' }),
  );
}

export function ApiUpdateCartItem() {
  return applyDecorators(
    ApiOperation({ summary: 'Change the number of pieces of a cart item' }),
    ApiCartItemId(),
    ApiBody({ type: CartItemUpdateDto }),
    ApiOkResponse({ type: CartResponseDto, description: 'The whole cart after the change' }),
    ApiBadRequestResponse({ description: 'Invalid item ID, missing or non-integer quantity' }),
    ApiUnprocessableEntityResponse({ description: 'Quantity below 1 or more pieces than in stock' }),
  );
}

export function ApiDeleteCartItem() {
  return applyDecorators(
    ApiOperation({ summary: 'Remove an item from the cart' }),
    ApiCartItemId(),
    ApiNoContentResponse({ description: 'Item removed' }),
    ApiBadRequestResponse({ description: 'Invalid item ID' }),
  );
}

export function ApiCheckout() {
  return applyDecorators(
    ApiOperation({
      summary: 'Check out the cart (Command Pattern)',
      description:
        'In one transaction: checks the stock again, creates a PENDING order for you with the number ' +
        'ZAM-YYYYMMDD-NNNNNN, saves a snapshot of each product (name, unit price, quantity, line total), ' +
        'decreases the stock (with a product history entry) and empties the cart.',
    }),
    ApiCreatedResponse({ type: OrderResponseDto }),
    ApiUnprocessableEntityResponse({ description: 'The cart is empty or a product no longer has enough stock' }),
  );
}
