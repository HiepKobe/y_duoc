import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators.js';
import { HomeService } from './home.service.js';

@ApiTags('public / home')
@Controller('home')
export class HomeController {
  constructor(private readonly service: HomeService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Dữ liệu trang chủ (section rỗng trả mảng rỗng)' })
  async get() {
    return { data: await this.service.get() };
  }
}
