import { z } from "zod";
import { AdminRoleSchema } from "./admin";

export const AdminUserSchema = z.object({
  id: z.string().min(1).max(80),
  email: z.string().email(),
  displayName: z.string().min(1).max(120),
  role: AdminRoleSchema,
  status: z.enum(["invited", "active", "disabled"]),
  revision: z.number().int().positive(),
  activeSessions: z.number().int().nonnegative(),
});

export const AdminUsersSchema = z.object({ users: z.array(AdminUserSchema), synthetic: z.literal(true) });
export const AdminUserEditInputSchema = z.object({ expectedRevision: z.number().int().positive(), role: AdminRoleSchema, status: z.enum(["invited", "active", "disabled"]) }).strict();
export const AdminUserMutationSchema = z.object({ id: z.string(), role: AdminRoleSchema, status: z.enum(["invited", "active", "disabled"]), revision: z.number().int().positive() });

export type AdminUser = z.infer<typeof AdminUserSchema>;
