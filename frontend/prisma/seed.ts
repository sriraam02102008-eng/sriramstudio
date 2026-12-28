import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.studioSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      shopName: "SRIRAAM STUDIO",
      shopTagline: "Photography & Instant Print Studio",
      shopAddress: "Main Road, Sriraam Studio",
      contactNumber: "",
      defaultWidthCm: 3.05,
      defaultHeightCm: 4.05,
      defaultDpi: 200,
      defaultPaperSize: "4x6",
      defaultBgColor: "#FFFFFF",
      imageQuality: 95,
      autoSaveJobs: true,
      themePreference: "dark",
      languageMode: "bilingual",
      segmentationModel: "u2net_human_seg",
      maxStorageMb: 2048,
    },
  });

  const services = [
    {
      slug: "passport-original",
      titleEn: "Passport Photo",
      titleTa: "பாஸ்போர்ட் போட்டோ (அசல் பின்னணி)",
      subtitleEn: "Original studio background, identity-locked crop, shadow cleanup & 200 DPI print export",
      category: "CORE",
      isActive: true,
      comingSoon: false,
      route: "/passport",
      imagePath: "/images/service-passport-original.jpg",
      sortOrder: 1,
    },
    {
      slug: "passport-white",
      titleEn: "White Background Passport",
      titleTa: "வெள்ளை பின்னணி பாஸ்போர்ட்",
      subtitleEn: "Clean #FFFFFF background cutout with natural hair edges and identity-safe enhancement",
      category: "CORE",
      isActive: true,
      comingSoon: false,
      route: "/white-background",
      imagePath: "/images/service-passport-white.jpg",
      sortOrder: 2,
    },
    {
      slug: "multiple-prints",
      titleEn: "Multiple Passport Prints",
      titleTa: "பல நகல் பிரிண்ட் ஷீட்",
      subtitleEn: "Auto-arrange 4, 8, 16, 32 or custom copies onto A4 or 4×6 photo sheets (JPEG + PDF)",
      category: "PRINT",
      isActive: true,
      comingSoon: false,
      route: "/multiple-prints",
      imagePath: "/images/service-multiple-prints.jpg",
      sortOrder: 3,
    },
    {
      slug: "photo-cleanup",
      titleEn: "Photo Cleanup",
      titleTa: "பழைய புகைப்பட சீரமைப்பு",
      subtitleEn: "Restore old & damaged photos — deblur, color balance, denoise & scratch removal",
      category: "RESTORATION",
      isActive: true,
      comingSoon: false,
      route: "/photo-cleanup",
      imagePath: "/images/service-photo-cleanup.jpg",
      sortOrder: 4,
    },
    {
      slug: "print-orders",
      titleEn: "Print Order Management",
      titleTa: "பிரிண்ட் ஆர்டர் பதிவு",
      subtitleEn: "Track customer orders, copy counts, advance payments, balance & delivery status",
      category: "MANAGEMENT",
      isActive: true,
      comingSoon: false,
      route: "/orders",
      imagePath: "/images/service-print-orders.jpg",
      sortOrder: 5,
    },
    {
      slug: "customers",
      titleEn: "Customer Management",
      titleTa: "வாடிக்கையாளர் விவரம்",
      subtitleEn: "Manage repeat studio customers, contact numbers, orders & total spending",
      category: "MANAGEMENT",
      isActive: true,
      comingSoon: false,
      route: "/customers",
      imagePath: "/images/service-customers.jpg",
      sortOrder: 6,
    },
    {
      slug: "bg-change",
      titleEn: "Photo Background Change",
      titleTa: "பின்னணி மாற்றம்",
      subtitleEn: "Replace backgrounds with custom studio blue, grey, or scenic studio backdrops",
      category: "EXPANSION",
      isActive: true,
      comingSoon: true,
      route: "/other-services?tool=bg-change",
      imagePath: "/images/service-passport-white.jpg",
      sortOrder: 7,
    },
    {
      slug: "size-conversion",
      titleEn: "Photo Size Conversion",
      titleTa: "புகைப்பட அளவு மாற்றம்",
      subtitleEn: "Convert photos to Visa, Stamp, PAN, Aadhaar, or custom cm/inch DPI specs",
      category: "EXPANSION",
      isActive: true,
      comingSoon: true,
      route: "/other-services?tool=size-conversion",
      imagePath: "/images/service-multiple-prints.jpg",
      sortOrder: 8,
    },
    {
      slug: "id-card-photo",
      titleEn: "ID Card Photo",
      titleTa: "அடையாள அட்டை போட்டோ",
      subtitleEn: "School, college, and corporate ID portrait layout with crisp border framing",
      category: "EXPANSION",
      isActive: true,
      comingSoon: true,
      route: "/other-services?tool=id-card",
      imagePath: "/images/service-passport-original.jpg",
      sortOrder: 9,
    },
    {
      slug: "custom-editing",
      titleEn: "Custom Photo Editing",
      titleTa: "தனிப்பயன் எடிட்டிங்",
      subtitleEn: "Family portrait retouch, framing & studio finishing services",
      category: "EXPANSION",
      isActive: true,
      comingSoon: true,
      route: "/other-services?tool=custom-editing",
      imagePath: "/images/service-photo-cleanup.jpg",
      sortOrder: 10,
    },
  ];

  for (const service of services) {
    await prisma.serviceRecord.upsert({
      where: { slug: service.slug },
      update: {
        titleEn: service.titleEn,
        titleTa: service.titleTa,
        subtitleEn: service.subtitleEn,
        category: service.category,
        route: service.route,
        imagePath: service.imagePath,
        sortOrder: service.sortOrder,
        comingSoon: service.comingSoon,
      },
      create: service,
    });
  }

  console.log("Seeded StudioSettings and ServiceRecord entries (0 fake jobs/customers).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
