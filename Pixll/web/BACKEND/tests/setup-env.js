// Tests run against a separate database that is wiped before each file.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/medione_test';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-hs256';
process.env.NODE_ENV = 'test';
