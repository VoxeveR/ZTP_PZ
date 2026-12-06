import {
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { SessionAuthGuard } from '../identity/session-auth.guard';
import { CurrentUser } from '../identity/current-user.decorator';
import { User } from '../identity/user.entity';
import { OrdersQueryService } from './orders-query.service';
import { CompleteOrderHandler } from './complete-order.handler';
import { CompleteOrderCommand } from './complete-order.command';
import { CancelOrderHandler } from './cancel-order.handler';
import { CancelOrderCommand } from './cancel-order.command';
import { OrderListItemDto, OrderResponseDto } from './order-response.dto';
import { OrderIdPipe } from './order-id.pipe';
import { parseRequiredIdempotencyKey } from './idempotency-key';
import { OrderExceptionFilter } from './order-exception.filter';
import {
  ApiCancelOrder,
  ApiCompleteOrder,
  ApiGetOrder,
  ApiListOrders,
  ApiOrderDashboardSummary,
  ApiOrders,
} from './orders.openapi';
import { OrderDashboardSummaryDto } from './order-dashboard.dto';

// The response method used to mark an idempotent replay (Express response).
interface ReplayableResponse {
  setHeader(name: string, value: string): unknown;
}

/** CQRS: GET endpoints use the query service, POST endpoints build a command for its handler. */
@ApiOrders()
@Controller('orders')
@UseGuards(SessionAuthGuard)
@UseFilters(OrderExceptionFilter)
export class OrdersController {
  constructor(
    private readonly queries: OrdersQueryService,
    private readonly completeOrderHandler: CompleteOrderHandler,
    private readonly cancelOrderHandler: CancelOrderHandler,
  ) {}

  @Get()
  @ApiListOrders()
  findAll(@CurrentUser() user: User): Promise<OrderListItemDto[]> {
    return this.queries.findAll(user.id);
  }

  // Declared before ':id', so "dashboard" is not parsed as an order ID.
  @Get('dashboard/summary')
  @ApiOrderDashboardSummary()
  getDashboardSummary(@CurrentUser() user: User): Promise<OrderDashboardSummaryDto> {
    return this.queries.getDashboardSummary(user.id);
  }

  @Get(':id')
  @ApiGetOrder()
  findById(@CurrentUser() user: User, @Param('id', OrderIdPipe) id: number): Promise<OrderResponseDto> {
    return this.queries.findById(user.id, id);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiCompleteOrder()
  async complete(
    @CurrentUser() user: User,
    @Param('id', OrderIdPipe) id: number,
    @Headers('idempotency-key') idempotencyKeyHeader: string | undefined,
    @Res({ passthrough: true }) response: ReplayableResponse,
  ): Promise<OrderResponseDto> {
    const command = new CompleteOrderCommand(
      user.id,
      id,
      parseRequiredIdempotencyKey(idempotencyKeyHeader),
      user.email,
      'API',
      true,
      true,
      'Completed by the customer.',
    );
    const result = await this.completeOrderHandler.execute(command);
    if (result.replayed) response.setHeader('Idempotent-Replayed', 'true');
    return result.order;
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiCancelOrder()
  cancel(@CurrentUser() user: User, @Param('id', OrderIdPipe) id: number): Promise<OrderResponseDto> {
    return this.cancelOrderHandler.execute(new CancelOrderCommand(user.id, id));
  }
}
