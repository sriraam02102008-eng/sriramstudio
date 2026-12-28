/**
 * Shared database URL normalization and safe format classification
 * used by both build scripts (scripts/prepare-prisma.mjs) and runtime (src/lib/prisma.ts).
 */

export function isVercelEnvironment(env = process.env) {
  return Boolean(env.VERCEL || env.VERCEL_ENV || env.VERCEL_URL);
}

/**
 * Unwraps common copy-paste wrappers (quotes, `DATABASE_URL=...`, `psql '...'`)
 * without modifying valid `postgresql://`, `postgres://`, or SQLite `file:` URLs.
 * Never logs or returns secret characters in `kind`.
 */
export function normalizeDatabaseUrl(rawValue) {
  const initial = typeof rawValue === "string" ? rawValue.trim() : "";
  if (!initial) {
    return { url: "", kind: "empty", wasNormalized: false };
  }

  let val = initial;

  for (let i = 0; i < 4; i += 1) {
    const prev = val;
    val = val.replace(
      /^(?:export\s+)?(?:DATABASE_URL|POSTGRES_URL|POSTGRES_PRISMA_URL|NEON_DATABASE_URL)\s*=\s*/i,
      ""
    ).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2) ||
      (val.startsWith("`") && val.endsWith("`") && val.length >= 2)
    ) {
      val = val.slice(1, -1).trim();
    }
    if (/^psql\b/i.test(val)) {
      val = val.replace(/^psql\s+/i, "").trim();
    }
    if (val === prev) break;
  }

  if (!/^postgres(?:ql)?:\/\//i.test(val) && !val.startsWith("file:")) {
    const embedded = val.match(/postgres(?:ql)?:\/\/[^\s"'`;]+/i);
    if (embedded) {
      val = embedded[0];
    }
  }

  if (/^postgresql:\/\//i.test(val)) {
    val = `postgresql://${val.slice("postgresql://".length)}`;
  } else if (/^postgres:\/\//i.test(val)) {
    val = `postgres://${val.slice("postgres://".length)}`;
  }

  let kind = "other_invalid";
  if (!val) {
    kind = "empty";
  } else if (val.startsWith("postgresql://") || val.startsWith("postgres://")) {
    kind = "postgres";
  } else if (val.startsWith("file:")) {
    kind = "file";
  } else if (/^prisma(?:\+postgres)?:\/\//i.test(val)) {
    kind = "prisma_accelerate";
  } else if (/^https?:\/\//i.test(val)) {
    kind = "http_url";
  } else if (!val.includes("://")) {
    kind = "missing_scheme";
  }

  return {
    url: val,
    kind,
    wasNormalized: val !== initial,
  };
}

export function resolveConfiguredDatabaseInfo(env = process.env) {
  const candidates = [
    env.DATABASE_URL,
    env.POSTGRES_PRISMA_URL,
    env.POSTGRES_URL,
    env.NEON_DATABASE_URL,
  ];
  for (const candidate of candidates) {
    const info = normalizeDatabaseUrl(candidate);
    if (info.kind !== "empty") {
      return info;
    }
  }
  return { url: "", kind: "empty", wasNormalized: false };
}
