import { prisma } from "../../config/prisma.js";
import { fetchOlympusChapterPages } from "./olympus/pages_scraper.js";
import { fetchReaderPages } from "./leermangaesp/pages_scraper.js";

async function fetchPagesFrom(providerChapter, chapter) {
  const providerSeries = await prisma.providerSeries.findFirst({
    where: { providerId: providerChapter.providerId, seriesId: chapter.seriesId },
    select: { slug: true, url: true },
  });

  if (providerChapter.provider.name === "olympus") {
    if (!providerSeries?.slug) throw new Error("La serie no tiene slug de Olympus");
    return fetchOlympusChapterPages(providerSeries.slug, providerChapter.externalName ?? chapter.name);
  }

  if (providerChapter.provider.name === "leermangaesp") {
    const chapterNumber = providerChapter.externalId.split("-").slice(1).join("-").replace(/\.0+$/, "");
    if (!providerSeries?.url || !chapterNumber) throw new Error("Faltan datos de LeermangaEsp");
    return fetchReaderPages(providerSeries.url, chapterNumber);
  }

  throw new Error(`Provider ${providerChapter.provider.name} no soportado`);
}

/**
 * Vuelve a descargar las páginas de un capítulo. El capítulo no se borra ni se
 * recrea (lecturas, progreso y comentarios se conservan) y las páginas antiguas
 * solo se reemplazan cuando ya se obtuvieron las nuevas.
 */
export async function rescrapeChapter(chapterId) {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: {
      providerChapters: {
        include: { provider: true },
        orderBy: { provider: { priority: "asc" } },
      },
    },
  });

  if (!chapter) {
    throw Object.assign(new Error(`Capítulo ${chapterId} no encontrado`), { statusCode: 404 });
  }
  if (chapter.providerChapters.length === 0) {
    throw Object.assign(new Error(`Capítulo ${chapterId} no tiene ProviderChapter asociado`), { statusCode: 400 });
  }

  const failures = [];

  for (const providerChapter of chapter.providerChapters) {
    const provider = providerChapter.provider.name;
    try {
      const pages = await fetchPagesFrom(providerChapter, chapter);
      if (!pages?.length) {
        failures.push(`${provider}: sin páginas`);
        continue;
      }

      await prisma.$transaction([
        prisma.page.deleteMany({ where: { chapterId } }),
        prisma.page.createMany({ data: pages.map((url) => ({ url, chapterId })), skipDuplicates: true }),
        prisma.chapter.update({ where: { id: chapterId }, data: { pagesScraped: true } }),
      ]);

      return { success: true, pagesCount: pages.length, provider };
    } catch (error) {
      failures.push(`${provider}: ${error.message}`);
    }
  }

  return { success: false, pagesCount: 0, message: `Se conservaron las páginas anteriores (${failures.join("; ")})` };
}
