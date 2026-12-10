import type { UserRole } from "./auth";

const fieldPages = new Set(["/daily-log", "/fertilizer", "/diesel", "/machinery"]);
const fieldLogging = new Set(["fertilizer-logs", "diesel-logs", "machinery-logs", "labor-logs", "production-logs"]);
const fieldReferences = new Set(["plots", "crops", "plot-crops", "machines", "crop-categories", "units"]);

export function allowsEstatePage(role: UserRole, path: string) {
  if (role === "FIELD_STAFF") return fieldPages.has(path);
  return role === "ADMIN" || path !== "/settings";
}

export function allowsEstateApi(role: UserRole, path: string, method: string) {
  const [, , resource, action] = path.split("/");
  if (role === "ADMIN" || resource === "auth") return true;
  const read = method === "GET" || method === "HEAD";
  if (resource === "users") return read;
  if (resource === "settings") return false;
  if (role === "MANAGER") return true;
  if (fieldLogging.has(resource)) return read || method === "POST";
  if (resource === "daily-log") {
    if (action === "master-sheet" || action === "dashboard") return false;
    return read || method === "POST" || method === "PUT" || method === "PATCH";
  }
  return read && !action && fieldReferences.has(resource);
}
