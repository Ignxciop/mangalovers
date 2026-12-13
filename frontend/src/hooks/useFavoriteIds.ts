import { useCallback, useEffect, useRef, useState } from "react";
import { fetchFavorites } from "@/api/manga";
import { useAuthStore } from "@/store/authStore";

function extractFavoriteIds(res: unknown): Set<number> {
    const payload = res as { data?: unknown } | null;
    const list = (payload?.data ?? res ?? []) as Array<{ seriesId: number }>;
    return new Set(list.map((f) => f.seriesId));
}

export function useFavoriteIds() {
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
    const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());
    const [error, setError] = useState(false);

    const prevAuthRef = useRef(isAuthenticated);

    const load = useCallback(async () => {
        try {
            const res = await fetchFavorites();
            setFavoriteIds(extractFavoriteIds(res));
            setError(false);
        } catch {
            setError(true);
        }
    }, []);

    useEffect(() => {
        if (!isAuthenticated) {
            if (prevAuthRef.current) {
                queueMicrotask(() => {
                    setFavoriteIds(new Set());
                    setError(false);
                });
            }
            prevAuthRef.current = false;
            return;
        }

        prevAuthRef.current = true;

        fetchFavorites()
            .then((res) => {
                setFavoriteIds(extractFavoriteIds(res));
                setError(false);
            })
            .catch(() => setError(true));
    }, [isAuthenticated]);

    return { favoriteIds, error, refetch: load };
}
