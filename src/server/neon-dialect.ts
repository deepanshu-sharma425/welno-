import { neon } from '@neondatabase/serverless';
import { PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler, type Dialect } from 'kysely';

/** Lets Better Auth use Neon over HTTP, which works on any host and holds no connection open. */
export const neonDialect = (url: string): Dialect => {
  const sql = neon(url, { fullResults: true });
  const connection = {
    async executeQuery<R>({ sql: text, parameters }: { sql: string; parameters: readonly unknown[] }) {
      const result = await sql.query(text, [...parameters]);
      return { rows: result.rows as R[], numAffectedRows: BigInt(result.rowCount ?? 0) };
    },
    async *streamQuery(): AsyncGenerator<never> {
      throw new Error('Streaming is not supported over HTTP');
    },
  };
  const noTransactions = async () => {
    throw new Error('Transactions are not supported over HTTP');
  };
  return {
    createAdapter: () => new PostgresAdapter(),
    createIntrospector: (db) => new PostgresIntrospector(db),
    createQueryCompiler: () => new PostgresQueryCompiler(),
    createDriver: () => ({
      init: async () => {}, destroy: async () => {}, releaseConnection: async () => {},
      acquireConnection: async () => connection,
      beginTransaction: noTransactions, commitTransaction: noTransactions, rollbackTransaction: noTransactions,
    }),
  };
};
