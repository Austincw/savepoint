/**
 * Read and close user reports (owner only; there is no moderation UI yet).
 *
 *   pnpm reports:list              open reports, oldest first
 *   pnpm reports:list --all        every report
 *   pnpm reports:handle <id>       mark handled  (you dealt with it)
 *   pnpm reports:handle <id> dismiss   mark dismissed (nothing to do)
 *
 * Reads the database named by DATABASE_URL (.env.local = dev). For production, pull the
 * production env into a temporary file and point --env-file at it, then delete the file.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { terminalSafe } from "../src/lib/terminal-safe";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

// Everything users wrote is escaped before it reaches the terminal
const clip = (text: unknown, max = 400) => {
  const s = terminalSafe(text);
  return s.length > max ? `${s.slice(0, max)}…` : s;
};

async function list(all: boolean) {
  const reports = await prisma.report.findMany({
    where: all ? {} : { status: "OPEN" },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  if (reports.length === 0) {
    console.log(all ? "No reports." : "No open reports.");
    return;
  }

  const ids = [...new Set(reports.flatMap((r) => [r.reporterId, r.targetUserId].filter(Boolean) as string[]))];
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, username: true } });
  const name = (id: string | null) => (id ? `@${terminalSafe(users.find((u) => u.id === id)?.username ?? id)}` : "(unknown)");

  for (const r of reports) {
    const same = reports.filter((o) => o.targetType === r.targetType && o.targetId === r.targetId).length;
    console.log("─".repeat(72));
    console.log(`${r.id}  ${r.status}  ${r.createdAt.toISOString().slice(0, 16).replace("T", " ")}`);
    console.log(`${r.targetType} ${r.targetId}  by ${name(r.targetUserId)}  reported by ${name(r.reporterId)}  (${same} report${same === 1 ? "" : "s"} on this item)`);
    console.log(`Reason: ${r.reason}${r.details ? `  —  ${clip(r.details, 600)}` : ""}`);
    console.log(`Content: ${clip(r.snapshot)}`);
  }
  console.log("─".repeat(72));
  console.log(`${reports.length} report${reports.length === 1 ? "" : "s"}`);
}

async function handle(id: string | undefined, dismiss: boolean) {
  if (!id) {
    console.error("Usage: reports:handle <report id> [dismiss]");
    process.exit(1);
  }
  const result = await prisma.report.updateMany({
    where: { id, status: "OPEN" },
    data: { status: dismiss ? "DISMISSED" : "HANDLED", handledAt: new Date() },
  });
  console.log(result.count ? `Marked ${dismiss ? "dismissed" : "handled"}.` : "No open report with that id.");
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "list") await list(rest.includes("--all"));
  else if (command === "handle") await handle(rest.find((a) => !a.startsWith("--")), rest.includes("dismiss"));
  else {
    console.error("Commands: list [--all] | handle <id> [dismiss]");
    process.exit(1);
  }
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
