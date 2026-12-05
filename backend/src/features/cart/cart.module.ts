import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module';
import { ProductsPersistenceModule } from '../products/products-persistence.module';
import { ProductHistoryModule } from '../product-history/product-history.module';
import { OrdersModule } from '../orders/orders.module';
import { Cart } from './cart.entity';
import { CartItem } from './cart-item.entity';
import { CartRepository } from './cart.repository';
import { CartService } from './cart.service';
import { CheckoutHandler } from './checkout.handler';
import { CartController } from './cart.controller';
import { CartExceptionFilter } from './cart-exception.filter';

@Module({
  imports: [
    IdentityModule,
    ProductsPersistenceModule,
    ProductHistoryModule,
    OrdersModule,
    TypeOrmModule.forFeature([Cart, CartItem]),
  ],
  controllers: [CartController],
  providers: [CartRepository, CartService, CheckoutHandler, CartExceptionFilter],
})
export class CartModule {}
