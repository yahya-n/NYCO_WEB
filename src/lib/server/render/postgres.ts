import pg from 'pg';
import type { Database, DatabaseResult, Statement } from '../database';

type Schema = 'nyco_web' | 'nyco_dispositions' | 'nyco_web_restore';

// Application statements are fixed SQL with bound values. This translates the few
// SQLite-specific expressions that cannot be shared by the two runtime databases.
function postgresQuery(sql: string, bindings: unknown[], changes: number) {
  let parameter = 0;
  const values = [...bindings];
  const translated = sql
    .replaceAll("unixepoch('subsec') * 1000", '(EXTRACT(EPOCH FROM clock_timestamp()) * 1000)')
    .replaceAll("strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", `to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)
    .replaceAll('FROM sqlite_schema', 'FROM (SELECT tablename AS name FROM pg_catalog.pg_tables WHERE schemaname = current_schema()) AS tables')
    .replace(/\bAS ([a-z][a-zA-Z]*[A-Z][a-zA-Z]*)\b/g, 'AS "$1"')
    .replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|\?(\d*)|\bchanges\(\)|\bwindow\b/g, (match, number: string | undefined, offset: number, source: string) => {
      if (match === 'changes()') return String(changes);
      if (match === 'window') return '"window"';
      if (number === undefined) return match;
      parameter = number ? Math.max(parameter, Number(number)) : parameter + 1;
      const name = `$${number || parameter}`;
      return /^\s+IS\s+NULL\b/.test(source.slice(offset + match.length)) ? `${name}::text` : name;
    });
  if (parameter !== values.length) throw new Error('Database parameter count does not match');
  return { text: translated, values };
}

function toResult<T>(result: pg.QueryResult): DatabaseResult<T> {
  const rows = result.rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [
    key, typeof value === 'boolean' ? Number(value) : value,
  ]))) as T[];
  return { results: rows, meta: { changes: result.command === 'SELECT' ? 0 : result.rowCount ?? 0 } };
}

class PostgresStatement implements Statement {
  readonly database: PostgresDatabase;
  readonly sql: string;
  readonly bindings: unknown[];

  constructor(database: PostgresDatabase, sql: string, bindings: unknown[] = []) {
    this.database = database;
    this.sql = sql;
    this.bindings = bindings;
  }

  bind(...bindings: unknown[]) {
    return new PostgresStatement(this.database, this.sql, bindings);
  }

  async first<T>(): Promise<T | null> {
    const { results } = await this.all<T>();
    return results[0] ?? null;
  }

  async all<T>(): Promise<DatabaseResult<T>> {
    const [result] = await this.database.batch<T>([this]);
    return result;
  }

  async run(): Promise<DatabaseResult> {
    const [result] = await this.database.batch([this]);
    return result;
  }
}

export class PostgresDatabase implements Database {
  private readonly pool;
  private readonly schema: Schema;

  constructor(connectionString: string, schema: Schema, ca?: string) {
    this.schema = schema;
    this.pool = new pg.Pool({
      connectionString,
      max: 4,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 20000,
      ssl: { ca, rejectUnauthorized: true },
      types: {
        getTypeParser: (oid: number, format?: 'text' | 'binary') => oid === 20 && format !== 'binary'
          ? (value: string) => {
              const number = Number(value);
              if (!Number.isSafeInteger(number)) throw new Error('Database integer is out of range');
              return number;
            }
          : pg.types.getTypeParser(oid, format),
      },
    });
    this.pool.on('error', () => console.warn('NYCO lost an idle database connection.'));
  }

  prepare(sql: string): Statement {
    return new PostgresStatement(this, sql);
  }

  async batch<T>(statements: Statement[]): Promise<DatabaseResult<T>[]> {
    const queries = statements.map(statement => {
      if (!(statement instanceof PostgresStatement) || statement.database !== this) throw new Error('Wrong database for statement');
      return statement;
    });
    const writing = queries.some(({ sql }) => !/^\s*SELECT\b/i.test(sql));
    const client = await this.pool.connect();
    let discard = false;
    try {
      await client.query(writing ? 'BEGIN' : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      await client.query(`SET LOCAL search_path TO ${this.schema}, pg_catalog`);
      await client.query("SET LOCAL statement_timeout TO '8s'");
      // D1 serializes mutations. Preserve the same release, capture, and outbox ordering.
      if (writing) await client.query('SELECT pg_advisory_xact_lock(872109, hashtext($1))', [this.schema]);
      const results = [];
      let changes = 0;
      for (const { sql, bindings } of queries) {
        const response = await client.query(postgresQuery(sql, bindings, changes));
        const result = toResult<T>(response);
        if (response.command !== 'SELECT') changes = result.meta.changes;
        results.push(result);
      }
      await client.query('COMMIT');
      return results;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { discard = true; }
      throw error;
    } finally {
      client.release(discard);
    }
  }

  async close() {
    await this.pool.end();
  }
}
