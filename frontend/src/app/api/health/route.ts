import { NextResponse } from "next/server";
import { isPostgresDatabase, prisma } from "@/lib/prisma";
import { checkPythonHealth } from "@/lib/python-client";

export async function GET() {
  let dbOnline = false;
  let dbError: string | undefined;
  const provider = isPostgresDatabase() ? "postgresql" : "sqlite";

  try {
    await prisma.studioSettings.findFirst({ select: { id: true } });
    dbOnline = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database connection failed";
  }

  const ai = await checkPythonHealth();

  return NextResponse.json({
    ok: dbOnline && ai.online,
    database: { online: dbOnline, provider, error: dbError },
    aiEngine: ai,
  });
}
