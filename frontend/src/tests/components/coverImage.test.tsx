import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { CoverImage } from "@/components/coverImage";

const originalIntersectionObserver = (globalThis as unknown as { IntersectionObserver?: unknown }).IntersectionObserver;

beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
        observe() {}
        disconnect() {}
        unobserve() {}
    } as unknown as typeof IntersectionObserver;
});

afterEach(() => {
    vi.unstubAllGlobals();
    (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = originalIntersectionObserver as unknown as typeof IntersectionObserver;
    vi.useRealTimers();
});

function getImg(container: HTMLElement) {
    const img = container.querySelector("img");
    if (!img) throw new Error("img not found");
    return img;
}

it("reintenta con cache-busting y espera creciente antes de agotarse", async () => {
    const { container } = render(
        <div className="relative aspect-[2/3]">
            <CoverImage src="https://img.example/cover.jpg" alt="portada" priority />
        </div>,
    );

    const img0 = getImg(container);
    expect(img0.getAttribute("src")).toBe("https://img.example/cover.jpg");

    act(() => {
        fireEvent.error(img0);
    });
    await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
    });
    expect(getImg(container).getAttribute("src")).toContain("r=1");

    act(() => {
        fireEvent.error(getImg(container));
    });
    await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
    });
    expect(getImg(container).getAttribute("src")).toContain("r=2");

    act(() => {
        fireEvent.error(getImg(container));
    });
    await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
    });
    expect(getImg(container).getAttribute("src")).toContain("r=3");

    act(() => {
        fireEvent.error(getImg(container));
    });

    expect(screen.getByRole("button", { name: /Reintentar carga de portada de portada/i })).toBeInTheDocument();
});

it("el boton Reintentar no dispara la navegacion del enlace contenedor", async () => {
    const onNavigate = vi.fn((e: React.MouseEvent) => e.preventDefault());

    render(
        <a href="/manga/one-piece" onClick={onNavigate}>
            <div className="relative aspect-[2/3]">
                <CoverImage src="https://img.example/cover.jpg" alt="One Piece" priority />
            </div>
        </a>,
    );

    for (let i = 0; i < 4; i++) {
        const img = screen.getByAltText("One Piece");
        act(() => {
            fireEvent.error(img);
        });
        if (i < 3) {
            await act(async () => {
                await vi.advanceTimersByTimeAsync(1000 * Math.pow(2, i));
            });
        }
    }

    const button = screen.getByRole("button", { name: /Reintentar carga de portada de One Piece/i });
    fireEvent.click(button);

    expect(onNavigate).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Reintentar carga de portada de One Piece/i })).not.toBeInTheDocument();
    expect(screen.getByAltText("One Piece").getAttribute("src")).toBe("https://img.example/cover.jpg");
});

it("no renderiza controles interactivos dentro del enlace en la estructura de card", async () => {
    const { container } = render(
        <div className="relative aspect-[2/3]">
            <CoverImage src="https://img.example/cover.jpg" alt="One Piece" priority />
            <a href="/manga/one-piece" className="absolute inset-0" aria-label="One Piece" />
        </div>,
    );

    for (let i = 0; i < 4; i++) {
        const img = screen.getByAltText("One Piece");
        act(() => {
            fireEvent.error(img);
        });
        if (i < 3) {
            await act(async () => {
                await vi.advanceTimersByTimeAsync(1000 * Math.pow(2, i));
            });
        }
    }

    const link = container.querySelector("a");
    expect(link?.querySelector("button")).toBeNull();
    expect(screen.getByRole("button", { name: /Reintentar carga de portada de One Piece/i })).toBeInTheDocument();
});


it("trata como fallida una imagen cargada con dimensiones invalidas y usa fallback", async () => {
    render(
        <div className="relative aspect-[2/3]">
            <CoverImage
                src="https://img.example/primary.jpg"
                fallbackSrcs={["https://img.example/fallback.jpg"]}
                alt="Serie"
                priority
            />
        </div>,
    );

    const img0 = screen.getByAltText("Serie");
    Object.defineProperty(img0, "naturalWidth", { value: 1, configurable: true });
    Object.defineProperty(img0, "naturalHeight", { value: 1, configurable: true });
    act(() => {
        fireEvent.load(img0);
    });

    expect(screen.getByAltText("Serie").getAttribute("src")).toBe("https://img.example/fallback.jpg");
});

it("usa la fuente alternativa cuando la principal falla", async () => {
    render(
        <div className="relative aspect-[2/3]">
            <CoverImage
                src="https://img.example/primary.jpg"
                fallbackSrcs={["https://img.example/fallback.jpg"]}
                alt="Serie"
                priority
            />
        </div>,
    );

    for (let i = 0; i < 4; i++) {
        const img = screen.getByAltText("Serie");
        act(() => {
            fireEvent.error(img);
        });
        if (i < 3) {
            await act(async () => {
                await vi.advanceTimersByTimeAsync(1000 * Math.pow(2, i));
            });
        }
    }

    expect(screen.getByAltText("Serie").getAttribute("src")).toBe("https://img.example/fallback.jpg");
    expect(screen.queryByRole("button", { name: /Reintentar carga de portada/i })).not.toBeInTheDocument();
});
