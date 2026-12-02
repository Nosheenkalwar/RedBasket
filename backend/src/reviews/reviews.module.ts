import { Body, Controller, Get, Module, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Review } from '../entities/review.entity';
import { Order } from '../entities/order.entity';
import { Product } from '../entities/product.entity';
import { AuthUser, CurrentUser, CustomerOnly, StaffOnly } from '../common/auth';
import { ReviewsService } from './reviews.service';

class ReviewDto {
  @IsInt() productId: number;
  @IsOptional() @IsString() orderNumber?: string;
  @IsInt({ message: 'Please choose a star rating.' }) @Min(1, { message: 'Please choose a star rating.' }) @Max(5) rating: number;
  @IsOptional() @IsString() @MaxLength(500, { message: 'Review can be up to 500 characters.' }) comment?: string;
}

@Controller()
export class ReviewsController {
  constructor(private reviews: ReviewsService) {}

  @Get('products/:id/reviews') forProduct(@Param('id', ParseIntPipe) id: number) { return this.reviews.forProduct(id); }
  @Get('reviews/eligible') @CustomerOnly() eligible(@CurrentUser() u: AuthUser, @Query('productId', ParseIntPipe) id: number) { return this.reviews.eligible(u.id, id); }
  @Post('reviews') @CustomerOnly() save(@CurrentUser() u: AuthUser, @Body() dto: ReviewDto) { return this.reviews.save(u.id, dto); }
}

@Controller('admin/reviews')
@StaffOnly('SUB_ADMIN')
export class AdminReviewsController {
  constructor(private reviews: ReviewsService) {}

  @Get() list(@Query() q: Record<string, string>) { return this.reviews.list(q); }
  @Post(':id/hide') hide(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.reviews.setHidden(u, id, true); }
  @Post(':id/show') show(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.reviews.setHidden(u, id, false); }
}

@Module({
  imports: [TypeOrmModule.forFeature([Review, Order, Product])],
  controllers: [ReviewsController, AdminReviewsController],
  providers: [ReviewsService],
})
export class ReviewsModule {}
