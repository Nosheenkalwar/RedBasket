import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';
import { Customer } from './customer.entity';
import { Order } from './order.entity';
import { Product } from './product.entity';

// one review per product per order, which the customer can edit (REQ-FB-3)
@Entity('product_reviews')
@Unique(['product', 'order'])
export class Review {
  @PrimaryGeneratedColumn() id: number;
  @Index() @ManyToOne(() => Product, { onDelete: 'CASCADE' }) product: Product;
  @ManyToOne(() => Customer, { onDelete: 'CASCADE' }) customer: Customer;
  @ManyToOne(() => Order, { onDelete: 'CASCADE' }) order: Order;
  @Column() rating: number;
  @Column({ type: 'varchar', length: 500, default: '' }) comment: string;
  @Column({ default: false }) isHidden: boolean;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
}
