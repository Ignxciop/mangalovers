/**
 * Borra TODAS las series que solo pertenecen a Manhwaweb, sus datos y el provider.
 * Ejecutar DESPUÉS de separar-manhwaweb.js. No se puede deshacer sin respaldo.
 *
 *   node src/scripts/borrar-manhwaweb.js             -> simulación
 *   node src/scripts/borrar-manhwaweb.js --execute   -> borra todo
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.LOG_LEVEL = "warn";
const { prisma } = await import("../config/prisma.js");

const EXECUTE = process.argv.includes("--execute");
const BATCH = 50;

async function main() {
  const onlyManhwaweb = { providerSeries: { some: { provider: { name: "manhwaweb" } }, every: { provider: { name: "manhwaweb" } } } };

  // Solo frena si aún hay series Manhwaweb vinculadas con otras
  const linked = await prisma.seriesRelation.count({
    where: {
      OR: [
        { primarySeries: onlyManhwaweb, fallbackSeries: { NOT: onlyManhwaweb } },
        { fallbackSeries: onlyManhwaweb, primarySeries: { NOT: onlyManhwaweb } },
      ],
    },
  });
  if (linked) {
    throw new Error(`Hay ${linked} vínculos entre Manhwaweb y otras series. Ejecuta primero separar-manhwaweb.js --execute`);
  }

  const targets = await prisma.series.findMany({
    where: onlyManhwaweb,
    select: { id: true, name: true, _count: { select: { favorites: true } } },
    orderBy: { favorites: { _count: "desc" } },
  });
  const ids = targets.map((s) => s.id);

  const [reads, comments] = await Promise.all([
    prisma.userChapterRead.count({ where: { chapter: { seriesId: { in: ids } } } }),
    prisma.comment.count({ where: { OR: [{ seriesId: { in: ids } }, { chapter: { seriesId: { in: ids } } }] } }),
  ]);
  const withFavorites = targets.filter((s) => s._count.favorites > 0);

  const summary = [
    `=== ${EXECUTE ? "EJECUCIÓN" : "SIMULACIÓN (no se borra nada)"} ===`,
    `Series Manhwaweb a borrar: ${ids.length}`,
    `Se pierden: favoritos=${withFavorites.reduce((n, s) => n + s._count.favorites, 0)} (en ${withFavorites.length} series) lecturas=${reads} comentarios=${comments}`,
  ].join("\n");
  console.log(summary);

  const lines = withFavorites.map((s) => `#${s.id} favoritos=${s._count.favorites} ${s.name}`);
  console.log(`\n${lines.slice(0, 30).join("\n")}`);
  const file = join(tmpdir(), `borrar-manhwaweb-${Date.now()}.txt`);
  writeFileSync(file, [summary, "", ...lines].join("\n"));
  console.log(`\nLista de series con favoritos en: ${file}`);

  if (!EXECUTE) return;

  // Impide que el scraper vuelva a crearlas
  const config = await prisma.scraperConfig.findFirst();
  if (config) {
    await prisma.scraperConfig.update({
      where: { id: config.id },
      data: { enabledProviders: config.enabledProviders.filter((p) => p !== "manhwaweb") },
    });
  }

  for (let i = 0; i < ids.length; i += BATCH) {
    const batch = ids.slice(i, i + BATCH);
    // Capítulos, páginas, favoritos, lecturas y comentarios caen en cascada; los géneros no
    await prisma.$transaction([
      prisma.seriesGenre.deleteMany({ where: { seriesId: { in: batch } } }),
      prisma.series.deleteMany({ where: { id: { in: batch } } }),
    ]);
    console.log(`Borradas ${Math.min(i + BATCH, ids.length)}/${ids.length}`);
  }

  // Elimina el provider y cualquier enlace suelto que le quede
  await prisma.provider.deleteMany({ where: { name: "manhwaweb" } });
  console.log("Provider manhwaweb eliminado. Reinicia el backend.");
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());