import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { normalizeCoverUrl, isResolvableCoverUrl, isAllowedImageHost, getAllowedImageHosts } from "../../src/manga/coverUrl.js";

const ORIGINAL_ENV = process.env.OLYMPUS_IMAGE_HOST;

beforeEach(() => {
  delete process.env.OLYMPUS_IMAGE_HOST;
});

afterEach(() => {
  if (ORIGINAL_ENV === undefined) delete process.env.OLYMPUS_IMAGE_HOST;
  else process.env.OLYMPUS_IMAGE_HOST = ORIGINAL_ENV;
});

describe("normalizeCoverUrl", () => {
  it("convierte ruta relativa de olympus a URL absoluta", () => {
    expect(
      normalizeCoverUrl("/img/240/LhugMCKNuqtRzazWiNzMtqcnjdBri8oSEtjBbYT4sFdVN96SGP_3pohmaiX5KcRUGBiv1OhmUwCF_mOmCqVP.webp"),
    ).toBe(
      "https://zonaolympus.milkchoco.online/img/240/LhugMCKNuqtRzazWiNzMtqcnjdBri8oSEtjBbYT4sFdVN96SGP_3pohmaiX5KcRUGBiv1OhmUwCF_mOmCqVP.webp",
    );
  });

  it("acepta URL autorizada de olympus", () => {
    const url = "https://zonaolympus.milkchoco.online/img/360/cover.webp";
    expect(normalizeCoverUrl(url)).toBe(url);
  });

  it("acepta URL autorizada de mangalect (imagenes reales)", () => {
    const url = "https://images.mangalect.org/file/leermangaesp/portadas/Rebuild_World.webp";
    expect(normalizeCoverUrl(url)).toBe(url);
  });

  it("acepta covers legacy reales detectados en BD de producción", () => {
    expect(
      normalizeCoverUrl("https://images.leermangaesp.net/portadas/kaoru-hana-wa-rin-to-saku.webp"),
    ).toBe("https://images.leermangaesp.net/portadas/kaoru-hana-wa-rin-to-saku.webp");
    expect(
      normalizeCoverUrl("https://imagizer.imageshack.com/img924/1234/abcd.jpg"),
    ).toBe("https://imagizer.imageshack.com/img924/1234/abcd.jpg");
    expect(
      normalizeCoverUrl("https://dashboard.olympusbiblioteca.com/storage/covers/123.jpg"),
    ).toBe("https://dashboard.olympusbiblioteca.com/storage/covers/123.jpg");
    expect(
      normalizeCoverUrl("https://media.imagesolymp.xyz/cover.jpg"),
    ).toBe("https://media.imagesolymp.xyz/cover.jpg");
    expect(
      normalizeCoverUrl("https://otakuteca.com/images/books/cover.jpg"),
    ).toBe("https://otakuteca.com/images/books/cover.jpg");
    expect(
      normalizeCoverUrl("https://cdn.shademanga.com/covers/cover.jpg"),
    ).toBe("https://cdn.shademanga.com/covers/cover.jpg");
  });

  it("rechaza URL de infraestructura propia no autorizada para covers externos", () => {
    const url = "https://mangalovers.club/uploads/covers/cover.webp";
    expect(normalizeCoverUrl(url)).toBeNull();
  });

  it("rechaza subdominio no autorizado por defecto (solo host concreto)", () => {
    expect(normalizeCoverUrl("https://cdn.images.mangalect.org/file/leermangaesp/portadas/a.webp")).toBeNull();
    expect(normalizeCoverUrl("https://sub.zonaolympus.milkchoco.online/img/240/a.webp")).toBeNull();
  });

  it("rechaza dominio externo no autorizado", () => {
    expect(normalizeCoverUrl("https://evil.com/img.jpg")).toBeNull();
    expect(normalizeCoverUrl("https://cdn.example.com/covers/a.webp")).toBeNull();
  });

  it("rechaza dominio que contiene el nombre de un proveedor pero no pertenece", () => {
    expect(normalizeCoverUrl("https://mangalect.org.evil.com/cover.webp")).toBeNull();
    expect(normalizeCoverUrl("https://notzonaolympus.milkchoco.online/img/a.webp")).toBeNull();
    expect(normalizeCoverUrl("https://olympusxyz.com.attacker.net/cover.webp")).toBeNull();
  });

  it("rechaza subdominio no autorizado por host no listado", () => {
    expect(normalizeCoverUrl("https://evil.mangalectXorg.com/cover.webp")).toBeNull();
  });

  it("rechaza URL con credenciales", () => {
    expect(normalizeCoverUrl("https://user:pass@images.mangalect.org/file/a.webp")).toBeNull();
  });

  it("rechaza puerto inesperado", () => {
    expect(normalizeCoverUrl("https://images.mangalect.org:8080/file/a.webp")).toBeNull();
    expect(normalizeCoverUrl("https://zonaolympus.milkchoco.online:8443/img/240/a.webp")).toBeNull();
  });

  it("rechaza protocolo no permitido", () => {
    expect(normalizeCoverUrl("ftp://images.mangalect.org/file/a.webp")).toBeNull();
    expect(normalizeCoverUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeCoverUrl("data:image/png;base64,abc")).toBeNull();
    expect(normalizeCoverUrl("file:///etc/passwd")).toBeNull();
  });

  it("maneja URL relativa valida resolviendola contra host autorizado de olympus", () => {
    expect(normalizeCoverUrl("/img/240/a.webp")).toBe("https://zonaolympus.milkchoco.online/img/240/a.webp");
  });

  it("rechaza URL relativa que no puede resolverse de forma segura", () => {
    expect(normalizeCoverUrl("/api/secret")).toBeNull();
    expect(normalizeCoverUrl("portadas/a.webp")).toBeNull();
    expect(normalizeCoverUrl("../img/a.webp")).toBeNull();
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

  it("normaliza URL con // a https y valida host", () => {
    expect(normalizeCoverUrl("//images.mangalect.org/file/leermangaesp/portadas/a.webp")).toBe(
      "https://images.mangalect.org/file/leermangaesp/portadas/a.webp",
    );
    expect(normalizeCoverUrl("//evil.com/a.webp")).toBeNull();
  });

  it("permite puertos por defecto explicitos", () => {
    expect(normalizeCoverUrl("https://images.mangalect.org:443/file/a.webp")).toBe("https://images.mangalect.org/file/a.webp");
    expect(normalizeCoverUrl("http://images.mangalect.org:80/file/a.webp")).toBe("http://images.mangalect.org/file/a.webp");
  });
});

describe("isResolvableCoverUrl", () => {
  it("acepta solo dominios autorizados", () => {
    expect(isResolvableCoverUrl("/img/240/a.webp")).toBe(true);
    expect(isResolvableCoverUrl("https://images.mangalect.org/file/leermangaesp/portadas/a.webp")).toBe(true);
    expect(isResolvableCoverUrl("https://evil.com/a.webp")).toBe(false);
    expect(isResolvableCoverUrl("https://cdn.images.mangalect.org/file/a.webp")).toBe(false);
  });
});

describe("isAllowedImageHost", () => {
  it("valida host exacto (sin abrir subdominios por defecto)", () => {
    expect(isAllowedImageHost("zonaolympus.milkchoco.online")).toBe(true);
    expect(isAllowedImageHost("images.mangalect.org")).toBe(true);
    expect(isAllowedImageHost("images.leermangaesp.net")).toBe(true);
    expect(isAllowedImageHost("imagizer.imageshack.com")).toBe(true);
    expect(isAllowedImageHost("sub.zonaolympus.milkchoco.online")).toBe(false);
    expect(isAllowedImageHost("cdn.images.mangalect.org")).toBe(false);
    expect(isAllowedImageHost("mangalect.org.evil.com")).toBe(false);
  });

  it("expone lista de hosts autorizados reales detectados", () => {
    const hosts = getAllowedImageHosts();
    expect(hosts).toEqual(expect.arrayContaining([
      "zonaolympus.milkchoco.online",
      "images.mangalect.org",
      "images.leermangaesp.net",
      "imagizer.imageshack.com",
      "dashboard.olympusbiblioteca.com",
      "media.imagesolymp.xyz",
      "otakuteca.com",
      "cdn.shademanga.com",
    ]));
    expect(hosts).not.toContain("mangalect.org");
    expect(hosts).not.toContain("leermangaesp.net");
  });

  it("no hereda hosts configurados por entorno como allowlist global implicita", () => {
    process.env.ALLOWED_COVER_HOSTS = "cdn.images.mangalect.org";
    expect(isAllowedImageHost("cdn.images.mangalect.org")).toBe(true);
    expect(getAllowedImageHosts()).not.toContain("cdn.images.mangalect.org");
  });
});
