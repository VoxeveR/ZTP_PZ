import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** A command that was already executed, identified by its name and the client's Idempotency-Key. */
@Entity('processed_commands')
export class ProcessedCommand {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'command_name', type: 'varchar', length: 100 })
  commandName!: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 255 })
  idempotencyKey!: string;

  @Column({ name: 'user_id', type: 'integer' })
  userId!: number;

  /** The order the command changed; a replay must target the same order. */
  @Column({ name: 'order_id', type: 'integer' })
  orderId!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
