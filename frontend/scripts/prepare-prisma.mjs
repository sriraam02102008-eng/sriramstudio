import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  isVercelEnvironment,
  resolveConfiguredDatabaseInfo,
} from "../src/lib/database-url.mjs";

const frontendDir = path.resolve(import.meta.dirname, "..");

function loadDotEnvIfNeeded() {
  const envPath = path.join(frontendDir, ".env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadDotEnvIfNeeded();

const dbInfo = resolveConfiguredDatabaseInfo(process.env);
const onVercel = isVercelEnvironment(process.env);
const isPostgres = dbInfo.kind === "postgres" || onVercel;

const schemaRel = isPostgres
  ? "prisma/schema.postgres.prisma"
  : "prisma/schema.sqlite.prisma";

const prismaCli = path.join(
  frontendDir,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "prisma.cmd" : "prisma"
);

function runPrisma(args, envOverrides = {}) {
  console.log(`[prepare-prisma] ${isPostgres ? "PostgreSQL" : "SQLite"} -> prisma ${args.join(" ")}`);
  const childEnv = { ...process.env, ...envOverrides };
  if (process.platform === "win32") {
    execFileSync("cmd.exe", ["/c", prismaCli, ...args], {
      cwd: frontendDir,
      stdio: "inherit",
      env: childEnv,
    });
  } else {
    execFileSync(prismaCli, args, {
      cwd: frontendDir,
      stdio: "inherit",
      env: childEnv,
    });
  }
}

runPrisma(["generate", `--schema=${schemaRel}`]);

const args = new Set(process.argv.slice(2));
const shouldPush =
  (args.has("--push") && (dbInfo.kind === "postgres" || dbInfo.kind === "file")) ||
  (args.has("--push-if-postgres") && isPostgres && dbInfo.kind === "postgres");

if (shouldPush) {
  runPrisma(["db", "push", `--schema=${schemaRel}`, "--skip-generate"], {
    DATABASE_URL: dbInfo.url,
  });
} else if (args.has("--push-if-postgres") && onVercel && dbInfo.kind !== "postgres") {
  console.warn(
    `[prepare-prisma] Skipping prisma db push on Vercel because DATABASE_URL format is "${dbInfo.kind}" instead of postgresql://.`
  );
}
