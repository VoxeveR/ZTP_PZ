import { ApiProperty } from '@nestjs/swagger';
import { OrderListItemDto } from './order-response.dto';

/** How many orders the dashboard lists under "recent orders". */
export const RECENT_ORDERS_LIMIT = 5;

/** BFF read model: everything the frontend dashboard shows, in one response. */
export class OrderDashboardSummaryDto {
  @ApiProperty({ example: 5, description: 'All orders of the user.' })
  totalOrders!: number;

  @ApiProperty({ example: 2, description: 'Orders with status PENDING.' })
  pendingOrders!: number;

  @ApiProperty({ example: 3, description: 'Orders with status COMPLETED.' })
  completedOrders!: number;

  @ApiProperty({ example: 0, description: 'Orders with status CANCELLED.' })
  cancelledOrders!: number;

  @ApiProperty({ type: OrderListItemDto, nullable: true, description: 'Newest order, null if there is none.' })
  lastOrder!: OrderListItemDto | null;

  @ApiProperty({
    type: OrderListItemDto,
    isArray: true,
    description: `Up to ${RECENT_ORDERS_LIMIT} newest orders, newest first (empty if there are none).`,
  })
  recentOrders!: OrderListItemDto[];
}
