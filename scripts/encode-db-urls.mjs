import { readFileSync, writeFileSync } from "fs";
import { config } from "dotenv";

config({ path: ".env.local" });

function encodeDbUrl(rawUrl) {
  if (!rawUrl) return null;
  // Find the scheme
  const schemeEnd = rawUrl.indexOf("://");
  if (schemeEnd === -1) return null;
  const scheme = rawUrl.slice(0, schemeEnd + 3);
  const rest = rawUrl.slice(schemeEnd + 3);

  // Find user:password@host by splitting on the LAST @ sign
  const atIdx = rest.lastIndexOf("@");
  if (atIdx === -1) return null;

  const userInfo = rest.slice(0, atIdx);
  const hostAndDb = rest.slice(atIdx + 1);

  // Split user:password on first colon
  const colonIdx = userInfo.indexOf(":");
  if (colonIdx === -1) return null;

  const user = userInfo.slice(0, colonIdx);
  const password = userInfo.slice(colonIdx + 1);

  const encodedPassword = encodeURIComponent(password);
  return `${scheme}${user}:${encodedPassword}@${hostAndDb}`;
}

const directEncoded = encodeDbUrl(process.env.DIRECT_URL);
const pooledEncoded = encodeDbUrl(process.env.DATABASE_URL);

console.log("DIRECT_URL encoded:", directEncoded ? "✓" : "✗ (already clean or missing)");
console.log("DATABASE_URL encoded:", pooledEncoded ? "✓" : "✗ (already clean or missing)");

// Verify they parse
try {
  new URL(directEncoded);
  console.log("DIRECT_URL parses OK");
} catch (e) {
  console.log("DIRECT_URL still broken:", e.message);
}
try {
  new URL(pooledEncoded);
  console.log("DATABASE_URL parses OK");
} catch (e) {
  console.log("DATABASE_URL still broken:", e.message);
}

let envContent = readFileSync(".env.local", "utf8");
if (pooledEncoded) {
  envContent = envContent.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL="${pooledEncoded}"`);
}
if (directEncoded) {
  envContent = envContent.replace(/^DIRECT_URL=.*$/m, `DIRECT_URL="${directEncoded}"`);
}
writeFileSync(".env.local", envContent);
console.log("\n.env.local updated with URL-encoded passwords.");
