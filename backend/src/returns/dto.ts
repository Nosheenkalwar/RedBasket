import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, Matches, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { RETURN_REASONS } from '../entities/return.entity';

class ReturnLineDto {
  @IsInt() orderItemId: number;
  @IsInt() @Min(1) quantity: number;
}

export class CreateReturnDto {
  @IsIn(['return', 'exchange'], { message: 'Choose Return or Exchange.' }) type: 'return' | 'exchange';
  @IsIn(RETURN_REASONS, { message: 'Please select at least one item and a reason.' }) reason: string;
  @IsString() @MaxLength(300, { message: 'Comment can be up to 300 characters.' }) comment?: string;
  @Matches(/^\/uploads\/returns\/[\w-]+\.(jpg|jpeg|png|webp)$/, { message: 'Please add a photo of the item.' }) photoUrl: string;
  @IsArray() @ArrayMinSize(1, { message: 'Please select at least one item and a reason.' }) @ValidateNested({ each: true }) @Type(() => ReturnLineDto) items: ReturnLineDto[];
}

export class DecisionDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

class ConditionDto {
  @IsInt() itemId: number;
  @IsIn(['good', 'damaged'], { message: 'Choose Good or Damaged for every item.' }) condition: 'good' | 'damaged';
}

export class ReceiveDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => ConditionDto) items: ConditionDto[];
}

export class CompleteDto {
  @IsOptional() @IsBoolean() convertToReturn?: boolean;
}
