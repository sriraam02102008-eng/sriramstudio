import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkPythonHealth } from "@/lib/python-client";

export async function GET() {
  let dbOnline = false;
  let dbError: string | undefined;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOnline = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database connection failed";
  }

  const ai = await checkPythonHealth();

  return NextResponse.json({
    ok: dbOnline && ai.online,
    database: { online: dbOnline, error: dbError },
    aiEngine: ai,
  });
}
