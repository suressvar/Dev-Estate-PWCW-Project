export const BRAND = {
  name: "Dev Farms",
  shortName: "DF",
  slug: "dev-farms",
  filePrefix: "dev_farms",
  tagline: "Farm & Estate Management ERP",
  sidebarSubtitle: "Farm Management",
  divisionLabel: "Field Operations & Agronomy Division",
  defaultHarvestField: "Dev Farms Harvest Fields",
  legalName: process.env.NEXT_PUBLIC_BRAND_LEGAL_NAME || "Dev Farms",
  address: process.env.NEXT_PUBLIC_BRAND_ADDRESS || "Farm Operations & Agronomy Division",
  phone: process.env.NEXT_PUBLIC_BRAND_PHONE || "",
  taxId: process.env.NEXT_PUBLIC_BRAND_TAX_ID || "",
} as const;
