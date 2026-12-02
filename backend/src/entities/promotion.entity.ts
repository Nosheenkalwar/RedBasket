import { Column, CreateDateColumn, Entity, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Category } from './category.entity';
import { Product } from './product.entity';
import { money } from './columns';

export type PromotionType = 'product' | 'category' | 'code';

// dates and discount values are kept so the FYP-II forecasting engine can learn how offers change demand (REQ-PRM-5)
@Entity('promotions')
export class Promotion {
  @PrimaryGeneratedColumn() id: number;
  @Column() name: string;
  @Column() type: PromotionType;
  @Column() discountPercent: number;
  @ManyToOne(() => Product, { nullable: true, onDelete: 'CASCADE' }) product: Product | null;
  @ManyToOne(() => Category, { nullable: true, onDelete: 'CASCADE' }) category: Category | null; // a main category or a sub-category
  @Column({ type: 'varchar', nullable: true }) code: string | null;
  @Column({ ...money, default: 0 }) minOrder: number;
  @Column({ type: 'timestamptz' }) startsAt: Date;
  @Column({ type: 'timestamptz' }) endsAt: Date;
  @Column({ default: false }) showPopup: boolean;
  @Column({ default: '' }) popupTitle: string;
  @Column({ default: '' }) popupText: string;
  @Column({ type: 'varchar', nullable: true }) popupImage: string | null;
  @Column({ type: 'timestamptz', nullable: true }) endedAt: Date | null; // set when an admin ends it early
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
