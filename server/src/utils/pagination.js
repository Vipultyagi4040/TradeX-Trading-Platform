/**
 * Escapes all RegExp metacharacters in user search text to prevent ReDoS and regex injection.
 * @param {string} value
 * @returns {string}
 */
export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalizes pagination parameters (`page >= 1`, `1 <= limit <= 100`, default `20`).
 * @param {{ page?: number, limit?: number }} [query]
 * @returns {{ page: number, limit: number, skip: number }}
 */
export function parsePagination(query = {}) {
  const page = Number.isInteger(query.page) && query.page >= 1 ? query.page : 1;
  const rawLimit = Number.isInteger(query.limit) && query.limit >= 1 ? query.limit : 20;
  const limit = Math.min(rawLimit, 100);
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

/**
 * Builds standard Section 18 pagination metadata.
 * @param {{ page: number, limit: number, total: number }} params
 * @returns {{ page: number, limit: number, total: number, totalPages: number }}
 */
export function buildPaginationMeta({ page, limit, total }) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
