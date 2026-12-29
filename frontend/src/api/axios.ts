import axios from "axios";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore.ts";

export const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
    withCredentials: true,
    headers: {
        "Content-Type": "application/json",
    },
});

api.interceptors.request.use(
    (config) => {
        const { accessToken } = useAuthStore.getState();
        if (accessToken) {
            config.headers.Authorization = `Bearer ${accessToken}`;
        }
        return config;
    },
    (error) => Promise.reject(error),
);

export type RateLimitInfo = {
    message: string;
    retryAfterSeconds: number | null;
};

type RateLimitedError = { rateLimit?: RateLimitInfo };

const DEFAULT_RATE_LIMIT_MESSAGE = "Demasiadas solicitudes. Intenta de nuevo más tarde.";

export function getRateLimitInfo(error: unknown): RateLimitInfo | null {
    if (!axios.isAxiosError(error)) return null;
    return (error as typeof error & RateLimitedError).rateLimit ?? null;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { message?: unknown } | null | undefined;
        if (typeof data?.message === "string" && data.message.trim().length > 0) {
            return data.message;
        }
    }
    return fallback;
}

let isRefreshing = false;
let failedQueue: Array<{
    resolve: (value: string) => void;
    reject: (reason?: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token!);
        }
    });
    failedQueue = [];
};

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        if (axios.isAxiosError(error) && error.response?.status === 429) {
            const data = error.response.data as { message?: unknown } | null | undefined;
            const header = error.response.headers?.["retry-after"];
            const retryAfterSeconds = Number.parseInt(String(header ?? ""), 10);

            (error as typeof error & RateLimitedError).rateLimit = {
                message: typeof data?.message === "string" && data.message.trim().length > 0
                    ? data.message
                    : DEFAULT_RATE_LIMIT_MESSAGE,
                retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : null,
            };

            return Promise.reject(error);
        }

        const originalRequest = error.config;

        if (error.response?.status !== 401 || !originalRequest || originalRequest._retry) {
            return Promise.reject(error);
        }

        const url = originalRequest.url ?? "";
        if (url.includes("/auth/")) {
            return Promise.reject(error);
        }

        if (isRefreshing) {
            return new Promise<string>((resolve, reject) => {
                failedQueue.push({ resolve, reject });
            })
                .then((token) => {
                    originalRequest.headers.Authorization = `Bearer ${token}`;
                    return api(originalRequest);
                })
                .catch((err) => Promise.reject(err));
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
            const { data } = await axios.post(
                `${import.meta.env.VITE_API_URL}/auth/refresh`,
                {},
                { withCredentials: true },
            );

            const { accessToken: newAccessToken, user } = data.data;

            const store = useAuthStore.getState();
            store.setAuth(newAccessToken, user);

            processQueue(null, newAccessToken);
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return api(originalRequest);
        } catch (refreshError) {
            processQueue(refreshError, null);
            useAuthStore.getState().logout();
            toast.error("Sesión expirada", {
                description: "Tu sesión expiró. Inicia sesión de nuevo.",
            });
            return Promise.reject(refreshError);
        } finally {
            isRefreshing = false;
        }
    },
);
