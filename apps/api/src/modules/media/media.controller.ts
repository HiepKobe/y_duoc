import {
  Controller,
  Delete,
  HttpCode,
  Param,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { uuidSchema } from '@yduoc/shared';
import { RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { MAX_FILES_PER_UPLOAD, MediaService, type UploadedImage } from './media.service.js';

/** Giới hạn cứng ở tầng multer (trần tuyệt đối; giới hạn cấu hình kiểm tra trong service). */
const HARD_LIMIT_BYTES = 20 * 1024 * 1024;

@ApiTags('admin / media')
@Controller('admin/media')
export class MediaController {
  constructor(private readonly service: MediaService) {}

  @Post()
  @RequirePermissions('media:upload')
  @UseInterceptors(
    FilesInterceptor('files', MAX_FILES_PER_UPLOAD, {
      limits: {
        fileSize: HARD_LIMIT_BYTES,
        files: MAX_FILES_PER_UPLOAD,
        fields: 5,
        parts: MAX_FILES_PER_UPLOAD + 5,
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload ảnh (jpg/png/webp theo magic bytes) → WebP + biến thể thumb/md/lg',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } },
      required: ['files'],
    },
  })
  async upload(@UploadedFiles() files: UploadedImage[] | undefined) {
    return { data: await this.service.upload(files ?? []) };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('media:delete')
  async remove(@Param('id', { schema: uuidSchema }) id: string): Promise<void> {
    await this.service.remove(id);
  }
}
