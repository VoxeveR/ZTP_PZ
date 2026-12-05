import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';
import { UserSession } from './user-session.entity';
import { UsersRepository } from './users.repository';
import { IdentityService } from './identity.service';
import { IdentityController } from './identity.controller';
import { IdentityExceptionFilter } from './identity-exception.filter';
import { SessionAuthGuard } from './session-auth.guard';

@Module({
  imports: [TypeOrmModule.forFeature([User, UserSession])],
  controllers: [IdentityController],
  providers: [UsersRepository, IdentityService, IdentityExceptionFilter, SessionAuthGuard],
  // Other features protect their routes with SessionAuthGuard and read the user with @CurrentUser().
  exports: [IdentityService, SessionAuthGuard],
})
export class IdentityModule {}
