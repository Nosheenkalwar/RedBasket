import { IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';

export class PromotionDto {
  @Length(3, 60, { message: 'Name must be 3 to 60 characters.' }) name: string;
  @IsIn(['product', 'category', 'code'], { message: 'Choose a promotion type.' }) type: 'product' | 'category' | 'code';
  @IsInt() @Min(1, { message: 'Discount must be between 1% and 90%.' }) @Max(90, { message: 'Discount must be between 1% and 90%.' }) discountPercent: number;
  @IsOptional() @IsInt() productId?: number;
  @IsOptional() @IsInt() categoryId?: number;
  @IsOptional() @Matches(/^[A-Z0-9]{4,15}$/, { message: 'Promo code must be 4 to 15 capital letters or numbers.' }) code?: string;
  @IsOptional() @IsNumber() @Min(0) minOrder?: number;
  @IsDateString({}, { message: 'Choose a start date.' }) startsAt: string;
  @IsDateString({}, { message: 'Choose an end date.' }) endsAt: string;
  @IsBoolean() showPopup: boolean;
  @IsOptional() @IsString() @MaxLength(60) popupTitle?: string;
  @IsOptional() @IsString() @MaxLength(160) popupText?: string;
}
