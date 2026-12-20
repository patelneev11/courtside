import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// Reuse one connection pool across dev hot reloads.
const g = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
// prepare: false is required by Supabase's transaction pooler (port 6543) and harmless elsewhere.
const client = g.pg ?? postgres(url, { prepare: false, max: Number(process.env.DATABASE_POOL_MAX ?? 10) });
if (process.env.NODE_ENV !== "production") g.pg = client;

export const db = drizzle(client, { schema });
