import { Controller, Get, Param, UseFilters, UseGuards } from '@nestjs/common';
import { SessionAuthGuard } from '../identity/session-auth.guard';
import { CurrentUser } from '../identity/current-user.decorator';
import { User } from '../identity/user.entity';
import { OrdersService } from './orders.service';
import { OrderListItemDto, OrderResponseDto } from './order-response.dto';
import { OrderIdPipe } from './order-id.pipe';
import { OrderExceptionFilter } from './order-exception.filter';
import { ApiGetOrder, ApiListOrders, ApiOrders } from './orders.openapi';

@ApiOrders()
@Controller('orders')
@UseGuards(SessionAuthGuard)
@UseFilters(OrderExceptionFilter)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiListOrders()
  findAll(@CurrentUser() user: User): Promise<OrderListItemDto[]> {
    return this.orders.findAll(user.id);
  }

  @Get(':id')
  @ApiGetOrder()
  findById(@CurrentUser() user: User, @Param('id', OrderIdPipe) id: number): Promise<OrderResponseDto> {
    return this.orders.findById(user.id, id);
  }
}
