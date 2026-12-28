import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function startOfWeek(d: Date): Date {
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  const copy = startOfDay(d);
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
}

function startOfYear(d: Date): Date {
  return new Date(d.getFullYear(), 0, 1, 0, 0, 0, 0);
}

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function GET(req: NextRequest) {
  try {
    const fromParam = req.nextUrl.searchParams.get("from");
    const toParam = req.nextUrl.searchParams.get("to");

    const now = new Date();
    const todayStart = startOfDay(now);
    const weekStart = startOfWeek(now);
    const monthStart = startOfMonth(now);
    const yearStart = startOfYear(now);

    const whereCompleted: {
      status: string;
      createdAt?: { gte?: Date; lte?: Date };
    } = { status: "COMPLETED" };

    if (fromParam || toParam) {
      whereCompleted.createdAt = {};
      if (fromParam) whereCompleted.createdAt.gte = new Date(fromParam + "T00:00:00");
      if (toParam) whereCompleted.createdAt.lte = new Date(toParam + "T23:59:59.999");
    }

    const [allCompleted, filteredCompleted, totalCustomers, orders] = await Promise.all([
      prisma.photoJob.findMany({
        where: { status: "COMPLETED" },
        select: { id: true, serviceType: true, copies: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.photoJob.findMany({
        where: whereCompleted,
        select: { id: true, serviceType: true, copies: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.customer.count(),
      prisma.printOrder.findMany({
        select: { totalAmount: true, remainingBalance: true, paymentStatus: true, orderStatus: true },
      }),
    ]);

    const sumWindow = (since: Date) => {
      let jobs = 0;
      let photos = 0;
      let passportOriginal = 0;
      let passportWhite = 0;
      let multipleSheets = 0;
      let cleanup = 0;

      for (const j of allCompleted) {
        if (j.createdAt >= since) {
          jobs += 1;
          const qty = Math.max(1, j.copies || 1);
          photos += qty;
          if (j.serviceType === "PASSPORT_ORIGINAL") passportOriginal += qty;
          else if (j.serviceType === "PASSPORT_WHITE") passportWhite += qty;
          else if (j.serviceType === "MULTIPLE_SHEET") multipleSheets += qty;
          else if (j.serviceType === "PHOTO_CLEANUP") cleanup += qty;
        }
      }
      return { jobs, photos, passportOriginal, passportWhite, multipleSheets, cleanup };
    };

    const today = sumWindow(todayStart);
    const week = sumWindow(weekStart);
    const month = sumWindow(monthStart);
    const year = sumWindow(yearStart);
    const allTime = sumWindow(new Date(0));

    // Last 14 days daily trend
    const dailyMap = new Map<string, { date: string; label: string; photos: number; jobs: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(todayStart);
      d.setDate(d.getDate() - i);
      const k = dateKey(d);
      dailyMap.set(k, {
        date: k,
        label: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
        photos: 0,
        jobs: 0,
      });
    }
    for (const j of allCompleted) {
      const k = dateKey(j.createdAt);
      const bucket = dailyMap.get(k);
      if (bucket) {
        bucket.jobs += 1;
        bucket.photos += Math.max(1, j.copies || 1);
      }
    }

    // Monthly comparison across current year (Jan-Dec)
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthlySeries = monthNames.map((name, idx) => ({
      month: name,
      monthIndex: idx,
      photos: 0,
      jobs: 0,
      passport: 0,
      whiteBg: 0,
    }));
    for (const j of allCompleted) {
      if (j.createdAt.getFullYear() === now.getFullYear()) {
        const m = j.createdAt.getMonth();
        const qty = Math.max(1, j.copies || 1);
        monthlySeries[m].jobs += 1;
        monthlySeries[m].photos += qty;
        if (j.serviceType === "PASSPORT_ORIGINAL") monthlySeries[m].passport += qty;
        if (j.serviceType === "PASSPORT_WHITE") monthlySeries[m].whiteBg += qty;
      }
    }

    // Yearly totals grouped across years present
    const yearlyMap = new Map<number, { year: string; photos: number; jobs: number }>();
    yearlyMap.set(now.getFullYear(), { year: String(now.getFullYear()), photos: 0, jobs: 0 });
    for (const j of allCompleted) {
      const y = j.createdAt.getFullYear();
      const entry = yearlyMap.get(y) || { year: String(y), photos: 0, jobs: 0 };
      entry.jobs += 1;
      entry.photos += Math.max(1, j.copies || 1);
      yearlyMap.set(y, entry);
    }

    const totalOrders = orders.length;
    const totalSales = orders.reduce((acc, o) => acc + (o.totalAmount || 0), 0);
    const pendingPayments = orders.reduce((acc, o) => acc + Math.max(0, o.remainingBalance || 0), 0);
    const completedOrders = orders.filter((o) => o.orderStatus === "DELIVERED" || o.orderStatus === "READY").length;

    const filteredPhotos = filteredCompleted.reduce((acc, j) => acc + Math.max(1, j.copies || 1), 0);

    return NextResponse.json({
      today,
      week,
      month,
      year,
      allTime,
      filtered: {
        jobs: filteredCompleted.length,
        photos: filteredPhotos,
      },
      business: {
        totalCustomers,
        totalOrders,
        completedOrders,
        totalSales,
        pendingPayments,
      },
      dailySeries: Array.from(dailyMap.values()),
      monthlySeries,
      yearlySeries: Array.from(yearlyMap.values()).sort((a, b) => Number(a.year) - Number(b.year)),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load statistics." },
      { status: 500 }
    );
  }
}
