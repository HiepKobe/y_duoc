import type { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.js';
import type { Db } from '../../database/database.module.js';
import type { AuditService } from '../../audit/audit.service.js';
import { ContentWorkflowService } from './content-workflow.service.js';
import type { ReviewsRepository } from './reviews.repository.js';
import { diffSnapshots, stripVolatile } from './workflow.types.js';

function service(pending: unknown) {
  const repo = { findPending: vi.fn().mockResolvedValue(pending) } as unknown as ReviewsRepository;
  const config = { get: vi.fn().mockReturnValue(false) } as unknown as ConfigService<AppEnv, true>;
  return new ContentWorkflowService({} as Db, repo, {} as AuditService, config);
}

describe('ContentWorkflowService.editMode (RBAC_DESIGN §5)', () => {
  it('DRAFT / REJECTED / ARCHIVED sửa trực tiếp; PUBLISHED → revision', async () => {
    const s = service(undefined);
    await expect(s.editMode('PRODUCT', 'p1', 'DRAFT')).resolves.toBe('direct');
    await expect(s.editMode('PRODUCT', 'p1', 'REJECTED')).resolves.toBe('direct');
    await expect(s.editMode('PRODUCT', 'p1', 'ARCHIVED')).resolves.toBe('direct');
    await expect(s.editMode('PRODUCT', 'p1', 'PUBLISHED')).resolves.toBe('revision');
  });

  it('PENDING_REVIEW, hoặc ARCHIVED còn bản sửa chờ duyệt → 409', async () => {
    await expect(
      service(undefined).editMode('PRODUCT', 'p1', 'PENDING_REVIEW'),
    ).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
    await expect(service({ id: 'r1' }).editMode('PRODUCT', 'p1', 'ARCHIVED')).rejects.toMatchObject(
      {
        code: 'INVALID_STATE_TRANSITION',
      },
    );
  });

  it('sửa trực tiếp bản ARCHIVED → DRAFT (phải duyệt lại mới hiện được)', () => {
    expect(ContentWorkflowService.statusAfterDirectEdit('ARCHIVED')).toBe('DRAFT');
    expect(ContentWorkflowService.statusAfterDirectEdit('REJECTED')).toBe('REJECTED');
  });
});

describe('snapshot / diff', () => {
  it('bỏ cột hệ thống (đệ quy), chỉ giữ field thay đổi', () => {
    const before = stripVolatile({
      name: 'A',
      status: 'PUBLISHED',
      updatedAt: new Date(),
      facts: [{ factType: 'USAGE', contentHtml: '<p>x</p>', updatedAt: new Date() }],
    });
    expect(before).toEqual({ name: 'A', facts: [{ factType: 'USAGE', contentHtml: '<p>x</p>' }] });
    const after = { ...before, name: 'B' };
    expect(diffSnapshots(before, after)).toEqual({ name: { before: 'A', after: 'B' } });
    expect(diffSnapshots(null, { name: 'A' })).toEqual({ name: { before: null, after: 'A' } });
  });
});
