import { randomUUID } from "node:crypto";
import { getAdminUsername, hashPassword, USER_ROLES, type UserRole } from "./auth";
import { getDatabase, saveDatabase, withTransaction, type UserAccountItem } from "./db-storage";
import { oneOf, requiredText, ValidationError } from "./validation";

export interface PublicUserAccount {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  isSystemAdmin: boolean;
  createdAt: string;
  createdBy?: string;
}

export class ConflictError extends ValidationError {}

function toPublicAccount(account: UserAccountItem): PublicUserAccount {
  return {
    id: account.id,
    username: account.username,
    fullName: account.fullName || account.username,
    role: account.role,
    active: account.active,
    isSystemAdmin: false,
    createdAt: account.createdAt,
    createdBy: account.createdBy,
  };
}

/** Look up an active user account in estate storage by username (case-insensitive). */
export function findActiveUserAccount(username: string): UserAccountItem | undefined {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return undefined;
  const db = getDatabase();
  return (db.userAccounts || []).find(
    (account) => account.active && account.username.trim().toLowerCase() === normalized
  );
}

/** Return the built-in system administrator and all created user accounts without password hashes. */
export function listUserAccounts(): PublicUserAccount[] {
  const db = getDatabase();
  const primaryAdmin: PublicUserAccount = {
    id: "system-admin",
    username: getAdminUsername(),
    fullName: "System Administrator",
    role: "ADMIN",
    active: true,
    isSystemAdmin: true,
    createdAt: "",
  };
  const stored = (db.userAccounts || []).map(toPublicAccount);
  return [primaryAdmin, ...stored];
}

/** Create a new login account with a salted scrypt password hash. */
export function createUserAccount(
  input: {
    username?: unknown;
    password?: unknown;
    role?: unknown;
    fullName?: unknown;
  },
  createdBy: string
): PublicUserAccount {
  const username = requiredText(input.username, "Username");
  if (username.length < 2 || username.length > 64 || !/^[a-zA-Z0-9._@-]+$/.test(username)) {
    throw new ValidationError(
      "Username must be 2-64 characters and contain only letters, numbers, dots, underscores, @, or hyphens."
    );
  }

  if (typeof input.password !== "string" || input.password.length < 6 || input.password.length > 1024) {
    throw new ValidationError("Password must be between 6 and 1024 characters.");
  }

  const role = oneOf(input.role, USER_ROLES, "Role", "FIELD_STAFF");
  const fullName =
    typeof input.fullName === "string" && input.fullName.trim()
      ? input.fullName.trim().slice(0, 120)
      : username;

  const passwordHash = hashPassword(input.password);

  return withTransaction(() => {
    const db = getDatabase();
    if (!Array.isArray(db.userAccounts)) db.userAccounts = [];

    const normalized = username.toLowerCase();
    const adminName = getAdminUsername().trim().toLowerCase();
    const duplicate =
      normalized === adminName ||
      db.userAccounts.some((acc) => acc.username.trim().toLowerCase() === normalized);

    if (duplicate) {
      throw new ConflictError("An account with this username already exists.");
    }

    const created: UserAccountItem = {
      id: `usr-${randomUUID()}`,
      username,
      fullName,
      role,
      passwordHash,
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
      createdBy,
    };

    db.userAccounts.push(created);
    saveDatabase(db);
    return toPublicAccount(created);
  });
}

/** Enable or disable a created user account. */
export function updateUserAccountStatus(
  id: string,
  active: boolean,
  actorUsername: string
): PublicUserAccount {
  if (!id || id === "system-admin") {
    throw new ValidationError("The primary system administrator account cannot be modified.");
  }
  return withTransaction(() => {
    const db = getDatabase();
    const account = (db.userAccounts || []).find((acc) => acc.id === id);
    if (!account) throw new ValidationError("User account not found.");
    if (account.username.toLowerCase() === actorUsername.trim().toLowerCase() && !active) {
      throw new ValidationError("You cannot disable your own active account.");
    }
    if (account.active !== active) account.sessionVersion = (account.sessionVersion ?? 0) + 1;
    account.active = active;
    saveDatabase(db);
    return toPublicAccount(account);
  });
}

/** Delete a created user account. */
export function deleteUserAccount(id: string, actorUsername: string): boolean {
  if (!id || id === "system-admin") {
    throw new ValidationError("The primary system administrator account cannot be deleted.");
  }
  return withTransaction(() => {
    const db = getDatabase();
    const accounts = db.userAccounts || [];
    const index = accounts.findIndex((acc) => acc.id === id);
    if (index === -1) return false;
    if (accounts[index].username.toLowerCase() === actorUsername.trim().toLowerCase()) {
      throw new ValidationError("You cannot delete your own active account.");
    }
    accounts.splice(index, 1);
    saveDatabase(db);
    return true;
  });
}
