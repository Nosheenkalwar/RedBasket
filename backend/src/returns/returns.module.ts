import { BadRequestException, Body, Controller, Get, Module, Param, ParseIntPipe, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from '../entities/order.entity';
import { ReturnRequest } from '../entities/return.entity';
import { AuthUser, CurrentUser, CustomerOnly, StaffOnly } from '../common/auth';
import { imageUpload } from '../common/upload';
import { ReturnsService } from './returns.service';
import { CompleteDto, CreateReturnDto, DecisionDto, ReceiveDto } from './dto';

@Controller()
@CustomerOnly()
export class CustomerReturnsController {
  constructor(private returns: ReturnsService) {}

  @Post('orders/:number/returns') create(@CurrentUser() u: AuthUser, @Param('number') n: string, @Body() dto: CreateReturnDto) { return this.returns.create(u.id, n, dto); }
  @Get('returns') mine(@CurrentUser() u: AuthUser) { return this.returns.mine(u.id); }

  @Post('returns/photo')
  @UseInterceptors(imageUpload('returns'))
  photo(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Choose a photo to upload.');
    return { url: `/uploads/returns/${file.filename}` };
  }
}

// Sales Staff decide; Inventory Staff can also mark items received (Super Admin always has access)
@Controller('admin/returns')
@StaffOnly('SALES_STAFF', 'INVENTORY_STAFF')
export class AdminReturnsController {
  constructor(private returns: ReturnsService) {}

  @Get() list(@Query() q: Record<string, string>) { return this.returns.list(q); }
  @Get(':id') detail(@Param('id', ParseIntPipe) id: number) { return this.returns.detail(id); }
  @Post(':id/approve') @StaffOnly('SALES_STAFF') approve(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: DecisionDto) { return this.returns.approve(u, id, dto.note); }
  @Post(':id/reject') @StaffOnly('SALES_STAFF') reject(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: DecisionDto) { return this.returns.reject(u, id, dto.note); }
  @Post(':id/receive') receive(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: ReceiveDto) { return this.returns.receive(u, id, dto.items); }
  @Post(':id/complete') @StaffOnly('SALES_STAFF') complete(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() dto: CompleteDto) { return this.returns.complete(u, id, dto.convertToReturn); }
}

@Module({
  imports: [TypeOrmModule.forFeature([ReturnRequest, Order])],
  controllers: [CustomerReturnsController, AdminReturnsController],
  providers: [ReturnsService],
})
export class ReturnsModule {}
