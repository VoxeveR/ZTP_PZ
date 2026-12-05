import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { IdentityService } from './identity.service';
import { CookieRequest, CookieResponse, readAuthCookie, setAuthCookie } from './auth-cookie';
import { SessionError } from './identity.errors';
import { User } from './user.entity';

export interface AuthenticatedRequest extends CookieRequest {
  user?: User;
}

/**
 * Allows the request only with a valid auth_token session. It stores the user on the request
 * (see `@CurrentUser()`) and refreshes the cookie, so every request extends the session.
 */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly identity: IdentityService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const token = readAuthCookie(request);
    try {
      request.user = await this.identity.authenticate(token);
    } catch (error) {
      if (error instanceof SessionError) throw new UnauthorizedException(error.message);
      throw error;
    }
    setAuthCookie(http.getResponse<CookieResponse>(), token!, this.identity.sessionTtlSeconds);
    return true;
  }
}
