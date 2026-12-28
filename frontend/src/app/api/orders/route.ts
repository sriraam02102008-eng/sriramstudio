import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const OrderCreateSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required.").max(120),
  customerPhone: z.string().trim().min(6, "Valid customer phone is required.").max(24),
  orderDate: z.string().optional(),
  printType: z.string().trim().min(1).max(80),
  printSize: z.string().trim().min(1).max(60),
  copies: z.coerce.number().int().min(1).max(5000),
  pricePerCopy: z.coerce.number().min(0).max(100000),
  advancePayment: z.coerce.number().min(0).max(1000000).default(0),
  paymentStatus: z.enum(["PAID", "PARTIALLY_PAID", "UNPAID"]).optional(),
  orderStatus: z.enum(["PENDING", "PROCESSING", "READY", "DELIVERED"]).default("PENDING"),
  notes: z.string().trim().max(500).optional().nullable(),
  photoJobId: z.string().optional().nullable(),
});

function derivePaymentStatus(total: number, advance: number, explicit?: string) {
  if (explicit === "PAID" || explicit === "PARTIALLY_PAID" || explicit === "UNPAID") {
    return explicit;
  }
  if (total > 0 && advance >= total) return "PAID";
  if (advance > 0 && advance < total) return "PARTIALLY_PAID";
  return "UNPAID";
}

export async function GET(req: NextRequest) {
  try {
    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    const paymentStatus = (req.nextUrl.searchParams.get("paymentStatus") || "").trim();
    const orderStatus = (req.nextUrl.searchParams.get("orderStatus") || "").trim();
    const from = req.nextUrl.searchParams.get("from");
    const to = req.nextUrl.searchParams.get("to");
    const sortBy = req.nextUrl.searchParams.get("sort") || "date_desc";

    const where: Record<string, unknown> = {};
    if (q) {
      where.OR = [
        { customerName: { contains: q } },
        { customerPhone: { contains: q } },
        { orderNumber: { contains: q } },
        { printType: { contains: q } },
      ];
    }
    if (paymentStatus && paymentStatus !== "ALL") where.paymentStatus = paymentStatus;
    if (orderStatus && orderStatus !== "ALL") where.orderStatus = orderStatus;
    if (from || to) {
      const range: Record<string, Date> = {};
      if (from) range.gte = new Date(from + "T00:00:00");
      if (to) range.lte = new Date(to + "T23:59:59.999");
      where.orderDate = range;
    }

    const orderBy =
      sortBy === "amount_desc"
        ? { totalAmount: "desc" as const }
        : sortBy === "amount_asc"
        ? { totalAmount: "asc" as const }
        : sortBy === "date_asc"
        ? { orderDate: "asc" as const }
        : { orderDate: "desc" as const };

    const [orders, allSummaryOrders] = await Promise.all([
      prisma.printOrder.findMany({ where, orderBy }),
      prisma.printOrder.findMany({
        select: { totalAmount: true, remainingBalance: true, orderStatus: true, paymentStatus: true },
      }),
    ]);

    const totalSales = allSummaryOrders.reduce((acc, o) => acc + (o.totalAmount || 0), 0);
    const pendingPayments = allSummaryOrders.reduce(
      (acc, o) => acc + Math.max(0, o.remainingBalance || 0),
      0
    );
    const completedOrders = allSummaryOrders.filter((o) => o.orderStatus === "DELIVERED").length;

    return NextResponse.json({
      orders,
      summary: {
        totalOrders: allSummaryOrders.length,
        totalSales,
        pendingPayments,
        completedOrders,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load print orders." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = OrderCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order fields." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const totalAmount = Number((data.copies * data.pricePerCopy).toFixed(2));
    const advancePayment = Math.min(totalAmount, Number(data.advancePayment.toFixed(2)));
    const remainingBalance = Number(Math.max(0, totalAmount - advancePayment).toFixed(2));
    const paymentStatus = derivePaymentStatus(totalAmount, advancePayment, data.paymentStatus);

    const customer = await prisma.customer.upsert({
      where: { phone: data.customerPhone },
      update: { name: data.customerName },
      create: { name: data.customerName, phone: data.customerPhone },
    });

    const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, "");
    const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
    const orderNumber = `SR-${stamp}-${suffix}`;

    const order = await prisma.printOrder.create({
      data: {
        orderNumber,
        customerId: customer.id,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        orderDate: data.orderDate ? new Date(data.orderDate) : new Date(),
        printType: data.printType,
        printSize: data.printSize,
        copies: data.copies,
        pricePerCopy: data.pricePerCopy,
        totalAmount,
        advancePayment,
        remainingBalance,
        paymentStatus,
        orderStatus: data.orderStatus,
        notes: data.notes || null,
        photoJobId: data.photoJobId || null,
      },
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create order." },
      { status: 500 }
    );
  }
}
