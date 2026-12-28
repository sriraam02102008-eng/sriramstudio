export type DatabaseUrlKind =
  | "empty"
  | "postgres"
  | "file"
  | "prisma_accelerate"
  | "http_url"
  | "missing_scheme"
  | "other_invalid";

export interface NormalizedDatabaseUrl {
  url: string;
  kind: DatabaseUrlKind;
  wasNormalized: boolean;
}

export function isVercelEnvironment(
  env?: Record<string, string | undefined>
): boolean;

export function normalizeDatabaseUrl(
  rawValue: string | undefined | null
): NormalizedDatabaseUrl;

export function resolveConfiguredDatabaseInfo(
  env?: Record<string, string | undefined>
): NormalizedDatabaseUrl;
