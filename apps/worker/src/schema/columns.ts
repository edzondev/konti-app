import { integer } from "drizzle-orm/sqlite-core";

/** SQLite no tiene tipo fecha: los instantes se guardan en milisegundos. */
export const instant = (name: string) => integer(name, { mode: "timestamp_ms" });
export const now = () => new Date();
