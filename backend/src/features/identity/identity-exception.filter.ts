import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  AuthenticationError,
  IdentityConflictError,
  IdentityDomainError,
  InactiveAccountError,
  SessionError,
} from './identity.errors';

@Catch(IdentityDomainError)
export class IdentityExceptionFilter implements ExceptionFilter<IdentityDomainError> {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: IdentityDomainError, host: ArgumentsHost): void {
    let status = HttpStatus.UNPROCESSABLE_ENTITY;
    if (exception instanceof IdentityConflictError) status = HttpStatus.CONFLICT;
    if (exception instanceof AuthenticationError || exception instanceof SessionError) status = HttpStatus.UNAUTHORIZED;
    if (exception instanceof InactiveAccountError) status = HttpStatus.FORBIDDEN;

    this.adapterHost.httpAdapter.reply(
      host.switchToHttp().getResponse(),
      { statusCode: status, message: exception.message, error: HttpStatus[status] },
      status,
    );
  }
}
