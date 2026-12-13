import { useCallback, useEffect, useState, useRef } from "react";
import { fetchFavorite, upsertFavorite, deleteFavorite } from "@/api/manga";
import { getRateLimitInfo } from "@/api/axios";
import { useAuthStore } from "@/store/authStore";
import { useQueryCache } from "@/store/queryCache";
import { toast } from "sonner";

export function useFavorite(seriesId: number) {
    const [status, setStatus] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [unknown, setUnknown] = useState(false);
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
    const invalidate = useQueryCache((s) => s.invalidate);
    const statusRef = useRef(status);
    statusRef.current = status;

    const load = useCallback(async () => {
        if (!seriesId || !isAuthenticated) return;

        setLoading(true);
        setUnknown(false);
        try {
            const f = await fetchFavorite(seriesId);
            setStatus(f?.status ?? null);
        } catch {
            setUnknown(true);
        } finally {
            setLoading(false);
        }
    }, [seriesId, isAuthenticated]);

    useEffect(() => {
        load();
    }, [load]);

    async function save(newStatus: string) {
        if (!isAuthenticated) return false;

        const prev = statusRef.current;
        setStatus(newStatus);
        setUnknown(false);
        try {
            await upsertFavorite(seriesId, newStatus);
            invalidate("manga-list");
            return true;
        } catch (error) {
            setStatus(prev);
            toast.error(getRateLimitInfo(error)?.message ?? "No se pudo guardar el favorito");
            return false;
        }
    }

    async function remove() {
        if (!isAuthenticated) return false;

        const prev = statusRef.current;
        setStatus(null);
        setUnknown(false);
        try {
            await deleteFavorite(seriesId);
            invalidate("manga-list");
            return true;
        } catch (error) {
            setStatus(prev);
            toast.error(getRateLimitInfo(error)?.message ?? "No se pudo eliminar el favorito");
            return false;
        }
    }

    return { status, loading, unknown, reload: load, save, remove };
}
