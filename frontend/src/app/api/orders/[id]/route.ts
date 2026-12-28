import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const OrderUpdateSchema = z.object({
  customerName: z.string().trim().min(1).max(120).optional(),
  customerPhone: z.string().trim().min(6).max(24).optional(),
  orderDate: z.string().optional(),
  printType: z.string().trim().min(1).max(80).optional(),
  printSize: z.string().trim().min(1).max(60).optional(),
  copies: z.coerce.number().int().min(1).max(5000).optional(),
  pricePerCopy: z.coerce.number().min(0).max(100000).optional(),
  advancePayment: z.coerce.number().min(0).max(1000000).optional(),
  paymentStatus: z.enum(["PAID", "PARTIALLY_PAID", "UNPAID"]).optional(),
  orderStatus: z.enum(["PENDING", "PROCESSING", "READY", "DELIVERED"]).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await prisma.printOrder.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Print order not found." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = OrderUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order update." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const copies = d.copies ?? existing.copies;
    const pricePerCopy = d.pricePerCopy ?? existing.pricePerCopy;
    const totalAmount = Number((copies * pricePerCopy).toFixed(2));
    let advancePayment = d.advancePayment ?? existing.advancePayment;
    if (d.paymentStatus === "PAID" && d.advancePayment === undefined) {
      advancePayment = totalAmount;
    }
    advancePayment = Math.min(totalAmount, Number(advancePayment.toFixed(2)));
    const remainingBalance = Number(Math.max(0, totalAmount - advancePayment).toFixed(2));
    const paymentStatus =
      d.paymentStatus ??
      (totalAmount > 0 && advancePayment >= totalAmount
        ? "PAID"
        : advancePayment > 0
        ? "PARTIALLY_PAID"
        : "UNPAID");

    const updated = await prisma.printOrder.update({
      where: { id },
      data: {
        customerName: d.customerName ?? existing.customerName,
        customerPhone: d.customerPhone ?? existing.customerPhone,
        orderDate: d.orderDate ? new Date(d.orderDate) : existing.orderDate,
        printType: d.printType ?? existing.printType,
        printSize: d.printSize ?? existing.printSize,
        copies,
        pricePerCopy,
        totalAmount,
        advancePayment,
        remainingBalance,
        paymentStatus,
        orderStatus: d.orderStatus ?? existing.orderStatus,
        notes: d.notes !== undefined ? d.notes : existing.notes,
      },
    });

    return NextResponse.json({ order: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update print order." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.printOrder.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete print order." },
      { status: 500 }
    );
  }
}
