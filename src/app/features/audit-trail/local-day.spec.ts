import { endOfLocalDay, startOfLocalDay } from './local-day';

describe('local day', () => {
  it('DEP-BR-123 the start of 2024-05-02 for a user two hours ahead of UTC is 22:00 UTC the day before', () => {
    expect(startOfLocalDay('2024-05-02', '+0200')).toBe('2024-05-01T22:00:00.000Z');
  });

  it('DEP-BR-123 the end of 2024-05-03 for a user two hours ahead of UTC is 21:59:59.999 UTC the same day', () => {
    expect(endOfLocalDay('2024-05-03', '+0200')).toBe('2024-05-03T21:59:59.999Z');
  });

  it('DEP-BR-123 a user behind UTC starts the day later than UTC', () => {
    expect(startOfLocalDay('2024-05-02', '-0530')).toBe('2024-05-02T05:30:00.000Z');
  });

  it('DEP-BR-123 the zone UTC leaves the day as it is', () => {
    expect(startOfLocalDay('2024-05-01', 'UTC')).toBe('2024-05-01T00:00:00.000Z');
    expect(endOfLocalDay('2024-05-31', 'UTC')).toBe('2024-05-31T23:59:59.999Z');
  });

  it('DEP-BR-123 without a fixed zone the day is the browser local day', () => {
    expect(startOfLocalDay('2024-05-02')).toBe(new Date(2024, 4, 2, 0, 0, 0, 0).toISOString());
    expect(endOfLocalDay('2024-05-02')).toBe(new Date(2024, 4, 2, 23, 59, 59, 999).toISOString());
  });
});
