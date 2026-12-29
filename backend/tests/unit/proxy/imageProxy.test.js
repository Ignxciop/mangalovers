import { describe, it, expect } from "vitest";
import { needsProxy, validateUpstreamUrl } from "../../../src/proxy/imageProxy.js";

describe("imageProxy: validación de destinos", () => {
    it("acepta el dominio bloqueado y sus subdominios", () => {
        expect(needsProxy("https://img1mw.xyz/capitulo/1.jpg")).toBe(true);
        expect(needsProxy("http://cdn.img1mw.xyz/capitulo/1.webp")).toBe(true);
    });

    it("rechaza dominios parecidos, IPs privadas y esquemas peligrosos", () => {
        expect(needsProxy("https://img1mw.xyz.evil.com/a.jpg")).toBe(false);
        expect(needsProxy("http://127.0.0.1:4008/api/health")).toBe(false);
        expect(needsProxy("file:///etc/passwd")).toBe(false);
        expect(needsProxy("https://user:pass@img1mw.xyz/a.jpg")).toBe(false);
    });

    it("normaliza URLs relativas solo si el destino sigue permitido", () => {
        const resolved = validateUpstreamUrl("/img/2.jpg", "https://img1mw.xyz/leer/1");
        expect(resolved.toString()).toBe("https://img1mw.xyz/img/2.jpg");

        expect(() => validateUpstreamUrl("//evil.com/a.jpg", "https://img1mw.xyz/leer/1"))
            .toThrowError(/no permitido/);
    });

    it("rechaza una redirección hacia la red interna", () => {
        let error;
        try {
            validateUpstreamUrl("http://169.254.169.254/latest/meta-data/", "https://img1mw.xyz/");
        } catch (err) {
            error = err;
        }
        expect(error?.statusCode).toBe(403);
    });
});
