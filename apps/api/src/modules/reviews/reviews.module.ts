import { Global, Module } from '@nestjs/common';
import { ContentWorkflowService } from './content-workflow.service.js';
import { ReviewsController } from './reviews.controller.js';
import { ReviewsRepository } from './reviews.repository.js';

/** Global: các module nội dung inject ContentWorkflowService và tự đăng ký adapter. */
@Global()
@Module({
  controllers: [ReviewsController],
  providers: [ReviewsRepository, ContentWorkflowService],
  exports: [ContentWorkflowService],
})
export class ReviewsModule {}
