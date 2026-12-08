/** Small comparison helpers so routes can sort store arrays the way the old SQL ORDER BY did. */
export const cmp = (a: string | number, b: string | number): number => (a < b ? -1 : a > b ? 1 : 0);

export function byKeys<T>(...keys: Array<(row: T) => string | number>) {
  return (a: T, b: T): number => {
    for (const key of keys) {
      const c = cmp(key(a), key(b));
      if (c !== 0) return c;
    }
    return 0;
  };
}
