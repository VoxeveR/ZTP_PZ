import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseFilters, UseGuards } from '@nestjs/common';
import { IdentityService } from './identity.service';
import { RegisterDto } from './register.dto';
import { LoginDto } from './login.dto';
import { LoginResponseDto, toUserResponse, UserResponseDto } from './user-response.dto';
import { IdentityExceptionFilter } from './identity-exception.filter';
import { SessionAuthGuard } from './session-auth.guard';
import { CurrentUser } from './current-user.decorator';
import { User } from './user.entity';
import { clearAuthCookie, CookieRequest, CookieResponse, readAuthCookie, setAuthCookie } from './auth-cookie';
import { ApiIdentity, ApiLogin, ApiLogout, ApiMe, ApiRegister } from './identity.openapi';

@ApiIdentity()
@Controller('auth')
@UseFilters(IdentityExceptionFilter)
export class IdentityController {
  constructor(private readonly identity: IdentityService) {}

  @Post('register')
  @ApiRegister()
  async register(@Body() payload: RegisterDto): Promise<UserResponseDto> {
    return toUserResponse(await this.identity.register(payload));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiLogin()
  async login(
    @Body() payload: LoginDto,
    @Req() request: CookieRequest,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<LoginResponseDto> {
    const { user, sessionToken } = await this.identity.login(payload, readAuthCookie(request));
    setAuthCookie(response, sessionToken, this.identity.sessionTtlSeconds);
    return { user: toUserResponse(user) };
  }

  @Get('me')
  @UseGuards(SessionAuthGuard)
  @ApiMe()
  me(@CurrentUser() user: User): UserResponseDto {
    return toUserResponse(user);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiLogout()
  async logout(@Req() request: CookieRequest, @Res({ passthrough: true }) response: CookieResponse): Promise<void> {
    await this.identity.logout(readAuthCookie(request));
    clearAuthCookie(response);
  }
}
