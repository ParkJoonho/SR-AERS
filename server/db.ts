import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from "@shared/schema";

// Get the PostgreSQL database URL from environment
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is not set");
}

// Create PostgreSQL connection using postgres-js (more compatible with Drizzle)
const connectionString = process.env.DATABASE_URL;
const client = postgres(connectionString);

// Drizzle ORM setup with PostgreSQL
export const db = drizzle(client, { schema });

if (process.env.NODE_ENV === 'development') {
  console.log('PostgreSQL database connection initialized');
}