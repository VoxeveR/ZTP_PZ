import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProcessedCommands1790000008000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // One row per executed command; the unique pair blocks a second execution with the same Idempotency-Key.
    await queryRunner.query(`
      CREATE TABLE processed_commands (
        id SERIAL PRIMARY KEY,
        command_name VARCHAR(100) NOT NULL,
        idempotency_key VARCHAR(255) NOT NULL,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT processed_commands_command_key_unique UNIQUE (command_name, idempotency_key)
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE processed_commands');
  }
}
