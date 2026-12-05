import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const migrationDirectory = resolve(process.cwd(), "migrations");
const migrationToTest = "0091_reservation_allocation_provenance.sql";
const databases: DatabaseSync[] = [];

function createDatabaseBeforeMigration() {
  const database = new DatabaseSync(":memory:");
  databases.push(database);
  database.exec("PRAGMA foreign_keys = ON");
  const migrations = readdirSync(migrationDirectory)
    .filter((file) => /^\d{4}_.+\.sql$/.test(file))
    .sort();
  const targetIndex = migrations.indexOf(migrationToTest);
  expect(targetIndex).toBeGreaterThan(0);
  for (const migration of migrations.slice(0, targetIndex)) {
    database.exec(readFileSync(join(migrationDirectory, migration), "utf8"));
  }
  return { database };
}

function insertConfirmedRequest(database: DatabaseSync, id: string, zoneId: string, now: string) {
  const startsAt = "2099-04-10T05:00:00.000Z";
  database.prepare(`INSERT INTO reservation_requests
    (id, public_reference, locale, business_date, requested_time_local, starts_at_utc, party_size,
     seating_preference, guest_name, contact_type, contact_value, special_request, consent_notice_version,
     status, revision, status_token_hash, status_token_expires_at, is_synthetic, created_at, updated_at)
    VALUES (?, ?, 'en', '2099-04-10', '12:00', ?, 2, ?, ?, 'phone', '+66812345678', NULL,
      'migration-upgrade-v1', 'confirmed', 2, ?, '2099-04-11T00:00:00.000Z', 0, ?, ?)`)
    .run(id, `NNA-MIGRATION-${id}`, startsAt, zoneId, `Upgrade guest ${id}`,
      createHash("sha256").update(id).digest("hex"), now, now);
}

function insertAllocation(database: DatabaseSync, values: {
  id: string; reservationId: string; zoneId: string; allocatedBy: string; allocatedAt: string;
}) {
  database.prepare(`INSERT INTO reservation_allocations
    (id, reservation_id, zone_id, guest_count, starts_at_utc, ends_at_utc, allocated_by, allocated_at)
    VALUES (?, ?, ?, 2, '2099-04-10T05:00:00.000Z', '2099-04-10T06:00:00.000Z', ?, ?)`)
    .run(values.id, values.reservationId, values.zoneId, values.allocatedBy, values.allocatedAt);
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("reservation allocation migration upgrade", () => {
  it("preserves existing allocations and enforces provenance on upgraded writes", () => {
    const { database } = createDatabaseBeforeMigration();
    const now = "2099-04-01T00:00:00.000Z";
    database.prepare(`INSERT INTO users
      (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
      VALUES ('migration-owner', 'migration-owner@example.test', 'Migration Owner', 'owner', 'active',
        'development', ?, ?, 0)`).run(now, now);
    for (const zone of [
      { id: "upgrade-actual-zone", prefix: "UAC", name: "Actual", synthetic: 0 },
      { id: "upgrade-synthetic-zone", prefix: "USY", name: "Synthetic", synthetic: 1 },
    ]) {
      database.prepare(`INSERT INTO zones
        (id, prefix, name_th, name_en, capacity, active, is_synthetic, revision, created_at, updated_at)
        VALUES (?, ?, ?, ?, 4, 1, ?, 1, ?, ?)`)
        .run(zone.id, zone.prefix, zone.name, zone.name, zone.synthetic, now, now);
      database.prepare(`INSERT INTO reservation_service_windows
        (id, zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active, is_synthetic, updated_at)
        VALUES (?, ?, CAST(strftime('%w', '2099-04-10T05:00:00.000Z', '+7 hours') AS INTEGER),
          '12:00', '14:00', 120, 1, ?, ?)`)
        .run(`${zone.id}-window`, zone.id, zone.synthetic, now);
    }

    insertConfirmedRequest(database, "upgrade-reservation-1", "upgrade-actual-zone", now);
    insertConfirmedRequest(database, "upgrade-reservation-2", "upgrade-actual-zone", now);
    insertAllocation(database, {
      id: "upgrade-existing-allocation", reservationId: "upgrade-reservation-1",
      zoneId: "upgrade-actual-zone", allocatedBy: "migration-owner", allocatedAt: now,
    });
    const allocationBefore = database.prepare(`SELECT id, reservation_id AS reservationId, zone_id AS zoneId,
        guest_count AS guestCount, starts_at_utc AS startsAt, ends_at_utc AS endsAt,
        allocated_by AS allocatedBy, allocated_at AS allocatedAt
      FROM reservation_allocations WHERE id = 'upgrade-existing-allocation'`).get();

    database.exec(readFileSync(join(migrationDirectory, migrationToTest), "utf8"));

    expect(database.prepare(`SELECT id, reservation_id AS reservationId, zone_id AS zoneId,
        guest_count AS guestCount, starts_at_utc AS startsAt, ends_at_utc AS endsAt,
        allocated_by AS allocatedBy, allocated_at AS allocatedAt
      FROM reservation_allocations WHERE id = 'upgrade-existing-allocation'`).get()).toEqual(allocationBefore);
    expect(() => insertAllocation(database, {
      id: "upgrade-cross-scope-allocation", reservationId: "upgrade-reservation-2",
      zoneId: "upgrade-synthetic-zone", allocatedBy: "migration-owner", allocatedAt: now,
    })).toThrow(/reservation_scope_mismatch/);

    insertAllocation(database, {
      id: "upgrade-valid-allocation", reservationId: "upgrade-reservation-2",
      zoneId: "upgrade-actual-zone", allocatedBy: "migration-owner", allocatedAt: now,
    });
    expect(database.prepare("SELECT COUNT(*) AS count FROM reservation_allocations WHERE released_at IS NULL").get())
      .toEqual({ count: 2 });
    expect(database.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(database.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  });
});
