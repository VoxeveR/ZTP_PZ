import { randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryFailedError } from 'typeorm';
import { UsersRepository } from './users.repository';
import { User } from './user.entity';
import { RegisterDto } from './register.dto';
import { LoginDto } from './login.dto';
import { hashPassword, verifyPassword } from './password-hasher';
import {
  normalizeEmail,
  normalizeName,
  validatePasswordConfirmation,
  validatePasswordStrength,
} from './identity.validators';
import { AuthenticationError, IdentityConflictError, InactiveAccountError, SessionError } from './identity.errors';

export interface LoginResult {
  user: User;
  sessionToken: string;
}

@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);
  /** Idle time after which a session expires (sliding expiration). */
  readonly sessionTtlSeconds: number;

  constructor(
    private readonly users: UsersRepository,
    config: ConfigService,
  ) {
    this.sessionTtlSeconds = config.getOrThrow<number>('SESSION_TTL_SECONDS');
  }

  async register(payload: RegisterDto): Promise<User> {
    const email = normalizeEmail(payload.email);
    const firstName = normalizeName(payload.firstName, 'First name');
    const lastName = normalizeName(payload.lastName, 'Last name');
    validatePasswordStrength(payload.password);
    validatePasswordConfirmation(payload.password, payload.confirmPassword);
    if (await this.users.findByEmail(email)) {
      throw new IdentityConflictError('An account with this e-mail address already exists');
    }
    try {
      const user = await this.users.create({
        email,
        passwordHash: hashPassword(payload.password),
        firstName,
        lastName,
      });
      this.logger.log(`Registered user ${user.id}`);
      return user;
    } catch (error) {
      // Two registrations with the same address at once: the unique index rejects the second.
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23505') {
        throw new IdentityConflictError('An account with this e-mail address already exists');
      }
      throw error;
    }
  }

  /**
   * Checks the credentials and opens a new session. `previousToken` is the auth_token the browser
   * still sends: that session is deleted first, so a new login replaces the previous one.
   */
  async login(payload: LoginDto, previousToken?: string): Promise<LoginResult> {
    if (previousToken) await this.users.deleteSessionByToken(previousToken);
    const user = await this.users.findByEmail(payload.email.trim());
    // The same message for an unknown e-mail and a wrong password does not reveal which accounts exist.
    if (!user || !verifyPassword(payload.password, user.passwordHash)) {
      throw new AuthenticationError('Invalid e-mail or password');
    }
    if (!user.isActive) throw new InactiveAccountError('The account is inactive');

    const now = new Date();
    await this.users.deleteExpiredSessions(user.id, this.expiryThreshold(now));
    const sessionToken = randomBytes(32).toString('base64url');
    await this.users.createSession(user.id, sessionToken, now);
    this.logger.log(`User ${user.id} logged in`);
    return { user, sessionToken };
  }

  /**
   * Resolves the session token to its user and extends the session (last_used_at = now).
   * An expired session, or one whose user is gone or inactive, is deleted.
   */
  async authenticate(sessionToken: string | undefined): Promise<User> {
    if (!sessionToken) throw new SessionError('No active session');
    const session = await this.users.findSessionByToken(sessionToken);
    if (!session) throw new SessionError('No active session');

    const now = new Date();
    if (session.lastUsedAt < this.expiryThreshold(now)) {
      await this.users.deleteSessionById(session.id);
      throw new SessionError('Session expired');
    }
    const user = await this.users.findById(session.userId);
    if (!user || !user.isActive) {
      await this.users.deleteSessionById(session.id);
      throw new SessionError(user ? 'The account is inactive' : 'The session user no longer exists');
    }
    await this.users.touchSession(session.id, now);
    return user;
  }

  async logout(sessionToken: string | undefined): Promise<void> {
    if (sessionToken && (await this.users.deleteSessionByToken(sessionToken))) {
      this.logger.log('Session closed');
    }
  }

  private expiryThreshold(now: Date): Date {
    return new Date(now.getTime() - this.sessionTtlSeconds * 1000);
  }
}
