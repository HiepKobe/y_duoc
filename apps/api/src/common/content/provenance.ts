import { inArray } from 'drizzle-orm';
import type { DataSourceType, VerificationStatus } from '@yduoc/shared';
import type { DbExecutor } from '../../database/database.module.js';
import { dataSources, users } from '../../database/schema/index.js';

export interface SourceSummary {
  id: string;
  name: string;
  organization: string | null;
  url: string | null;
  type: DataSourceType;
  isSample: boolean;
}

export interface ProvenanceView {
  verificationStatus: VerificationStatus;
  source: SourceSummary | null;
  sourceUrl: string | null;
  sourceAccessedAt: string | null;
  sourceNote: string | null;
  verifiedBy: string | null;
  verifiedAt: Date | null;
}

export interface ProvenanceRow {
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  dataSourceId: string | null;
  sourceUrl: string | null;
  sourceAccessedAt: string | null;
  sourceNote: string | null;
}

export interface ProvenanceLookups {
  sources: Map<string, SourceSummary>;
  /** Tên hiển thị người duyệt (không trả email ra public). */
  verifiers: Map<string, string>;
}

/** Nạp nguồn và tên người duyệt cho nhiều dòng một lần (tránh N+1). */
export async function loadProvenanceLookups(
  db: DbExecutor,
  rows: readonly ProvenanceRow[],
): Promise<ProvenanceLookups> {
  const sourceIds = [...new Set(rows.map((r) => r.dataSourceId).filter((v): v is string => !!v))];
  const userIds = [...new Set(rows.map((r) => r.verifiedBy).filter((v): v is string => !!v))];
  const [sourceRows, userRows] = await Promise.all([
    sourceIds.length
      ? db
          .select({
            id: dataSources.id,
            name: dataSources.name,
            organization: dataSources.organization,
            url: dataSources.url,
            type: dataSources.sourceType,
            isSample: dataSources.isSample,
          })
          .from(dataSources)
          .where(inArray(dataSources.id, sourceIds))
      : [],
    userIds.length
      ? db
          .select({ id: users.id, fullName: users.fullName })
          .from(users)
          .where(inArray(users.id, userIds))
      : [],
  ]);
  return {
    sources: new Map(sourceRows.map((s) => [s.id, s])),
    verifiers: new Map(userRows.map((u) => [u.id, u.fullName])),
  };
}

export function toProvenance(row: ProvenanceRow, lookups: ProvenanceLookups): ProvenanceView {
  return {
    verificationStatus: row.verificationStatus,
    source: row.dataSourceId ? (lookups.sources.get(row.dataSourceId) ?? null) : null,
    sourceUrl: row.sourceUrl,
    sourceAccessedAt: row.sourceAccessedAt,
    sourceNote: row.sourceNote,
    verifiedBy: row.verifiedBy ? (lookups.verifiers.get(row.verifiedBy) ?? null) : null,
    verifiedAt: row.verifiedAt,
  };
}

/** Dữ liệu provenance từ input admin; mọi thay đổi nội dung → quay về PENDING (chỉ quy trình duyệt mới xác minh). */
export function provenanceFromInput(input: {
  dataSourceId?: string | null | undefined;
  sourceUrl?: string | null | undefined;
  sourceAccessedAt?: string | null | undefined;
  sourceNote?: string | null | undefined;
}) {
  return {
    dataSourceId: input.dataSourceId ?? null,
    sourceUrl: input.sourceUrl ?? null,
    sourceAccessedAt: input.sourceAccessedAt ?? null,
    sourceNote: input.sourceNote ?? null,
    verificationStatus: 'PENDING' as const,
    verifiedBy: null,
    verifiedAt: null,
  };
}

/** Chỉ lấy các key provenance có mặt trong input (PATCH). */
export interface ProvenancePatch {
  dataSourceId?: string | null;
  sourceUrl?: string | null;
  sourceAccessedAt?: string | null;
  sourceNote?: string | null;
}

export function pickProvenancePatch(input: {
  dataSourceId?: string | null | undefined;
  sourceUrl?: string | null | undefined;
  sourceAccessedAt?: string | null | undefined;
  sourceNote?: string | null | undefined;
}): ProvenancePatch {
  const patch: ProvenancePatch = {};
  if ('dataSourceId' in input) patch.dataSourceId = input.dataSourceId ?? null;
  if ('sourceUrl' in input) patch.sourceUrl = input.sourceUrl ?? null;
  if ('sourceAccessedAt' in input) patch.sourceAccessedAt = input.sourceAccessedAt ?? null;
  if ('sourceNote' in input) patch.sourceNote = input.sourceNote ?? null;
  return patch;
}
