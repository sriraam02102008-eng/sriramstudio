export type LangMode = "bilingual" | "en";

export const LABELS = {
  dashboard: { en: "Dashboard", ta: "முகப்பு" },
  passport: { en: "Passport Photo", ta: "பாஸ்போர்ட் போட்டோ" },
  whiteBg: { en: "White Background", ta: "வெள்ளை பின்னணி" },
  multiplePrints: { en: "Multiple Prints", ta: "பல நகல் பிரிண்ட்" },
  photoCleanup: { en: "Photo Cleanup", ta: "பழைய படம் சீரமைப்பு" },
  statistics: { en: "Photo Statistics", ta: "புகைப்பட புள்ளிவிவரம்" },
  printOrders: { en: "Print Orders", ta: "பிரிண்ட் ஆர்டர்கள்" },
  customers: { en: "Customers", ta: "வாடிக்கையாளர்கள்" },
  history: { en: "Photo History", ta: "புகைப்பட வரலாறு" },
  otherServices: { en: "Other Services", ta: "மற்ற சேவைகள்" },
  settings: { en: "Settings", ta: "அமைப்புகள்" },

  uploadPhoto: { en: "Upload Photo", ta: "புகைப்படம் பதிவேற்று" },
  takeCamera: { en: "Take Camera Photo", ta: "கேமரா மூலம் எடு" },
  processPhoto: { en: "PROCESS PHOTO", ta: "போட்டோவை உருவாக்கு" },
  reprocess: { en: "Reprocess", ta: "மீண்டும் செயலாக்கு" },
  downloadJpeg: { en: "Download JPEG", ta: "JPEG பதிவிறக்கு" },
  downloadPng: { en: "Download PNG", ta: "PNG பதிவிறக்கு" },
  downloadFull: { en: "Full Quality", ta: "முழு தரம்" },
  downloadPdf: { en: "Download PDF", ta: "PDF பதிவிறக்கு" },
  printSheet: { en: "Multiple Prints", ta: "பல நகல் ஷீட்" },

  todayPhotos: { en: "Today's Photos", ta: "இன்றைய புகைப்படங்கள்" },
  weekPhotos: { en: "Weekly Photos", ta: "வாராந்திர புகைப்படங்கள்" },
  monthPhotos: { en: "Monthly Photos", ta: "மாதாந்திர புகைப்படங்கள்" },
  yearPhotos: { en: "Yearly Photos", ta: "வருடாந்திர புகைப்படங்கள்" },
  totalOrders: { en: "Total Print Orders", ta: "மொத்த ஆர்டர்கள்" },
  pendingPayments: { en: "Pending Payments", ta: "நிலுவை தொகை" },
} as const;
