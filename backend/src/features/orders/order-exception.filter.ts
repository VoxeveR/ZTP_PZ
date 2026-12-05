import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { OrderDomainError, OrderIdempotencyConflictError, OrderNotFoundError } from './orders.errors';

@Catch(OrderDomainError)
export class OrderExceptionFilter implements ExceptionFilter<OrderDomainError> {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: OrderDomainError, host: ArgumentsHost): void {
    let status = HttpStatus.UNPROCESSABLE_ENTITY;
    if (exception instanceof OrderNotFoundError) status = HttpStatus.NOT_FOUND;
    if (exception instanceof OrderIdempotencyConflictError) status = HttpStatus.CONFLICT;

    this.adapterHost.httpAdapter.reply(
      host.switchToHttp().getResponse(),
      { statusCode: status, message: exception.message, error: HttpStatus[status] },
      status,
    );
  }
}
