export interface PageSlice<T> {
  items: T[];
  page: number;
  pages: number;
  total: number;
  size: number;
}

export function matchesQuery(haystack: string, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase('es');
  return !needle || haystack.toLocaleLowerCase('es').includes(needle);
}

export function paginate<T>(items: readonly T[], page: number, size: number): PageSlice<T> {
  const safeSize = Math.max(1, size);
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / safeSize));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * safeSize;
  return { items: items.slice(start, start + safeSize), page: current, pages, total, size: safeSize };
}

export function daysUntil(closesAt: number | null | undefined, now = Date.now()): number | null {
  if (closesAt == null) return null;
  return Math.max(0, Math.ceil((closesAt - now) / 86_400_000));
}
