import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
export const workspaces = sqliteTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  ownerId: text("owner_id").notNull(),
  createdAt: text("created_at").notNull(),
});
export const members = sqliteTable(
  "members",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    userId: text("user_id"),
    name: text("name").notNull(),
    email: text("email").notNull().default(""),
    role: text("role").notNull().default("adviser"),
    example: integer("example").notNull().default(0),
  },
  (t) => [
    uniqueIndex("members_workspace_user").on(t.workspaceId, t.userId),
    index("members_user").on(t.userId),
    index("members_workspace").on(t.workspaceId),
  ],
);
export const records = sqliteTable(
  "records",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    kind: text("kind").notNull(),
    data: text("data").notNull(),
    revision: integer("revision").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("records_scope").on(t.workspaceId, t.memberId, t.kind),
    index("records_kind").on(t.workspaceId, t.kind),
  ],
);
export const mediaParts = sqliteTable(
  "media_parts",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    sessionId: text("session_id")
      .notNull()
      .references(() => records.id),
    channel: text("channel").notNull(),
    part: integer("part").notNull(),
    bytes: integer("bytes").notNull(),
    mime: text("mime").notNull(),
    objectKey: text("object_key").notNull(),
  },
  (t) => [
    uniqueIndex("parts_session_channel_number").on(
      t.sessionId,
      t.channel,
      t.part,
    ),
  ],
);
export const invitations = sqliteTable("invitations", {
  tokenHash: text("token_hash").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id),
  email: text("email").notNull(),
  role: text("role").notNull(),
  expiresAt: text("expires_at").notNull(),
  usedBy: text("used_by"),
});
export const audit = sqliteTable(
  "audit",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id").notNull(),
    memberId: text("member_id").notNull(),
    action: text("action").notNull(),
    recordId: text("record_id"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("audit_workspace").on(t.workspaceId, t.createdAt)],
);
