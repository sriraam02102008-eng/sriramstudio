import { PrismaClient } from "@prisma/client";
import {
  isVercelEnvironment,
  resolveConfiguredDatabaseInfo,
} from "./database-url.mjs";

const DEFAULT_SERVICES = [
  {
    slug: "passport-original",
    titleEn: "Passport Photo",
    titleTa: "பாஸ்போர்ட் போட்டோ (அசல் பின்னணி)",
    subtitleEn:
      "Original studio background, identity-locked crop, shadow cleanup & 200 DPI print export",
    category: "CORE",
    route: "/passport",
    imagePath: "/images/service-passport-original.jpg",
    sortOrder: 1,
    comingSoon: false,
  },
  {
    slug: "passport-white",
    titleEn: "White Background Passport",
    titleTa: "வெள்ளை பின்னணி பாஸ்போர்ட்",
    subtitleEn:
      "Clean #FFFFFF background cutout with natural hair edges and identity-safe enhancement",
    category: "CORE",
    route: "/white-background",
    imagePath: "/images/service-passport-white.jpg",
    sortOrder: 2,
    comingSoon: false,
  },
  {
    slug: "multiple-prints",
    titleEn: "Multiple Passport Prints",
    titleTa: "பல நகல் பிரிண்ட் ஷீட்",
    subtitleEn:
      "Auto-arrange 4, 8, 16, 32 or custom copies onto A4 or 4×6 photo sheets (JPEG + PDF)",
    category: "PRINT",
    route: "/multiple-prints",
    imagePath: "/images/service-multiple-prints.jpg",
    sortOrder: 3,
    comingSoon: false,
  },
  {
    slug: "photo-cleanup",
    titleEn: "Photo Cleanup",
    titleTa: "பழைய புகைப்பட சீரமைப்பு",
    subtitleEn:
      "Restore old & damaged photos — deblur, color balance, denoise & scratch removal",
    category: "RESTORATION",
    route: "/photo-cleanup",
    imagePath: "/images/service-photo-cleanup.jpg",
    sortOrder: 4,
    comingSoon: false,
  },
  {
    slug: "print-orders",
    titleEn: "Print Order Management",
    titleTa: "பிரிண்ட் ஆர்டர் பதிவு",
    subtitleEn:
      "Track customer orders, copy counts, advance payments, balance & delivery status",
    category: "MANAGEMENT",
    route: "/orders",
    imagePath: "/images/service-print-orders.jpg",
    sortOrder: 5,
    comingSoon: false,
  },
  {
    slug: "customers",
    titleEn: "Customer Management",
    titleTa: "வாடிக்கையாளர் விவரம்",
    subtitleEn: "Manage repeat studio customers, contact numbers, orders & total spending",
    category: "MANAGEMENT",
    route: "/customers",
    imagePath: "/images/service-customers.jpg",
    sortOrder: 6,
    comingSoon: false,
  },
  {
    slug: "bg-change",
    titleEn: "Photo Background Change",
    titleTa: "பின்னணி மாற்றம்",
    subtitleEn:
      "Replace backgrounds with custom studio blue, grey, or scenic studio backdrops",
    category: "EXPANSION",
    route: "/other-services?tool=bg-change",
    imagePath: "/images/service-passport-white.jpg",
    sortOrder: 7,
    comingSoon: true,
  },
  {
    slug: "size-conversion",
    titleEn: "Photo Size Conversion",
    titleTa: "புகைப்பட அளவு மாற்றம்",
    subtitleEn: "Convert photos to Visa, Stamp, PAN, Aadhaar, or custom cm/inch DPI specs",
    category: "EXPANSION",
    route: "/other-services?tool=size-conversion",
    imagePath: "/images/service-multiple-prints.jpg",
    sortOrder: 8,
    comingSoon: true,
  },
  {
    slug: "id-card-photo",
    titleEn: "ID Card Photo",
    titleTa: "அடையாள அட்டை போட்டோ",
    subtitleEn: "School, college, and corporate ID portrait layout with crisp border framing",
    category: "EXPANSION",
    route: "/other-services?tool=id-card",
    imagePath: "/images/service-passport-original.jpg",
    sortOrder: 9,
    comingSoon: true,
  },
  {
    slug: "custom-editing",
    titleEn: "Custom Photo Editing",
    titleTa: "தனிப்பயன் எடிட்டிங்",
    subtitleEn: "Family portrait retouch, framing & studio finishing services",
    category: "EXPANSION",
    route: "/other-services?tool=custom-editing",
    imagePath: "/images/service-photo-cleanup.jpg",
    sortOrder: 10,
    comingSoon: true,
  },
];

export function isPostgresDatabase(): boolean {
  const info = resolveConfiguredDatabaseInfo(process.env);
  return info.kind === "postgres" || isVercelEnvironment(process.env);
}

function getConfiguredDatabaseUrl(): string {
  const info = resolveConfiguredDatabaseInfo(process.env);
  if (info.kind === "empty") {
    throw new Error(
      "Environment variable DATABASE_URL is not configured. Add your Neon PostgreSQL connection string in Vercel Project Settings → Environment Variables."
    );
  }
  if (isVercelEnvironment(process.env) && info.kind !== "postgres") {
    throw new Error(
      `DATABASE_URL is configured on Vercel, but its format (${info.kind}) is not a PostgreSQL connection string starting with postgresql:// or postgres://. Copy the plain Connection String from Neon Console and update DATABASE_URL in Vercel Project Settings → Environment Variables.`
    );
  }
  if (info.wasNormalized && info.kind === "postgres") {
    process.env.DATABASE_URL = info.url;
  }
  return info.url;
}

const globalForPrisma = globalThis as unknown as {
  basePrisma: PrismaClient | undefined;
  seedPromise: Promise<void> | undefined;
};

function getBasePrisma(): PrismaClient {
  if (globalForPrisma.basePrisma) return globalForPrisma.basePrisma;
  const url = getConfiguredDatabaseUrl();
  const client = new PrismaClient({
    datasourceUrl: url,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
  globalForPrisma.basePrisma = client;
  return client;
}

async function ensureSeeded(): Promise<void> {
  if (globalForPrisma.seedPromise) return globalForPrisma.seedPromise;

  globalForPrisma.seedPromise = (async () => {
    const client = getBasePrisma();
    await client.studioSettings.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });

    const serviceCount = await client.serviceRecord.count();
    if (serviceCount === 0) {
      for (const s of DEFAULT_SERVICES) {
        await client.serviceRecord.upsert({
          where: { slug: s.slug },
          update: {},
          create: s,
        });
      }
    }
  })().catch((err) => {
    globalForPrisma.seedPromise = undefined;
    throw err;
  });

  return globalForPrisma.seedPromise;
}

// Lazy client ensures module evaluation during `next build` never fails even if DATABASE_URL isn't set yet,
// while every real DB call uses the actual configured database (PostgreSQL on Vercel, SQLite locally).
const baseProxy = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getBasePrisma();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export const prisma = new Proxy(baseProxy, {
  get(target, prop) {
    const model = Reflect.get(target, prop, target);
    if (typeof prop === "string" && !prop.startsWith("$") && model && typeof model === "object") {
      return new Proxy(model, {
        get(mTarget, mProp) {
          const fn = Reflect.get(mTarget, mProp, mTarget);
          if (typeof fn !== "function") return fn;
          return async (...args: unknown[]) => {
            await ensureSeeded();
            return fn.apply(mTarget, args);
          };
        },
      });
    }
    return model;
  },
}) as PrismaClient;
