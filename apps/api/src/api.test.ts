import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadEnv } from './env';
import {
  parsePagination,
  projectCreateSchema,
  projectUpdateSchema,
} from './validation';

const validEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'development',
  PORT: '4000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/repopulse',
  JWT_SECRET: 'a'.repeat(40),
  WEB_ORIGIN: 'http://localhost:5174,http://localhost:3000',
  ALLOW_REGISTRATION: 'true',
};

describe('loadEnv', () => {
  it('parses valid environment variables', () => {
    const env = loadEnv(validEnv);
    assert.equal(env.port, 4000);
    assert.equal(env.allowRegistration, true);
    assert.deepEqual(env.webOrigins, [
      'http://localhost:5174',
      'http://localhost:3000',
    ]);
  });

  it('throws when MONGODB_URI is missing', () => {
    assert.throws(() => loadEnv({ ...validEnv, MONGODB_URI: '' }));
  });

  it('throws when JWT_SECRET is too short', () => {
    assert.throws(() => loadEnv({ ...validEnv, JWT_SECRET: 'short' }));
  });

  it('rejects placeholder JWT_SECRET in production', () => {
    assert.throws(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: 'production',
        JWT_SECRET: 'replace-this-with-a-long-random-secret-value',
      })
    );
  });

  it('parses ALLOW_REGISTRATION=false', () => {
    const env = loadEnv({ ...validEnv, ALLOW_REGISTRATION: 'false' });
    assert.equal(env.allowRegistration, false);
  });
});

describe('project validation', () => {
  const baseProject = {
    name: 'RepoPulse',
    creator: 'Alex',
    githubUrl: 'https://github.com/example/repopulse',
    startDate: '2026-01-01',
    endDate: '2026-02-01',
    status: 'Planning' as const,
  };

  it('accepts a valid project', () => {
    assert.equal(projectCreateSchema.safeParse(baseProject).success, true);
  });

  it('rejects invalid dates', () => {
    const res = projectCreateSchema.safeParse({
      ...baseProject,
      startDate: 'not-a-date',
    });
    assert.equal(res.success, false);
  });

  it('rejects endDate before startDate', () => {
    const res = projectCreateSchema.safeParse({
      ...baseProject,
      startDate: '2026-03-01',
      endDate: '2026-02-01',
    });
    assert.equal(res.success, false);
  });

  it('allows partial updates when valid', () => {
    assert.equal(
      projectUpdateSchema.safeParse({ status: 'In Progress' }).success,
      true
    );
  });
});

describe('parsePagination', () => {
  it('disables pagination when no params are provided', () => {
    const p = parsePagination({});
    assert.equal(p.enabled, false);
    assert.equal(p.page, 1);
    assert.equal(p.limit, 20);
  });

  it('calculates skip for valid page and limit', () => {
    const p = parsePagination({ page: '3', limit: '10' });
    assert.equal(p.enabled, true);
    assert.equal(p.page, 3);
    assert.equal(p.limit, 10);
    assert.equal(p.skip, 20);
  });

  it('rejects limit above 100', () => {
    assert.throws(() => parsePagination({ page: '1', limit: '150' }));
  });
});

describe('Asia/Kolkata weekly grouping boundaries', () => {
  const IST_MS = 5.5 * 60 * 60 * 1000;
  const toIstYmd = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
  const mondayOf = (iso: string) => {
    const d = new Date(iso);
    const istYmd = toIstYmd(d);
    const start = new Date(`${istYmd}T00:00:00+05:30`);
    const day = new Date(start.getTime() + IST_MS).getUTCDay();
    start.setTime(start.getTime() + (day === 0 ? -6 : 1 - day) * 86400000);
    return toIstYmd(start);
  };

  it('groups Dec 15, 16, 17, 18 into week of 2026-12-14', () => {
    assert.equal(mondayOf('2026-12-15T05:05:00+05:30'), '2026-12-14');
    assert.equal(mondayOf('2026-12-16T10:26:00+05:30'), '2026-12-14');
    assert.equal(mondayOf('2026-12-17T14:08:00+05:30'), '2026-12-14');
    assert.equal(mondayOf('2026-12-18T00:05:00+05:30'), '2026-12-14');
  });

  it('groups Dec 24 into week of 2026-12-21', () => {
    assert.equal(mondayOf('2026-12-24T17:34:00+05:30'), '2026-12-21');
  });

  it('groups Dec 28 and Jan 1 into week of 2026-12-28', () => {
    assert.equal(mondayOf('2026-12-28T00:00:00+05:30'), '2026-12-28');
    assert.equal(mondayOf('2027-01-01T12:00:00+05:30'), '2026-12-28');
  });
});

import { getSaturdayWeekStart, toIstYmd } from './weekly';

describe('getSaturdayWeekStart (Asia/Kolkata Sat-Fri)', () => {
  it('handles Saturday and Friday boundaries', () => {
    assert.equal(toIstYmd(getSaturdayWeekStart(new Date('2026-12-12T00:00:00+05:30'))), '2026-12-12');
    assert.equal(toIstYmd(getSaturdayWeekStart(new Date('2026-12-18T23:59:59+05:30'))), '2026-12-12');
  });

  it('handles December to January year transition', () => {
    assert.equal(toIstYmd(getSaturdayWeekStart(new Date('2026-12-26T00:00:00+05:30'))), '2026-12-26');
    assert.equal(toIstYmd(getSaturdayWeekStart(new Date('2027-01-01T23:59:59+05:30'))), '2026-12-26');
    assert.equal(toIstYmd(getSaturdayWeekStart(new Date('2027-01-02T00:00:00+05:30'))), '2027-01-02');
  });

  it('handles leap year Feb 29', () => {
    assert.equal(toIstYmd(getSaturdayWeekStart(new Date('2028-02-29T10:00:00+05:30'))), '2028-02-26');
  });
});
