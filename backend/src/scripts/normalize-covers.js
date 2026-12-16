import { prisma } from "../config/prisma.js";
import { normalizeCoverUrl } from "../manga/coverUrl.js";

async function main() {
  const series = await prisma.series.findMany({
    select: { id: true, name: true, cover: true },
  });

  let scanned = 0;
  let updated = 0;
  let unchanged = 0;
  let nulledInvalid = 0;
  const examples = [];

  for (const row of series) {
    scanned += 1;
    const current = row.cover;
    if (current == null || String(current).trim() === "") {
      unchanged += 1;
      continue;
    }

    const normalized = normalizeCoverUrl(current);
    if (normalized === current) {
      unchanged += 1;
      continue;
    }

    if (normalized == null) {
      nulledInvalid += 1;
      examples.push({ id: row.id, name: row.name, from: current, to: null });
      continue;
    }

    await prisma.series.update({
      where: { id: row.id },
      data: { cover: normalized },
    });
    updated += 1;
    if (examples.length < 10) {
      examples.push({ id: row.id, name: row.name, from: current, to: normalized });
    }
  }

  console.log(JSON.stringify({ scanned, updated, unchanged, nulledInvalid, examples }, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
