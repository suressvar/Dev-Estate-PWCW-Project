import { randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

const [environment, domain, ip] = process.argv.slice(2);
if (!["staging", "production"].includes(environment) || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/iu.test(domain || "")) {
  throw new Error("Usage: node deploy/init-env.mjs staging|production app.example.com your-public-IP");
}
const { isIP } = await import("node:net");
if (!isIP(ip || "")) throw new Error("Use your public IPv4 or IPv6 address to restrict initial access.");

const secret = () => randomBytes(32).toString("hex");
const password = randomBytes(24).toString("base64url");
const salt = secret();
const hash = scryptSync(password, salt, 64).toString("hex");
const projectName = environment === "production" ? "dev-estates" : "dev-estates-staging";
const upstreamHost = `${projectName}-app`;
mkdirSync(".auth", { recursive: true, mode: 0o700 });
writeFileSync(`.env.vps-${environment}`, [
  `COMPOSE_PROJECT_NAME=${projectName}`,
  `ESTATE_DOMAIN=${domain}`,
  `ESTATE_PUBLIC_ORIGIN=https://${domain}`,
  `ESTATE_ALLOWED_IPS=${ip}`,
  `DEV_FARMS_UPSTREAM_HOST=${upstreamHost}`,
  `ESTATE_DB_PASSWORD=${secret()}`,
  `POSTGRES_PASSWORD=${secret()}`,
  "ESTATE_ADMIN_USERNAME=Admin",
  `ESTATE_ADMIN_PASSWORD_HASH=${salt}:${hash}`,
  `ESTATE_SESSION_SECRET=${secret()}`,
  "",
].join("\n"), { flag: "wx", mode: 0o600 });
writeFileSync(`.auth/VPS-${environment}.txt`, `Username: Admin\nPassword: ${password}\n`, { flag: "wx", mode: 0o600 });
console.log(`Created separate ${environment} settings and a private initial login under .auth/.`);
