import type { PaginationQueryDto } from '../dto/pagination.dto';

export interface PrismaPagination {
  skip: number;
  take: number;
  orderBy?: Record<string, 'asc' | 'desc'>;
  page: number;
  limit: number;
  search?: string;
  filters?: Record<string, unknown>;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export function buildPrismaPagination(
  query: PaginationQueryDto = {},
): PrismaPagination {
  const page = query.page && query.page > 0 ? query.page : 1;
  const limit =
    query.limit && query.limit > 0 ? Math.min(query.limit, 100) : 20;
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

  return {
    skip: (page - 1) * limit,
    take: limit,
    orderBy: query.sortBy
      ? { [query.sortBy]: sortOrder }
      : { createdAt: 'desc' },
    page,
    limit,
    search: query.search,
    filters: query.filters,
  };
}

export function buildPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<T> {
  const safeLimit = limit > 0 ? limit : 20;
  const safePage = page > 0 ? page : 1;
  const totalPages = safeLimit > 0 ? Math.ceil(total / safeLimit) : 0;

  return {
    items,
    meta: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages,
      hasNextPage: safePage * safeLimit < total,
      hasPreviousPage: safePage > 1,
    },
  };
}
