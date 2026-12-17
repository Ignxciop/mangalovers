import { prisma } from "../config/prisma.js";
import { normalizeCoverUrl } from "../manga/coverUrl.js";

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const dryRun = !apply;

async function main() {
  const series = await prisma.series.findMany({
    select: { id: true, name: true, cover: true },
    orderBy: { id: "asc" },
  });

  let scanned = 0;
  let valid = 0;
  let invalid = 0;
  let changed = 0;
  let nulled = 0;
  const examples = [];

  const updates = [];

  for (const row of series) {
    scanned += 1;
    const current = row.cover;
    if (current == null || String(current).trim() === "") {
      valid += 1;
      continue;
    }

    const normalized = normalizeCoverUrl(current);

    if (normalized === current) {
      valid += 1;
      continue;
    }

    if (normalized == null) {
      invalid += 1;
      nulled += 1;
      changed += 1;
      updates.push({ id: row.id, data: { cover: null } });
      if (examples.length < 20) examples.push({ id: row.id, name: row.name, from: current, to: null, reason: "invalid_or_unauthorized" });
      continue;
    }

    // normalized to a different but valid authorized URL (e.g. relative -> absolute)
    invalid += 1;
    changed += 1;
    updates.push({ id: row.id, data: { cover: normalized } });
    if (examples.length < 20) examples.push({ id: row.id, name: row.name, from: current, to: normalized, reason: "normalized" });
  }

  if (!dryRun && updates.length > 0) {
    const chunkSize = 100;
    for (let i = 0; i < updates.length; i += chunkSize) {
      const chunk = updates.slice(i, i + chunkSize);
      await prisma.$transaction(
        chunk.map((u) => prisma.series.update({ where: { id: u.id }, data: u.data })),
      );
    }
  }

  console.log(JSON.stringify({
    dryRun,
    scanned,
    valid,
    invalid,
    changed,
    nulled,
    normalized: changed - nulled,
    plannedUpdates: updates.length,
    examples,
  }, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
