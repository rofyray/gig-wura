import postgres from "postgres";
export function testDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new Error("DB tests require local DATABASE_URL");
  return postgres(url, { prepare: false, max: 10 });
}
