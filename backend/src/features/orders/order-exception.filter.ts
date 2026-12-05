import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { OrderDomainError, OrderNotFoundError } from './orders.errors';

@Catch(OrderDomainError)
export class OrderExceptionFilter implements ExceptionFilter<OrderDomainError> {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: OrderDomainError, host: ArgumentsHost): void {
    let status = HttpStatus.UNPROCESSABLE_ENTITY;
    if (exception instanceof OrderNotFoundError) status = HttpStatus.NOT_FOUND;

    this.adapterHost.httpAdapter.reply(
      host.switchToHttp().getResponse(),
      { statusCode: status, message: exception.message, error: HttpStatus[status] },
      status,
    );
  }
}
