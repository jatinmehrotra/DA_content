// The ONLY file that knows which database it talks to.
// Manual Mode: your own RDS PostgreSQL instance (you created it, you patch it, you size it).
// Easy Mode:   Amplify's managed PostgreSQL (Amplify sets AMPLIFY_BACKEND_* variables on every deploy).
import pg from "pg";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const MODE =
  process.env.AMPLIFY_BACKEND_BRANCH_ARN || process.env.AMPLIFY_BACKEND_URL ? "easy" : "manual";

let poolPromise;

async function createPool() {
  if (MODE === "easy") {
    // Amplify Gen 3: db-js hands back a short-lived, IAM-based login. No password anywhere.
    const { createDatabaseConnector } = await import("@aws-amplifygen3/db-js");
    const db = createDatabaseConnector();
    return new pg.Pool({ ...(await db.pgConfig()), max: 5 });
  }

  // EC2 + RDS: connection details come from /etc/lostfound.env (written by the CDK user data)
  return new pg.Pool({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    ssl: process.env.PGSSLROOTCERT
      ? { ca: fs.readFileSync(process.env.PGSSLROOTCERT, "utf8") }
      : { rejectUnauthorized: false },
    max: 5,
  });
}

function getPool() {
  if (!poolPromise) poolPromise = createPool();
  return poolPromise;
}

export async function query(text, params) {
  const pool = await getPool();
  return pool.query(text, params);
}

// Manual Mode only: run the same SQL file Amplify runs as a migration.
// The file is idempotent, so running it on every start is safe.
export async function initSchema() {
  const dir = path.join(__dirname, "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    await query(fs.readFileSync(path.join(dir, f), "utf8"));
    console.log(`schema: applied ${f}`);
  }
}
