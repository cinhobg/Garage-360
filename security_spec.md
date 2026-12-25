# Security Specification — Garagem360

## 1. Data Invariants
1. Every document in `users`, `vehicles`, `fuelLogs`, `expenses`, `maintenances`, `taxes`, and `reminders` belongs strictly to a single authenticated and email-verified user (`ownerId == request.auth.uid`).
2. PII (`email`, `displayName`) in `/users/{userId}` is accessible only to the owning user (`userId == request.auth.uid`).
3. Every record in `fuelLogs`, `expenses`, `maintenances`, `taxes`, and `reminders` MUST reference an existing `vehicleId` owned by `request.auth.uid` on creation.
4. `ownerId`, `vehicleId`, and `createdAt` are immutable after creation.
5. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. Once a `Reminder` reaches terminal state `status == 'completed'`, it cannot be mutated (only deleted or a new recurring reminder created).
7. Every `allow list` query enforces `resource.data.ownerId == request.auth.uid` server-side.
8. Every string has strict `.size()` bounds; every numeric metric has range checks; shadow/extra fields are rejected via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Attack Payloads (All MUST return PERMISSION_DENIED)
1. **Identity Spoofing on Vehicle Create**: `{ ownerId: "victim-uid", name: "Civic", ... }`
2. **Unverified Email Write**: Authenticated token with `email_verified: false` creating `/vehicles/v1`.
3. **Orphaned FuelLog Create**: `{ ownerId: "me", vehicleId: "non-existent-vehicle", ... }`
4. **Cross-Tenant FuelLog Create**: `{ ownerId: "me", vehicleId: "victim-vehicle-id", ... }`
5. **Shadow Field Injection on Update**: Updating `/vehicles/v1` with `{ name: "Novo", isAdmin: true, updatedAt: serverTimestamp() }`.
6. **Immutable Owner Tampering**: Updating `/vehicles/v1` changing `ownerId` to `"other-uid"`.
7. **Immutable VehicleId Tampering**: Updating `/expenses/e1` changing `vehicleId` to `"v2"`.
8. **Client-Forged Timestamp**: Creating `/vehicles/v1` with `createdAt: "2020-01-01T00:00:00Z"`.
9. **ID Poisoning Attack**: Creating `/vehicles/${"a".repeat(200)}`.
10. **String Resource Exhaustion**: Updating `/maintenances/m1` with `notes: "x".repeat(5000)`.
11. **Blanket List Query Bypass**: Executing `getDocs(collection(db, "vehicles"))` without `where("ownerId", "==", uid)`.
12. **Terminal State Mutation**: Updating a `Reminder` whose existing `status == "completed"` to `title: "Altered"`.
