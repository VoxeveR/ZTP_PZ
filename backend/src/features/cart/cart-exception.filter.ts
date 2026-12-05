import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { CartDomainError, CartItemNotFoundError, CartProductNotFoundError } from './cart.errors';

@Catch(CartDomainError)
export class CartExceptionFilter implements ExceptionFilter<CartDomainError> {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: CartDomainError, host: ArgumentsHost): void {
    let status = HttpStatus.UNPROCESSABLE_ENTITY;
    if (exception instanceof CartProductNotFoundError) status = HttpStatus.BAD_REQUEST;
    if (exception instanceof CartItemNotFoundError) status = HttpStatus.NOT_FOUND;

    this.adapterHost.httpAdapter.reply(
      host.switchToHttp().getResponse(),
      { statusCode: status, message: exception.message, error: HttpStatus[status] },
      status,
    );
  }
}
