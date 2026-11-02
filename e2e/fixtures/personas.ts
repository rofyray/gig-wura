/** Disposable identity/profile defaults. Marketplace journey data is seeded separately. */
export const personas = {
  adjoa: {
    name: "Adjoa Mensah",
    mode: "client",
    region: "greater-accra",
    entity: "individual",
  },
  kojo: {
    name: "Kojo Asante",
    mode: "client",
    region: "ashanti",
    entity: "company",
  },
  efua: {
    name: "Efua Owusu",
    mode: "freelancer",
    category: "accounting-finance",
    approved: true,
  },
  yaw: {
    name: "Yaw Boateng",
    mode: "freelancer",
    category: "digital-marketing",
    approved: true,
  },
  akosua: {
    name: "Akosua Darko",
    mode: "freelancer",
    category: "admin-va",
    approved: false,
  },
  "ama-new": { name: "Ama Nyarko", mode: "new" },
  ops: {
    name: "Ops Admin",
    mode: "admin",
    scopes: ["support", "finance", "moderation"],
  },
  super: { name: "Super Admin", mode: "admin", scopes: ["super"] },
} as const;
export type Persona = keyof typeof personas;
