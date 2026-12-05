import { ApiProperty } from '@nestjs/swagger';
import { OrderStatus } from './order-status';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';

export class OrderItemResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ type: Number, nullable: true, example: 3, description: 'null if the product was deleted later.' })
  productId!: number | null;

  @ApiProperty({ example: 'Keyboard1', description: 'Name at checkout time.' })
  productName!: string;

  @ApiProperty({ example: '149.90', description: 'Unit price at checkout time.' })
  unitPrice!: string;

  @ApiProperty({ example: 2 })
  quantity!: number;

  @ApiProperty({ example: '299.80', description: 'unitPrice × quantity.' })
  lineTotal!: string;
}

export class OrderListItemDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'ZAM-20261205-000001' })
  orderNumber!: string;

  @ApiProperty({ enum: OrderStatus, example: OrderStatus.PENDING })
  status!: OrderStatus;

  @ApiProperty({ example: 3, description: 'Total number of pieces.' })
  itemsCount!: number;

  @ApiProperty({ example: '449.70' })
  totalAmount!: string;

  @ApiProperty({ example: '2026-12-05T11:00:00.000Z' })
  createdAt!: string;
}

export class OrderResponseDto extends OrderListItemDto {
  @ApiProperty({ example: '2026-12-05T11:00:00.000Z' })
  updatedAt!: string;

  @ApiProperty({ type: OrderItemResponseDto, isArray: true })
  items!: OrderItemResponseDto[];
}

export function toOrderListItem(order: Order): OrderListItemDto {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    itemsCount: order.itemsCount,
    totalAmount: order.totalAmount,
    createdAt: order.createdAt.toISOString(),
  };
}

export function toOrderResponse(order: Order): OrderResponseDto {
  return {
    ...toOrderListItem(order),
    updatedAt: order.updatedAt.toISOString(),
    items: order.items.map(toOrderItemResponse),
  };
}

function toOrderItemResponse(item: OrderItem): OrderItemResponseDto {
  return {
    id: item.id,
    productId: item.productId,
    productName: item.productName,
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    lineTotal: item.lineTotal,
  };
}
