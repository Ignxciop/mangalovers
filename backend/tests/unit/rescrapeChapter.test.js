import { describe, it, expect, vi, beforeEach } from "vitest";

const prisma = vi.hoisted(() => ({
  chapter: { findUnique: vi.fn(), update: vi.fn() },
  providerSeries: { findFirst: vi.fn() },
  page: { deleteMany: vi.fn(), createMany: vi.fn() },
  $transaction: vi.fn(),
}));
const fetchPages = vi.hoisted(() => vi.fn());

vi.mock("../../src/config/prisma.js", () => ({ prisma }));
vi.mock("../../src/manga/scrapers/olympus/pages_scraper.js", () => ({ fetchOlympusChapterPages: fetchPages }));
vi.mock("../../src/manga/scrapers/leermangaesp/pages_scraper.js", () => ({ fetchReaderPages: vi.fn() }));

const { rescrapeChapter } = await import("../../src/manga/scrapers/rescrapeChapter.js");

describe("rescrapeChapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.chapter.findUnique.mockResolvedValue({
      id: 1, seriesId: 2, name: "5",
      providerChapters: [{ providerId: 3, externalName: null, provider: { name: "olympus" } }],
    });
    prisma.providerSeries.findFirst.mockResolvedValue({ slug: "obra" });
  });

  it("reemplaza las páginas cuando obtiene nuevas", async () => {
    fetchPages.mockResolvedValue(["a.jpg", "b.jpg"]);
    await expect(rescrapeChapter(1)).resolves.toMatchObject({ success: true, pagesCount: 2 });
    expect(prisma.page.deleteMany).toHaveBeenCalledWith({ where: { chapterId: 1 } });
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it.each([
    ["no devuelve páginas", () => fetchPages.mockResolvedValue([])],
    ["falla", () => fetchPages.mockRejectedValue(new Error("403"))],
  ])("conserva las páginas si el provider %s", async (_, arrange) => {
    arrange();
    await expect(rescrapeChapter(1)).resolves.toMatchObject({ success: false });
    expect(prisma.page.deleteMany).not.toHaveBeenCalled();
  });
});
