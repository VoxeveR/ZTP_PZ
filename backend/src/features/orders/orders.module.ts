import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ProductsPersistenceModule } from '../products/products-persistence.module';
import { ProductHistoryModule } from '../product-history/product-history.module';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { ProcessedCommand } from './processed-command.entity';
import { OrdersRepository } from './orders.repository';
import { ProcessedCommandsRepository } from './processed-commands.repository';
import { OrdersQueryService } from './orders-query.service';
import { CompleteOrderHandler } from './complete-order.handler';
import { CancelOrderHandler } from './cancel-order.handler';
import { OrderNotificationsService } from './order-notifications.service';
import { OrdersController } from './orders.controller';
import { OrderExceptionFilter } from './order-exception.filter';

@Module({
  imports: [
    IdentityModule,
    NotificationsModule,
    ProductsPersistenceModule,
    ProductHistoryModule,
    TypeOrmModule.forFeature([Order, OrderItem, ProcessedCommand]),
  ],
  controllers: [OrdersController],
  providers: [
    OrdersRepository,
    ProcessedCommandsRepository,
    OrdersQueryService,
    CompleteOrderHandler,
    CancelOrderHandler,
    OrderNotificationsService,
    OrderExceptionFilter,
  ],
  // The cart's checkout creates orders through this repository.
  exports: [OrdersRepository],
})
export class OrdersModule {}
