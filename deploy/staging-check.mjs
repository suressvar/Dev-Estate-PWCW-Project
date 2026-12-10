import { readFileSync } from "node:fs";

const [mode, address, token] = process.argv.slice(2);
const url = new URL(address);
if (url.protocol !== "https:" || !["write", "verify"].includes(mode) || !/^STAGE-[a-z0-9-]{3,32}$/iu.test(token || "")) {
  throw new Error("Usage: node deploy/staging-check.mjs write|verify https://staging.example.com STAGE-unique-id");
}
const root = url.origin;
const credentials = readFileSync(".auth/VPS-staging.txt", "utf8");
const username = credentials.match(/^Username: (.+)$/mu)?.[1];
const password = credentials.match(/^Password: (.+)$/mu)?.[1];
if (!username || !password) throw new Error("Staging credentials are missing.");

async function request(path, expected, options) {
  const response = await fetch(root + path, { redirect: "manual", signal: AbortSignal.timeout(15_000), ...options });
  if (response.status !== expected) throw new Error(`${path} returned HTTP ${response.status}; expected ${expected}.`);
  return response;
}

const protectedApi = "/api/purchase-vouchers";
const loginApi = "/api/auth/login";
await request(protectedApi, 401);
const headers = { Origin: root, "Content-Type": "application/json" };
const login = await request(loginApi, 200, { method: "POST", headers, body: JSON.stringify({ username, password }) });
const session = login.headers.get("set-cookie") || "";
if (
  !session.startsWith("estate_session=") ||
  !/;\s*Secure(?:;|$)/iu.test(session) ||
  !/;\s*HttpOnly(?:;|$)/iu.test(session) ||
  !/;\s*SameSite=(?:Strict|Lax)(?:;|$)/iu.test(session)
) {
  throw new Error("HTTPS session cookie is missing Secure, HttpOnly, or SameSite.");
}
headers.Cookie = session.split(";")[0];
const matches = row => row.vendorBillNo === token;
const existing = await (await request(protectedApi, 200, { headers })).json();
if (mode === "write" && !existing.some(matches)) {
  await request(protectedApi, 201, {
    method: "POST",
    headers,
    body: JSON.stringify({
      vendorName: "Staging supplier", vendorBillNo: token, cost: 50,
      items: [{ description: token, quantity: 5, unit: "units", rate: 10, amount: 50 }],
    }),
  });
}
const vouchers = await (await request(protectedApi, 200, { headers })).json();
if (vouchers.filter(matches).length !== 1) throw new Error("Expected exactly one staging voucher.");
const { items } = await (await request("/api/godown/items", 200, { headers })).json();
const item = items.find(row => row.name === token);
if (mode === "write" && item?.availableQuantity === 5) {
  await request("/api/godown/issue", 200, {
    method: "POST",
    headers,
    body: JSON.stringify({ godownItemId: item.id, destinationMenu: "General Purchases / Plot Ops", quantity: 2 }),
  });
}
const current = await (await request("/api/godown/items", 200, { headers })).json();
if (!current.items.some(row => row.name === token && row.availableQuantity === 3)) {
  throw new Error("Expected 3 available units after receiving 5 and issuing 2.");
}
console.log("HTTPS login, anonymous API rejection, voucher and stock balance verified.");
