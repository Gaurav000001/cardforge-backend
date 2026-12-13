export interface PaginationInput {
  page: number;
  limit: number;
}

export interface PaginationQuery {
  skip: number;
  take: number;
}

export function toPrismaPagination({
  page,
  limit,
}: PaginationInput): PaginationQuery {
  return {
    skip: (page - 1) * limit,
    take: limit,
  };
}
