import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCartsAndOrders1790000007000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // One cart per user, created on first use.
    await queryRunner.query(`
      CREATE TABLE carts (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE cart_items (
        id SERIAL PRIMARY KEY,
        cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT cart_items_cart_product_unique UNIQUE (cart_id, product_id)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE orders (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        order_number VARCHAR(64) NOT NULL UNIQUE,
        status VARCHAR(10) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
        items_count INTEGER NOT NULL CHECK (items_count > 0),
        total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE INDEX orders_user_created_idx ON orders (user_id, created_at DESC, id DESC)');
    // Snapshot of each product at checkout. product_id becomes NULL if the product is deleted later;
    // the name and prices stay, so the order history does not change.
    await queryRunner.query(`
      CREATE TABLE order_items (
        id SERIAL PRIMARY KEY,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
        product_name VARCHAR(20) NOT NULL,
        unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
      )
    `);
    await queryRunner.query('CREATE INDEX order_items_order_id_idx ON order_items (order_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE order_items');
    await queryRunner.query('DROP TABLE orders');
    await queryRunner.query('DROP TABLE cart_items');
    await queryRunner.query('DROP TABLE carts');
  }
}
