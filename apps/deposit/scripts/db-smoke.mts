import { sql } from "drizzle-orm";
import { getDb } from "../src/db/client.ts";

const result = await getDb().execute(sql`select version()`);
const version = result.rows[0]?.version ?? "unknown";
console.log(`Postgres connected: ${version}`);

const seq = await getDb().execute(sql`select last_value, is_called from inquest_case_no`);
console.log(
  `case sequence present: last_value=${seq.rows[0]?.last_value ?? "missing"}, is_called=${seq.rows[0]?.is_called ?? "missing"}`,
);
