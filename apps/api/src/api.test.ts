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
