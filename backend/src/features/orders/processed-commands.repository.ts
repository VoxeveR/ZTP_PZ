import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ProcessedCommand } from './processed-command.entity';

export type ProcessedCommandValues = Pick<ProcessedCommand, 'commandName' | 'idempotencyKey' | 'userId' | 'orderId'>;

@Injectable()
export class ProcessedCommandsRepository {
  constructor(@InjectRepository(ProcessedCommand) private readonly commands: Repository<ProcessedCommand>) {}

  find(commandName: string, idempotencyKey: string, manager?: EntityManager): Promise<ProcessedCommand | null> {
    return (manager?.getRepository(ProcessedCommand) ?? this.commands).findOne({
      where: { commandName, idempotencyKey },
    });
  }

  async add(manager: EntityManager, values: ProcessedCommandValues): Promise<void> {
    await manager.getRepository(ProcessedCommand).insert(values);
  }
}
