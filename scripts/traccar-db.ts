/**
 * Prepares the `geocar` database so Traccar stores its data there, isolated from GeoCar:
 * its own login role `traccar` and its own schema `traccar` (GeoCar stays in `public`).
 * Traccar's Liquibase creates its tc_* tables inside that schema on first start.
 *
 *   npm run traccar:db
 *
 * Idempotent: running it again only updates the role's password.
 * Needs DATABASE_URL with a user allowed to create roles (locally, `postgres`).
 */
import 'dotenv/config';
import pg from 'pg';
import { getPool, closePool } from '../server/db/pool.ts';

const ROLE = 'traccar';
const SCHEMA = 'traccar';

async function main() {
  const password = process.env.TRACCAR_DB_PASSWORD;
  if (!password) {
    console.error('TRACCAR_DB_PASSWORD no está definido en .env.');
    console.error('Genera una clave y agrégala a .env:');
    console.error('  node -e "console.log(require(\'crypto\').randomBytes(24).toString(\'hex\'))"');
    process.exitCode = 1;
    return;
  }

  const role = pg.escapeIdentifier(ROLE);
  const schema = pg.escapeIdentifier(SCHEMA);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [ROLE]);
    // CREATE/ALTER ROLE cannot take bind parameters: the password goes as an escaped literal.
    const pw = pg.escapeLiteral(password);
    await client.query(rowCount ? `ALTER ROLE ${role} LOGIN PASSWORD ${pw}` : `CREATE ROLE ${role} LOGIN PASSWORD ${pw}`);
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${schema} AUTHORIZATION ${role}`);
    // Unqualified CREATE TABLE from Liquibase lands in the traccar schema; no JDBC URL parameter needed.
    await client.query(`ALTER ROLE ${role} SET search_path = ${schema}`);
    // Traccar must not create objects in, nor read, GeoCar's schema.
    await client.query(`REVOKE CREATE ON SCHEMA public FROM ${role}`);
    await client.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role}`);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  console.log(`[db] Listo: rol "${ROLE}" y esquema "${SCHEMA}" en la base de DATABASE_URL.`);
  console.log('Siguiente paso: npm run traccar:config y pega el bloque en traccar.xml.');
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
