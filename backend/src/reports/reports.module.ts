import { Controller, ForbiddenException, Get, Module, Query } from '@nestjs/common';
import { AuthUser, CurrentUser, StaffOnly } from '../common/auth';
import { ReportsService } from './reports.service';

type Q = { from?: string; to?: string };
const SALES_ROLES = ['SUPER_ADMIN', 'SUB_ADMIN', 'SALES_STAFF'];
const STOCK_ROLES = ['SUPER_ADMIN', 'SUB_ADMIN', 'INVENTORY_STAFF'];

// Sales Staff only see sales data and Inventory Staff only stock data (REQ-DSH-7)
@Controller('admin/reports')
@StaffOnly()
export class ReportsController {
  constructor(private reports: ReportsService) {}

  @Get('charts')
  async charts(@CurrentUser() u: AuthUser) {
    const sales = SALES_ROLES.includes(u.role!);
    const stock = STOCK_ROLES.includes(u.role!);
    return {
      salesTrend: sales ? await this.reports.salesTrend() : null,
      topProducts: sales ? await this.reports.topProducts() : null,
      stock: stock ? await this.reports.inventory().then((r) => ({ byStatus: r.byStatus, byCategory: r.byCategory })) : null,
    };
  }

  @Get('sales')
  sales(@CurrentUser() u: AuthUser, @Query() q: Q) {
    if (!SALES_ROLES.includes(u.role!)) throw new ForbiddenException('You do not have permission to view this report.');
    return this.reports.sales(q.from, q.to);
  }

  @Get('inventory')
  inventory(@CurrentUser() u: AuthUser, @Query() q: Q) {
    if (!STOCK_ROLES.includes(u.role!)) throw new ForbiddenException('You do not have permission to view this report.');
    return this.reports.inventory(q.from, q.to);
  }
}

@Module({ controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
