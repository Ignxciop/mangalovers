import { describe, it, expect } from "vitest";
import { normalizeCoverUrl, isResolvableCoverUrl } from "../../src/manga/coverUrl.js";

describe("normalizeCoverUrl", () => {
  it("convierte ruta relativa de olympus a URL absoluta", () => {
    expect(
      normalizeCoverUrl("/img/240/LhugMCKNuqtRzazWiNzMtqcnjdBri8oSEtjBbYT4sFdVN96SGP_3pohmaiX5KcRUGBiv1OhmUwCF_mOmCqVP.webp"),
    ).toBe(
      "https://zonaolympus.milkchoco.online/img/240/LhugMCKNuqtRzazWiNzMtqcnjdBri8oSEtjBbYT4sFdVN96SGP_3pohmaiX5KcRUGBiv1OhmUwCF_mOmCqVP.webp",
    );
  });

  it("conserva URL absoluta de olympus", () => {
    const url = "https://zonaolympus.milkchoco.online/img/360/cover.webp";
    expect(normalizeCoverUrl(url)).toBe(url);
  });

  it("conserva URL absoluta de leermangaesp", () => {
    const url = "https://images.mangalect.org/file/leermangaesp/portadas/Rebuild_World.webp";
    expect(normalizeCoverUrl(url)).toBe(url);
  });

  it("conserva URL absoluta de proveedor autorizado conocido", () => {
    const url = "https://dashboard.olympusbiblioteca.com/storage/covers/abc.jpg";
    expect(normalizeCoverUrl(url)).toBe(url);
  });

  it("devuelve null para cover nulo o vacio", () => {
    expect(normalizeCoverUrl(null)).toBeNull();
    expect(normalizeCoverUrl(undefined)).toBeNull();
    expect(normalizeCoverUrl("")).toBeNull();
    expect(normalizeCoverUrl("   ")).toBeNull();
  });

  it("devuelve null para URL malformada", () => {
    expect(normalizeCoverUrl("http://")).toBeNull();
    expect(normalizeCoverUrl("notaurl")).toBeNull();
  });

  it("rechaza protocolos no permitidos", () => {
    expect(normalizeCoverUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeCoverUrl("data:image/png;base64,abc")).toBeNull();
    expect(normalizeCoverUrl("file:///etc/passwd")).toBeNull();
  });

  it("rechaza rutas relativas que no son de imagen", () => {
    expect(normalizeCoverUrl("/api/secret")).toBeNull();
  });

  it("conserva URL absoluta de host externo no listado (no la rompe)", () => {
    const url = "https://cdn.example.com/covers/a.webp";
    expect(normalizeCoverUrl(url)).toBe(url);
  });
});

describe("isResolvableCoverUrl", () => {
  it("acepta rutas e http validas", () => {
    expect(isResolvableCoverUrl("/img/240/a.webp")).toBe(true);
    expect(isResolvableCoverUrl("https://images.mangalect.org/file/leermangaesp/portadas/a.webp")).toBe(true);
  });

  it("rechaza invalidas", () => {
    expect(isResolvableCoverUrl("javascript:alert(1)")).toBe(false);
    expect(isResolvableCoverUrl(null)).toBe(false);
  });
});
