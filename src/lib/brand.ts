export const BRAND = {
  name: "Dev Estates",
  shortName: "DE",
  slug: "dev-estates",
  filePrefix: "dev_estates",
  tagline: "Plot-Wise & Crop-Wise Estate Management",
  sidebarSubtitle: "Estate Management",
  divisionLabel: "Plot-Wise & Crop-Wise Operations",
  defaultHarvestField: "Dev Estates Harvest Fields",
  legalName: process.env.NEXT_PUBLIC_BRAND_LEGAL_NAME || "Dev Estates",
  address: process.env.NEXT_PUBLIC_BRAND_ADDRESS || "Plot-Wise & Crop-Wise Estate Management",
  phone: process.env.NEXT_PUBLIC_BRAND_PHONE || "",
  taxId: process.env.NEXT_PUBLIC_BRAND_TAX_ID || "",
} as const;
