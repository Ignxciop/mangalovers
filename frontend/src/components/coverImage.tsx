import { useState, useRef, useCallback, useEffect } from "react";
import { BookOpen, RefreshCw } from "lucide-react";

const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 2000, 4000];
const LOAD_TIMEOUT_MS = 8000;
const MIN_IMAGE_SIZE = 10;

interface CoverImageProps {
    src: string | null | undefined;
    alt: string;
    priority?: boolean;
    fallbackSrc?: string | null;
    fallbackSrcs?: Array<string | null | undefined>;
}

function buildRetryUrl(url: string, attempt: number): string {
    const separator = url.includes("?") ? "&" : "?";
    return `${url}${separator}r=${attempt}`;
}

function normalizeSources(
    src: string | null | undefined,
    fallbackSrc: string | null | undefined,
    fallbackSrcs: Array<string | null | undefined> | undefined,
): string[] {
    const list = [src, ...(fallbackSrcs ?? []), fallbackSrc];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of list) {
        if (typeof item !== "string") continue;
        const trimmed = item.trim();
        if (!trimmed || seen.has(trimmed)) continue;
        seen.add(trimmed);
        result.push(trimmed);
    }
    return result;
}

type LoadState = {
    key: string;
    sourceIndex: number;
    attempt: number;
    status: "loading" | "loaded" | "error" | "retrying";
};

function initialState(key: string, hasSources: boolean): LoadState {
    return { key, sourceIndex: 0, attempt: 0, status: hasSources ? "loading" : "error" };
}

export function CoverImage({
    src,
    alt,
    priority = false,
    fallbackSrc,
    fallbackSrcs,
}: CoverImageProps) {
    const sources = normalizeSources(src, fallbackSrc, fallbackSrcs);
    const sourcesKey = sources.join("|");
    const [state, setState] = useState<LoadState>(() => initialState(sourcesKey, sources.length > 0));
    const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const current = state.key === sourcesKey ? state : initialState(sourcesKey, sources.length > 0);
    const currentSource = sources[current.sourceIndex] ?? null;

    useEffect(() => {
        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        };
    }, []);

    const clearTimers = useCallback(() => {
        if (retryTimerRef.current) {
            clearTimeout(retryTimerRef.current);
            retryTimerRef.current = null;
        }
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
    }, []);

    const advanceOnError = useCallback(() => {
        if (retryTimerRef.current) {
            clearTimeout(retryTimerRef.current);
            retryTimerRef.current = null;
        }
        setState((prev) => {
            const base = prev.key === sourcesKey ? prev : initialState(sourcesKey, sources.length > 0);
            if (base.status !== "loading") return base;
            if (base.attempt < MAX_RETRIES) {
                const delay = RETRY_DELAYS[Math.min(base.attempt, RETRY_DELAYS.length - 1)];
                // Hide the broken image while waiting so its alt text and broken icon
                // never show up in the card; the skeleton returns until the retry fires.
                retryTimerRef.current = setTimeout(() => {
                    setState((p) => {
                        const b = p.key === sourcesKey ? p : initialState(sourcesKey, sources.length > 0);
                        return { ...b, attempt: b.attempt + 1, status: "loading" };
                    });
                }, delay);
                return { ...base, status: "retrying" as const };
            }
            if (base.sourceIndex < sources.length - 1) {
                return { ...base, sourceIndex: base.sourceIndex + 1, attempt: 0, status: "loading" };
            }
            return { ...base, status: "error" };
        });
    }, [sources.length, sourcesKey]);

    useEffect(() => {
        if (!currentSource || current.status !== "loading") return;
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        timeoutRef.current = setTimeout(() => {
            timeoutRef.current = null;
            advanceOnError();
        }, LOAD_TIMEOUT_MS);
        return () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
        };
    }, [currentSource, current.status, current.attempt, current.sourceIndex, advanceOnError]);

    const handleRetry = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.stopPropagation();
        clearTimers();
        if (sources.length === 0) return;
        setState(initialState(sourcesKey, true));
    }, [clearTimers, sources.length, sourcesKey]);

    const resolvedSrc = currentSource
        ? current.attempt > 0
            ? buildRetryUrl(currentSource, current.attempt)
            : currentSource
        : null;

    return (
        <>
            <div className="absolute inset-0 pointer-events-none">
                {(current.status === "loading" || current.status === "retrying") && (
                    <div className="absolute inset-0 bg-muted animate-pulse" aria-hidden="true" />
                )}

                {current.status === "error" && (
                    <div className="absolute inset-0 bg-muted flex items-center justify-center">
                        <BookOpen className="h-8 w-8 text-muted-foreground/35" aria-hidden="true" />
                    </div>
                )}

                {resolvedSrc && current.status !== "error" && current.status !== "retrying" ? (
                    <img
                        key={resolvedSrc}
                        src={resolvedSrc}
                        alt={alt}
                        loading={priority ? "eager" : "lazy"}
                        decoding="async"
                        {...(priority ? { fetchPriority: "high" } : {})}
                        className="absolute inset-0 w-full h-full object-cover"
                        onLoad={(e) => {
                            const img = e.currentTarget;
                            const knownSize = img.naturalWidth > 0 || img.naturalHeight > 0;
                            const valid = !knownSize || (img.naturalWidth > MIN_IMAGE_SIZE && img.naturalHeight > MIN_IMAGE_SIZE);
                            clearTimers();
                            if (!valid) {
                                setState((prev) => {
                                    const base = prev.key === sourcesKey ? prev : initialState(sourcesKey, sources.length > 0);
                                    if (base.status !== "loading") return base;
                                    if (base.sourceIndex < sources.length - 1) {
                                        return { ...base, sourceIndex: base.sourceIndex + 1, attempt: 0, status: "loading" };
                                    }
                                    return { ...base, status: "error" };
                                });
                                return;
                            }
                            setState((prev) => {
                                const base = prev.key === sourcesKey ? prev : initialState(sourcesKey, sources.length > 0);
                                if (base.status === "error") return base;
                                return { ...base, status: "loaded" };
                            });
                        }}
                        onError={() => {
                            clearTimers();
                            advanceOnError();
                        }}
                    />
                ) : null}
            </div>

            {current.status === "error" && sources.length > 0 && (
                <button
                    type="button"
                    onClick={handleRetry}
                    className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md bg-background/90 text-foreground border border-border shadow-sm hover:bg-accent transition-colors"
                    aria-label={`Reintentar carga de portada de ${alt}`}
                >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Reintentar
                </button>
            )}
        </>
    );
}
