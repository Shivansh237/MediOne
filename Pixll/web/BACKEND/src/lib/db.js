import pg from 'pg';

const { Pool, types } = pg;

// NUMERIC columns (dose and stock quantities) come back as JS numbers.
types.setTypeParser(1700, (value) => (value === null ? null : Number(value)));
// DATE columns stay as 'YYYY-MM-DD' strings so they never shift timezone.
types.setTypeParser(1082, (value) => value);

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.DATABASE_POOL_MAX || 10),
});

pool.on('error', (error) => {
  console.error('Unexpected database pool error:', error.message);
});

export function query(text, params) {
  return pool.query(text, params);
}

// Runs fn(client) inside BEGIN/COMMIT; rolls back on any error.
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
