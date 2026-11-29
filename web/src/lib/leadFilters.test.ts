import { describe, expect, it } from 'vitest';
import { dayEndExclusive, dayStart, filtersFromParams, filtersToParams, searchClause } from './leadFilters';

describe('lead filters', () => {
  it('round-trips through the URL', () => {
    const f = filtersFromParams(new URLSearchParams('view=stale&source=web&q=pepe'));
    expect(f.view).toBe('stale');
    expect(filtersToParams(f).toString()).toBe('view=stale&q=pepe&source=web');
  });
  it('defaults to open and ignores unknown views', () => {
    expect(filtersFromParams(new URLSearchParams('view=hack')).view).toBe('open');
    expect(filtersToParams(filtersFromParams(new URLSearchParams())).toString()).toBe('');
  });
  it('builds Montevideo day ranges', () => {
    expect(dayStart('2026-11-30')).toBe('2026-11-30T00:00:00-03:00');
    expect(dayEndExclusive('2026-11-30')).toBe('2026-12-01T00:00:00-03:00');
    expect(dayEndExclusive('2026-12-31')).toBe('2027-01-01T00:00:00-03:00');
  });
  it('detects phone searches and drops the leading 0', () => {
    expect(searchClause('099 123 456')).toEqual({ kind: 'phone', value: '99123456' });
    expect(searchClause('+598 99')).toEqual({ kind: 'phone', value: '59899' });
  });
  it('sanitizes text searches', () => {
    expect(searchClause('Ferretería (Pepe), SRL')).toEqual({ kind: 'text', value: 'Ferretería  Pepe   SRL' });
    expect(searchClause('   ')).toBeNull();
  });
});
