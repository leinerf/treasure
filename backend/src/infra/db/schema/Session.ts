import { pgTable, uuid, boolean, timestamp, integer } from "drizzle-orm/pg-core";
import { User } from "./Users.js";

export const Session = pgTable("session", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => User.id, { onDelete: "cascade" }).notNull(),
    sessionVersion: integer("session_version").notNull(),
    sessionVersionUpdatedAt: timestamp("session_version_updated_at").notNull(),
    revoked: boolean("revoked").notNull(),
    expiresAt: timestamp("expires_at").notNull()
});