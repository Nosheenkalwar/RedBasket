import { Body, Controller, Get, Module, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Promotion } from '../entities/promotion.entity';
import { Product } from '../entities/product.entity';
import { Category } from '../entities/category.entity';
import { AuthUser, CurrentUser, StaffOnly } from '../common/auth';
import { PromotionsService } from './promotions.service';
import { PromotionDto } from './dto';

@Controller('promotions')
export class PublicPromotionsController {
  constructor(private promos: PromotionsService) {}
  @Get('active') active() { return this.promos.active(); }
}

@Controller('admin/promotions')
@StaffOnly('SUB_ADMIN')
export class AdminPromotionsController {
  constructor(private promos: PromotionsService) {}
  @Get() list() { return this.promos.list(); }
  @Post() create(@CurrentUser() u: AuthUser, @Body() dto: PromotionDto) { return this.promos.create(u, dto); }
  @Put(':id') update(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: PromotionDto) { return this.promos.update(u, id, dto); }
  @Post(':id/end') end(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) { return this.promos.end(u, id); }
}

@Module({
  imports: [TypeOrmModule.forFeature([Promotion, Product, Category])],
  controllers: [PublicPromotionsController, AdminPromotionsController],
  providers: [PromotionsService],
  exports: [PromotionsService],
})
export class PromotionsModule {}
