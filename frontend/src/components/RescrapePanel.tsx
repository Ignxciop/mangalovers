import { useCallback, useEffect, useRef, useState } from "react";
import type { AxiosError } from "axios";
import { toast } from "sonner";
import { Loader2, RefreshCw, Square } from "lucide-react";
import { cancelRescrape, getRescrapeStatus, startRescrape, type RescrapeJob } from "@/api/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

const POLL_MS = 1500;

interface Props {
    seriesId: number;
    totalChapters: number;
    onRunningChange: (running: boolean) => void;
    onFinished: () => void;
}

const errorMessage = (e: unknown, fallback: string) =>
    (e as AxiosError<{ message: string }>).response?.data?.message ?? fallback;

export function RescrapePanel({ seriesId, totalChapters, onRunningChange, onFinished }: Props) {
    const [job, setJob] = useState<RescrapeJob | null>(null);
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [starting, setStarting] = useState(false);
    const wasRunning = useRef(false);
    const running = job?.status === "running";

    const refresh = useCallback(async () => {
        try {
            setJob(await getRescrapeStatus(seriesId));
        } catch {
            // Un fallo puntual de red no detiene el trabajo; se reintenta en el siguiente ciclo
        }
    }, [seriesId]);

    useEffect(() => { refresh(); }, [refresh]);

    useEffect(() => {
        if (!running) return;
        const timer = setInterval(refresh, POLL_MS);
        return () => clearInterval(timer);
    }, [running, refresh]);

    useEffect(() => {
        onRunningChange(running);
        if (wasRunning.current && !running) onFinished();
        wasRunning.current = running;
    }, [running, onRunningChange, onFinished]);

    const start = async (range: { from?: number; to?: number }, question: string) => {
        if (!window.confirm(question)) return;
        setStarting(true);
        try {
            setJob(await startRescrape(seriesId, range));
        } catch (e) {
            toast.error(errorMessage(e, "No se pudo iniciar el re-scraping"));
        } finally {
            setStarting(false);
        }
    };

    const fromNumber = Number(from);
    const toNumber = Number(to);
    const validRange = from !== "" && to !== "" && fromNumber >= 0 && toNumber >= fromNumber;
    const busy = running || starting;
    const percent = job && job.total > 0 ? Math.round((job.processed / job.total) * 100) : 0;

    return (
        <div className="rounded-lg border border-border bg-muted/30 p-3 sm:p-4 space-y-3">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end">
                    <label className="space-y-1 text-xs text-muted-foreground">
                        Desde cap.
                        <Input type="number" inputMode="decimal" min={0} step="any" value={from}
                            onChange={(e) => setFrom(e.target.value)} className="h-9 sm:w-24" />
                    </label>
                    <label className="space-y-1 text-xs text-muted-foreground">
                        Hasta cap.
                        <Input type="number" inputMode="decimal" min={0} step="any" value={to}
                            onChange={(e) => setTo(e.target.value)} className="h-9 sm:w-24" />
                    </label>
                    <Button variant="outline" className="col-span-2 h-9" disabled={busy || !validRange}
                        onClick={() => start(
                            { from: fromNumber, to: toNumber },
                            `¿Re-scrapear del capítulo ${fromNumber} al ${toNumber}?`,
                        )}>
                        <RefreshCw className="size-4" /> Re-scrapear rango
                    </Button>
                </div>
                <Button className="h-9" disabled={busy || totalChapters === 0}
                    onClick={() => start({}, `¿Re-scrapear los ${totalChapters} capítulos? Puede tardar varios minutos.`)}>
                    <RefreshCw className="size-4" /> Re-scrapear todos
                </Button>
            </div>

            {job && (
                <div className="space-y-2" aria-live="polite">
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-1.5 min-w-0">
                            {running && <Loader2 className="size-3 shrink-0 animate-spin" />}
                            <span className="truncate">
                                {running
                                    ? job.cancelling ? "Deteniendo..." : `Capítulo ${job.current ?? "..."}`
                                    : job.status === "done" ? "Re-scraping terminado" : "Re-scraping detenido"}
                            </span>
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                            {job.processed}/{job.total}
                        </span>
                    </div>
                    <Progress value={percent} />
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <span>
                            <span className="text-green-600 dark:text-green-400">{job.ok} correctos</span>
                            {job.failed > 0 && <span className="ml-3 text-destructive">{job.failed} con error</span>}
                        </span>
                        {running && (
                            <Button variant="ghost" size="sm" disabled={job.cancelling}
                                onClick={async () => {
                                    try {
                                        setJob(await cancelRescrape(seriesId));
                                    } catch (e) {
                                        toast.error(errorMessage(e, "No se pudo detener"));
                                    }
                                }}>
                                <Square className="size-3" /> Detener
                            </Button>
                        )}
                    </div>
                    {job.errors.length > 0 && (
                        <details className="text-xs">
                            <summary className="cursor-pointer text-muted-foreground">Ver errores</summary>
                            <ul className="mt-1 max-h-40 overflow-y-auto space-y-1 break-words">
                                {job.errors.map((e, i) => (
                                    <li key={i}><span className="font-mono">#{e.chapter}</span> {e.error}</li>
                                ))}
                            </ul>
                        </details>
                    )}
                </div>
            )}
        </div>
    );
}
