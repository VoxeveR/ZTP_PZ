import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { OrderStatus } from './order-status';
import { OrderItem } from './order-item.entity';

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'user_id', type: 'integer' })
  userId!: number;

  /** ZAM-YYYYMMDD-000001, generated from the ID right after the insert. */
  @Column({ name: 'order_number', type: 'varchar', length: 64, unique: true })
  orderNumber!: string;

  @Column({ type: 'varchar', length: 10 })
  status!: OrderStatus;

  /** Total number of pieces. */
  @Column({ name: 'items_count', type: 'integer' })
  itemsCount!: number;

  @Column({ name: 'total_amount', type: 'numeric', precision: 12, scale: 2 })
  totalAmount!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => OrderItem, (item) => item.order)
  items!: OrderItem[];
}
