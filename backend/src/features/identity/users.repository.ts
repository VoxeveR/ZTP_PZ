import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { User } from './user.entity';
import { UserSession } from './user-session.entity';

export type UserValues = Pick<User, 'email' | 'passwordHash' | 'firstName' | 'lastName'>;

@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserSession) private readonly sessions: Repository<UserSession>,
  ) {}

  findByEmail(email: string): Promise<User | null> {
    return this.users.createQueryBuilder('user').where('lower(user.email) = lower(:email)', { email }).getOne();
  }

  findById(id: number): Promise<User | null> {
    return this.users.findOne({ where: { id } });
  }

  create(values: UserValues): Promise<User> {
    return this.users.save(this.users.create({ ...values, isActive: true }));
  }

  findSessionByToken(sessionToken: string): Promise<UserSession | null> {
    return this.sessions.findOne({ where: { sessionToken } });
  }

  createSession(userId: number, sessionToken: string, now: Date): Promise<UserSession> {
    return this.sessions.save(this.sessions.create({ userId, sessionToken, lastUsedAt: now }));
  }

  async touchSession(id: number, now: Date): Promise<void> {
    await this.sessions.update(id, { lastUsedAt: now });
  }

  async deleteSessionById(id: number): Promise<void> {
    await this.sessions.delete(id);
  }

  async deleteSessionByToken(sessionToken: string): Promise<boolean> {
    const result = await this.sessions.delete({ sessionToken });
    return !!result.affected;
  }

  /** Removes the user's sessions that were idle for longer than the session lifetime. */
  async deleteExpiredSessions(userId: number, idleSince: Date): Promise<void> {
    await this.sessions.delete({ userId, lastUsedAt: LessThan(idleSince) });
  }
}
