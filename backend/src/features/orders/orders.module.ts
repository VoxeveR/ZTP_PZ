import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';
import { OrdersController } from './orders.controller';
import { OrderExceptionFilter } from './order-exception.filter';

@Module({
  imports: [IdentityModule, TypeOrmModule.forFeature([Order, OrderItem])],
  controllers: [OrdersController],
  providers: [OrdersRepository, OrdersService, OrderExceptionFilter],
  // The cart's checkout creates orders through this repository.
  exports: [OrdersRepository],
})
export class OrdersModule {}
