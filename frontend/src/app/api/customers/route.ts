import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const CustomerCreateSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required.").max(120),
  phone: z.string().trim().min(6, "Valid mobile number is required.").max(24),
  address: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const q = (req.nextUrl.searchParams.get("q") || "").trim();

    const customers = await prisma.customer.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q } },
              { phone: { contains: q } },
              { address: { contains: q } },
            ],
          }
        : undefined,
      include: {
        printOrders: {
          orderBy: { orderDate: "desc" },
        },
        photoJobs: {
          where: { status: "COMPLETED" },
          select: { id: true, serviceType: true, copies: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const mapped = customers.map((c) => {
      const totalOrders = c.printOrders.length;
      const totalSpending = c.printOrders.reduce((acc, o) => acc + (o.totalAmount || 0), 0);
      const pendingBalance = c.printOrders.reduce((acc, o) => acc + Math.max(0, o.remainingBalance || 0), 0);
      const totalPhotos = c.photoJobs.reduce((acc, j) => acc + Math.max(1, j.copies || 1), 0);
      return {
        ...c,
        totalOrders,
        totalSpending,
        pendingBalance,
        totalPhotos,
      };
    });

    return NextResponse.json({ customers: mapped });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch customers." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CustomerCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid customer input." },
        { status: 400 }
      );
    }

    const existing = await prisma.customer.findUnique({ where: { phone: parsed.data.phone } });
    if (existing) {
      return NextResponse.json(
        { error: "A customer with this phone number already exists." },
        { status: 409 }
      );
    }

    const customer = await prisma.customer.create({
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone,
        address: parsed.data.address || null,
        notes: parsed.data.notes || null,
      },
    });

    return NextResponse.json({ customer }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create customer." },
      { status: 500 }
    );
  }
}
