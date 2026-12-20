import { neon } from "@neondatabase/serverless";

/** Neon over HTTP: one round trip per query, no pool to manage in a serverless function. */
export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}
