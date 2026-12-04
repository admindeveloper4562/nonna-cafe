import { z } from "zod";

export const DiningTableStatusSchema = z.enum(["available", "reserved", "occupied", "paying", "paid", "needs_cleaning", "cleaning", "unavailable"]);

export const DiningTableSchema = z.object({
  id: z.string().min(1), zoneId: z.string().min(1), tableNumber: z.number().int().min(1).max(9999),
  displayId: z.string().min(1).max(32), capacity: z.number().int().min(1).max(30),
  layoutX: z.number().int().min(0).max(100), layoutY: z.number().int().min(0).max(100),
  qrLocator: z.string().regex(/^[a-f0-9]{48}$/), status: DiningTableStatusSchema,
  revision: z.number().int().positive(), synthetic: z.boolean(),
});

export const DiningZoneSchema = z.object({
  id: z.string().min(1), prefix: z.string().regex(/^[A-Z0-9]{1,8}$/),
  nameTh: z.string().min(1).max(100), nameEn: z.string().min(1).max(100),
  capacity: z.number().int().positive(), active: z.boolean(), revision: z.number().int().positive(),
  synthetic: z.boolean(), tables: z.array(DiningTableSchema).max(500),
});

export const TableCompatibilitySchema = z.object({
  id: z.string().min(1), firstTableId: z.string().min(1), secondTableId: z.string().min(1),
  active: z.boolean(), revision: z.number().int().positive(), synthetic: z.boolean(),
});

export const AdminZoneLayoutSchema = z.object({ zones: z.array(DiningZoneSchema).max(100), compatibility: z.array(TableCompatibilitySchema).max(2000) });
export const ProtectedAdminZoneLayoutSchema = AdminZoneLayoutSchema.extend({ synthetic: z.literal(false) });
export const ZoneCreateInputSchema = z.object({
  prefix: z.string().trim().regex(/^[A-Z0-9]{1,8}$/), nameTh: z.string().trim().min(1).max(100),
  nameEn: z.string().trim().min(1).max(100), capacity: z.number().int().min(1).max(100),
}).strict();
export const ZoneEditInputSchema = ZoneCreateInputSchema.extend({ expectedRevision: z.number().int().positive(), active: z.boolean() }).strict();
export const DiningTableCreateInputSchema = z.object({
  tableNumber: z.number().int().min(1).max(9999), capacity: z.number().int().min(1).max(30),
  layoutX: z.number().int().min(0).max(100), layoutY: z.number().int().min(0).max(100),
}).strict();
export const DiningTableEditInputSchema = DiningTableCreateInputSchema.omit({ tableNumber: true }).extend({ expectedRevision: z.number().int().positive() }).strict();
export const TableCompatibilityCreateInputSchema = z.object({ tableId: z.string().min(1).max(80), compatibleTableId: z.string().min(1).max(80) }).strict().refine((value) => value.tableId !== value.compatibleTableId);
export const TableCompatibilityEditInputSchema = z.object({ expectedRevision: z.number().int().positive(), active: z.boolean() }).strict();
export const TableStatusOperationInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  nextStatus: DiningTableStatusSchema,
  reasonCode: z.enum(["table_marked_dirty", "cleaning_started", "cleaning_completed", "temporary_closure", "reopened"]),
}).strict();
export const StaffTableOperationsSchema = z.object({ tables: z.array(z.object({
  id: z.string().min(1), zoneId: z.string().min(1), zoneName: z.string().min(1), displayId: z.string().min(1),
  capacity: z.number().int().positive(), layoutX: z.number().int().min(0).max(100), layoutY: z.number().int().min(0).max(100),
  status: DiningTableStatusSchema, revision: z.number().int().positive(),
})).max(500) });
export const ProtectedActualStaffTableOperationsSchema = StaffTableOperationsSchema.extend({ synthetic: z.literal(false) });
export const WalkInDiningSessionInputSchema = z.object({
  partySize: z.number().int().min(1).max(100), tableIds: z.array(z.string().min(1).max(80)).min(1).max(10),
}).strict().refine((value) => new Set(value.tableIds).size === value.tableIds.length, "Choose each table once.");
export const StaffDiningSessionsSchema = z.object({ sessions: z.array(z.object({
  id: z.string().min(1), partySize: z.number().int().positive(), openedAt: z.string().min(1), revision: z.number().int().positive(),
  tables: z.array(z.object({ displayId: z.string().min(1), zoneName: z.string().min(1) })).min(1).max(10),
})).max(500) });
export const ProtectedStaffDiningSessionsSchema = StaffDiningSessionsSchema.extend({ synthetic: z.literal(false) });
export const DiningSessionCreateResultSchema = z.object({
  id: z.string().min(1), partySize: z.number().int().positive(), openedAt: z.string().min(1),
  revision: z.number().int().positive(), tableCount: z.number().int().positive().max(10),
});
export const DiningSessionMoveInputSchema = z.object({
  expectedRevision: z.number().int().positive(), tableIds: z.array(z.string().min(1).max(80)).min(1).max(10),
}).strict().refine((value) => new Set(value.tableIds).size === value.tableIds.length, "Choose each table once.");
export const DiningSessionMoveResultSchema = z.object({ id: z.string().min(1), revision: z.number().int().positive(), tableCount: z.number().int().positive().max(10) });
export const DiningSessionCloseInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();
export const DiningSessionCloseResultSchema = z.object({ id: z.string().min(1), revision: z.number().int().positive(), status: z.literal("closed"), cleaningTableCount: z.number().int().positive().max(10) });

export type AdminZoneLayout = z.infer<typeof AdminZoneLayoutSchema>;
export type DiningTable = z.infer<typeof DiningTableSchema>;
export type StaffTableOperations = z.infer<typeof StaffTableOperationsSchema>;
export type StaffDiningSessions = z.infer<typeof StaffDiningSessionsSchema>;
export type DiningSessionCreateResult = z.infer<typeof DiningSessionCreateResultSchema>;
