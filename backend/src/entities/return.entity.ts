import { Column, CreateDateColumn, Entity, Index, ManyToOne, OneToMany, PrimaryGeneratedColumn, Relation, UpdateDateColumn } from 'typeorm';
import { Customer } from './customer.entity';
import { Order, OrderItem } from './order.entity';
import { money } from './columns';

export const RETURN_STATUSES = ['requested', 'approved', 'rejected', 'completed'] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];
export const RETURN_REASONS = ['Damaged', 'Wrong item', 'Expired', 'Not needed', 'Other'] as const;

@Entity('return_requests')
export class ReturnRequest {
  @PrimaryGeneratedColumn() id: number;
  @Index() @ManyToOne(() => Order, { onDelete: 'CASCADE' }) order: Relation<Order>;
  @ManyToOne(() => Customer, { onDelete: 'CASCADE' }) customer: Relation<Customer>;
  @Column() type: 'return' | 'exchange';
  @Column() reason: string;
  @Column({ default: '' }) comment: string;
  @Column({ type: 'varchar', nullable: true }) photoUrl: string | null;
  @Index() @Column({ type: 'varchar', default: 'requested' }) status: ReturnStatus;
  @Column({ default: '' }) staffNote: string;
  @Column({ default: false }) itemsReceived: boolean;
  @Column({ ...money, default: 0 }) refundAmount: number;
  @Column({ type: 'varchar', nullable: true }) refundStatus: 'refunded' | null; // simulated until the FYP-II wallet
  @ManyToOne(() => Order, { nullable: true, onDelete: 'SET NULL' }) replacementOrder: Relation<Order> | null;
  // every status change, shown to the customer (REQ-HR-6)
  @Column({ type: 'jsonb', default: [] }) history: { status: ReturnStatus | 'received'; note: string; at: string; by: string }[];
  @OneToMany(() => ReturnItem, (i) => i.request, { cascade: true }) items: Relation<ReturnItem>[];
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
}

@Entity('return_items')
export class ReturnItem {
  @PrimaryGeneratedColumn() id: number;
  @ManyToOne(() => ReturnRequest, (r) => r.items, { onDelete: 'CASCADE' }) request: Relation<ReturnRequest>;
  @Index() @ManyToOne(() => OrderItem, { onDelete: 'CASCADE' }) orderItem: Relation<OrderItem>;
  @Column() quantity: number;
  @Column({ type: 'varchar', nullable: true }) condition: 'good' | 'damaged' | null;
}
