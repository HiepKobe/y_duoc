import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  approveReviewSchema,
  rejectReviewSchema,
  reviewListQuerySchema,
  uuidSchema,
  type ApproveReviewInput,
  type RejectReviewInput,
  type ReviewListQuery,
} from '@yduoc/shared';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/decorators/auth.decorators.js';
import { ContentWorkflowService } from './content-workflow.service.js';

@ApiTags('admin / reviews')
@Controller('admin/reviews')
export class ReviewsController {
  constructor(private readonly workflow: ContentWorkflowService) {}

  @Get()
  @RequirePermissions('review:read')
  @ApiOperation({ summary: 'Hàng đợi kiểm duyệt (EDITOR chỉ thấy yêu cầu của mình)' })
  list(@Query({ schema: reviewListQuerySchema }) query: ReviewListQuery) {
    return this.workflow.list(query);
  }

  @Get(':id')
  @RequirePermissions('review:read')
  @ApiOperation({ summary: 'Chi tiết: nội dung đề xuất + diff với bản trước' })
  async detail(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.workflow.detail(id) };
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequireAnyPermission('product:verify', 'article:verify', 'ingredient:verify', 'disease:verify')
  @ApiOperation({
    summary: 'Duyệt và xuất bản (cần <entity>:verify + <entity>:publish; không tự duyệt)',
  })
  async approve(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: approveReviewSchema }) body: ApproveReviewInput,
  ) {
    return { data: await this.workflow.approve(id, body) };
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequireAnyPermission('product:verify', 'article:verify', 'ingredient:verify', 'disease:verify')
  @ApiOperation({ summary: 'Từ chối (bắt buộc lý do)' })
  async reject(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: rejectReviewSchema }) body: RejectReviewInput,
  ) {
    return { data: await this.workflow.reject(id, body) };
  }
}
