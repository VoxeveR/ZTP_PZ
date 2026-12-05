import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { SessionAuthGuard } from '../identity/session-auth.guard';
import { CurrentUser } from '../identity/current-user.decorator';
import { User } from '../identity/user.entity';
import { OrderResponseDto } from '../orders/order-response.dto';
import { CartService } from './cart.service';
import { CheckoutHandler } from './checkout.handler';
import { CheckoutCommand } from './checkout.command';
import { CartItemCreateDto, CartItemUpdateDto } from './cart-item.dto';
import { CartResponseDto } from './cart-response.dto';
import { CartItemIdPipe } from './cart-item-id.pipe';
import { CartExceptionFilter } from './cart-exception.filter';
import { ApiAddCartItem, ApiCart, ApiCheckout, ApiDeleteCartItem, ApiGetCart, ApiUpdateCartItem } from './cart.openapi';

@ApiCart()
@Controller('cart')
@UseGuards(SessionAuthGuard)
@UseFilters(CartExceptionFilter)
export class CartController {
  constructor(
    private readonly cart: CartService,
    private readonly checkoutHandler: CheckoutHandler,
  ) {}

  @Get()
  @ApiGetCart()
  getCart(@CurrentUser() user: User): Promise<CartResponseDto> {
    return this.cart.getCart(user.id);
  }

  @Post('items')
  @ApiAddCartItem()
  addItem(@CurrentUser() user: User, @Body() payload: CartItemCreateDto): Promise<CartResponseDto> {
    return this.cart.addItem(user.id, payload);
  }

  @Patch('items/:itemId')
  @ApiUpdateCartItem()
  updateItem(
    @CurrentUser() user: User,
    @Param('itemId', CartItemIdPipe) itemId: number,
    @Body() payload: CartItemUpdateDto,
  ): Promise<CartResponseDto> {
    return this.cart.updateItem(user.id, itemId, payload);
  }

  @Delete('items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeleteCartItem()
  removeItem(@CurrentUser() user: User, @Param('itemId', CartItemIdPipe) itemId: number): Promise<void> {
    return this.cart.removeItem(user.id, itemId);
  }

  @Post('checkout')
  @ApiCheckout()
  checkout(@CurrentUser() user: User): Promise<OrderResponseDto> {
    return this.checkoutHandler.execute(new CheckoutCommand(user.id));
  }
}
