import { ApiProperty } from '@nestjs/swagger';
import { formatCents, toCents } from '../orders/money';
import { Cart } from './cart.entity';
import { CartItem } from './cart-item.entity';

export class CartItemResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 3 })
  productId!: number;

  @ApiProperty({ example: 'Keyboard1' })
  productName!: string;

  @ApiProperty({ example: '149.90', description: 'Current product price.' })
  unitPrice!: string;

  @ApiProperty({ example: 2 })
  quantity!: number;

  @ApiProperty({ example: 10, description: 'Pieces currently in stock.' })
  availableQuantity!: number;

  @ApiProperty({ example: '299.80', description: 'unitPrice × quantity.' })
  lineTotal!: string;
}

export class CartResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ type: CartItemResponseDto, isArray: true })
  items!: CartItemResponseDto[];

  @ApiProperty({ example: 3, description: 'Total number of pieces in the cart.' })
  itemsCount!: number;

  @ApiProperty({ example: '449.70', description: 'Sum of all line totals.' })
  totalAmount!: string;

  @ApiProperty({ example: '2026-12-05T11:00:00.000Z' })
  updatedAt!: string;
}

export function toCartResponse(cart: Cart): CartResponseDto {
  const items = cart.items.map(toCartItemResponse);
  return {
    id: cart.id,
    items,
    itemsCount: items.reduce((sum, item) => sum + item.quantity, 0),
    totalAmount: formatCents(items.reduce((sum, item) => sum + toCents(item.lineTotal), 0)),
    updatedAt: cart.updatedAt.toISOString(),
  };
}

function toCartItemResponse(item: CartItem): CartItemResponseDto {
  return {
    id: item.id,
    productId: item.productId,
    productName: item.product.name,
    unitPrice: item.product.price,
    quantity: item.quantity,
    availableQuantity: item.product.quantity,
    lineTotal: formatCents(toCents(item.product.price) * item.quantity),
  };
}
