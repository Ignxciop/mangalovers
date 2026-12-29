/**
 * Separa las series Manhwaweb de sus clusters (SeriesRelation).
 *
 *   node src/scripts/separar-manhwaweb.js                      -> simulación (no escribe)
 *   node src/scripts/separar-manhwaweb.js --series=123         -> solo el cluster de esa serie
 *   node src/scripts/separar-manhwaweb.js --execute            -> aplica cambios
 *
 * Por cada cluster con Manhwaweb y al menos otro provider:
 *   1. Guarda como lecturas reales las que hoy solo se ven por el vínculo.
 *   2. Mueve los comentarios a la nueva principal (los de capítulos sin equivalente se quedan).
 *   3. Mueve el favorito a la nueva principal (Olympus > LeermangaEsp).
 *   4. Desvincula Manhwaweb y mantiene vinculadas las demás entre sí.
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.LOG_LEVEL = "warn"; // evita el log de cada query
const { prisma } = await import("../config/prisma.js");
const { updateSeriesMetadata } = await import("../manga/scrapers/updateSeriesMetadata.js");
const { normalizeCoverUrl } = await import("../manga/coverUrl.js");

const EXECUTE = process.argv.includes("--execute");
const ONLY = process.argv.find((a) => a.startsWith("--series="))?.split("=")[1];
const ORDER = ["olympus", "leermangaesp"];

const rank = (s) => {
  const found = ORDER.findIndex((p) => s.providers.includes(p));
  return found === -1 ? ORDER.length : found;
};
const isManhwaweb = (s) => s.providers.length === 1 && s.providers[0] === "manhwaweb";
const label = (s) => `#${s.id} [${s.providers.join("+") || "sin provider"}] ${s.name}`;

async function loadClusters() {
  const relations = await prisma.seriesRelation.findMany();
  const parent = new Map();
  const find = (x) => {
    if (!parent.has(x)) parent.set(x, x);
    while (parent.get(x) !== x) x = parent.get(x);
    return x;
  };
  for (const r of relations) parent.set(find(r.fallbackSeriesId), find(r.primarySeriesId));

  const series = await prisma.series.findMany({
    where: { id: { in: [...parent.keys()] } },
    select: {
      id: true, name: true, slug: true, cover: true,
      providerSeries: { select: { provider: { select: { name: true } } } },
    },
  });

  const clusters = new Map();
  for (const s of series) {
    const root = find(s.id);
    if (!clusters.has(root)) clusters.set(root, { members: [], relations: [] });
    clusters.get(root).members.push({ ...s, providers: s.providerSeries.map((p) => p.provider.name) });
  }
  for (const r of relations) clusters.get(find(r.primarySeriesId))?.relations.push(r);
  return [...clusters.values()];
}

async function plan({ members, relations }) {
  const ids = members.map((m) => m.id);
  const keep = members.filter((m) => !isManhwaweb(m)).sort((a, b) => rank(a) - rank(b) || a.id - b.id);
  const removed = members.filter(isManhwaweb);
  const primary = keep[0];

  const [chapters, reads, favorites, comments] = await Promise.all([
    prisma.chapter.findMany({ where: { seriesId: { in: ids } }, select: { id: true, name: true, number: true, seriesId: true } }),
    prisma.userChapterRead.findMany({ where: { chapter: { seriesId: { in: ids } } } }),
    prisma.userFavorite.findMany({ where: { seriesId: { in: ids } }, orderBy: { updatedAt: "desc" } }),
    prisma.comment.findMany({
      where: { OR: [{ seriesId: { in: removed.map((m) => m.id) } }, { chapter: { seriesId: { in: removed.map((m) => m.id) } } }] },
      select: { id: true, seriesId: true, chapter: { select: { number: true } } },
    }),
  ]);
  const chapterById = new Map(chapters.map((c) => [c.id, c]));

  // Lecturas: misma regla que getReadChapterIds (mismo nombre, o número <= máximo leído)
  const byUser = new Map();
  for (const r of reads) {
    if (!byUser.has(r.userId)) byUser.set(r.userId, []);
    byUser.get(r.userId).push(r);
  }
  const newReads = [];
  for (const [userId, userReads] of byUser) {
    const have = new Set(userReads.map((r) => r.chapterId));
    const names = new Set(userReads.map((r) => chapterById.get(r.chapterId).name));
    const max = userReads.reduce((n, r) => Math.max(n, chapterById.get(r.chapterId).number ?? 0), 0);
    // Fecha antigua para no alterar rachas ni rankings del período actual
    const createdAt = userReads.reduce((d, r) => (r.createdAt < d ? r.createdAt : d), userReads[0].createdAt);
    for (const ch of chapters) {
      if (have.has(ch.id)) continue;
      if (names.has(ch.name) || (ch.number && ch.number <= max)) newReads.push({ userId, chapterId: ch.id, createdAt });
    }
  }

  // Favoritos: uno por usuario, en la nueva principal (se usa el estado más reciente)
  const favByUser = new Map();
  for (const f of favorites) {
    const current = favByUser.get(f.userId);
    if (!current) favByUser.set(f.userId, { userId: f.userId, status: f.status, createdAt: f.createdAt, updatedAt: f.updatedAt });
    else if (f.createdAt < current.createdAt) current.createdAt = f.createdAt;
  }
  const moved = favorites.filter((f) => f.seriesId !== primary.id).length;

  // Aviso: la nueva principal (con sus vinculadas) llega menos lejos que Manhwaweb
  const lastNumber = (list) => {
    const wanted = new Set(list.map((m) => m.id));
    return chapters.reduce((n, c) => (wanted.has(c.seriesId) ? Math.max(n, c.number ?? 0) : n), 0);
  };
  const lastKept = lastNumber(keep);
  const lastRemoved = lastNumber(removed);

  // Comentarios: los de serie van a la principal; los de capítulo, al mismo número si existe
  const commentMoves = [];
  let commentsLeft = 0;
  for (const c of comments) {
    if (!c.chapter) {
      commentMoves.push({ id: c.id, data: { seriesId: primary.id } });
      continue;
    }
    const target = keep
      .map((m) => chapters.find((ch) => ch.seriesId === m.id && ch.number != null && ch.number === c.chapter.number))
      .find(Boolean);
    if (target) commentMoves.push({ id: c.id, data: { chapterId: target.id } });
    else commentsLeft++;
  }

  return { ids, keep, removed, primary, relations, newReads, favByUser, moved, commentMoves, commentsLeft, lastKept, lastRemoved };
}

async function apply(p) {
  await prisma.$transaction(async (tx) => {
    if (p.newReads.length) await tx.userChapterRead.createMany({ data: p.newReads, skipDuplicates: true });

    for (const c of p.commentMoves) {
      await tx.comment.update({ where: { id: c.id }, data: c.data });
    }

    await tx.userFavorite.deleteMany({ where: { seriesId: { in: p.ids } } });
    if (p.favByUser.size) {
      await tx.userFavorite.createMany({ data: [...p.favByUser.values()].map((f) => ({ ...f, seriesId: p.primary.id })) });
    }

    await tx.seriesRelation.deleteMany({ where: { id: { in: p.relations.map((r) => r.id) } } });
    const others = p.keep.slice(1);
    if (others.length) {
      await tx.seriesRelation.createMany({ data: others.map((o) => ({ primarySeriesId: p.primary.id, fallbackSeriesId: o.id })) });
    }

    const cover = normalizeCoverUrl([...p.keep, ...p.removed].map((m) => m.cover).find((c) => normalizeCoverUrl(c)));
    if (!normalizeCoverUrl(p.primary.cover) && cover) {
      await tx.series.update({ where: { id: p.primary.id }, data: { cover } });
    }
  }, { timeout: 120000 });

  // Recalcula contadores y fecha de último capítulo ya separados
  for (const id of p.ids) await updateSeriesMetadata(id);
}

async function main() {
  let clusters = await loadClusters();
  if (ONLY) clusters = clusters.filter((c) => c.members.some((m) => String(m.id) === ONLY || m.slug === ONLY));

  const targets = clusters.filter((c) => c.members.some(isManhwaweb) && c.members.some((m) => !isManhwaweb(m)));
  const total = { clusters: targets.length, favoritosMovidos: 0, lecturasGuardadas: 0, comentariosMovidos: 0, comentariosSinCapitulo: 0, errores: 0 };
  const detail = [];
  const behind = [];

  for (const cluster of targets) {
    try {
      const p = await plan(cluster);
      if (EXECUTE) await apply(p);
      total.favoritosMovidos += p.moved;
      total.lecturasGuardadas += p.newReads.length;
      total.comentariosMovidos += p.commentMoves.length;
      total.comentariosSinCapitulo += p.commentsLeft;
      if (p.lastKept < p.lastRemoved) {
        behind.push({
          favoritos: p.moved,
          text: `favoritos=${p.moved} cap. ${p.lastKept} vs ${p.lastRemoved} en Manhwaweb: ${label(p.primary)}`,
        });
      }
      detail.push(
        [
          `Principal: ${label(p.primary)}`,
          ...p.keep.slice(1).map((m) => `  sigue vinculada: ${label(m)}`),
          ...p.removed.map((m) => `  se separa:       ${label(m)}`),
          `  favoritos movidos=${p.moved} lecturas=${p.newReads.length} comentarios_movidos=${p.commentMoves.length} comentarios_sin_capitulo=${p.commentsLeft}`,
        ].join("\n"),
      );
    } catch (error) {
      total.errores++;
      detail.push(`ERROR en ${cluster.members.map(label).join(" | ")}: ${error.message}`);
    }
  }

  // Casos que el script no toca, para revisarlos a mano
  const mixed = await prisma.series.findMany({
    where: { AND: [
      { providerSeries: { some: { provider: { name: "manhwaweb" } } } },
      { providerSeries: { some: { provider: { name: { not: "manhwaweb" } } } } },
    ] },
    select: { id: true, name: true },
  });

  behind.sort((a, b) => b.favoritos - a.favoritos);
  const behindSummary = [
    `Clusters donde la nueva principal tiene MENOS capítulos que Manhwaweb: ${behind.length}`,
    `Favoritos afectados: ${behind.reduce((n, b) => n + b.favoritos, 0)}`,
  ].join("\n");

  const mode = EXECUTE ? "EJECUCIÓN" : "SIMULACIÓN (no se escribió nada)";
  const summary = `=== ${mode} ===\n${JSON.stringify(total, null, 2)}\nSeries con Manhwaweb y otro provider en la MISMA fila (no se tocan): ${mixed.length}`;
  const file = join(tmpdir(), `separar-manhwaweb-${EXECUTE ? "ejecucion" : "simulacion"}-${Date.now()}.txt`);
  writeFileSync(file, [summary, ...mixed.map((s) => `  mixta: #${s.id} ${s.name}`), "", behindSummary, ...behind.map((b) => b.text), "", ...detail].join("\n"));

  console.log(summary);
  console.log(`\n${behindSummary}`);
  console.log(behind.slice(0, 30).map((b) => b.text).join("\n"));
  const errors = detail.filter((d) => d.startsWith("ERROR"));
  if (errors.length) console.log(`\n${errors.join("\n")}`);
  console.log(`\nDetalle completo en: ${file}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());