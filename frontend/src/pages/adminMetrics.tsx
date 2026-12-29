import { useEffect, useState } from "react";
import { getScraperMetrics, getUserMetrics, getContentMetrics, getSystemMetrics } from "@/api/admin";
import type { ScraperMetricsData, UserMetricsData, ContentMetricsData, SystemMetricsData, RecentError } from "@/types/admin";
import { SEO } from "@/components/seo";
import { AdminHeader } from "@/components/AdminHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
    BarChart3, Server, Users, BookOpen, Activity,
    CheckCircle2, AlertCircle, XCircle, Clock, Zap,
    Flame, TrendingUp, FileText, Tag,
    Copy, ChevronDown, ChevronUp,
} from "lucide-react";

type Tab = "scrapers" | "usuarios" | "contenido" | "sistema";

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: "scrapers", label: "Scrapers", icon: Server },
    { id: "usuarios", label: "Usuarios", icon: Users },
    { id: "contenido", label: "Contenido", icon: BookOpen },
    { id: "sistema", label: "Sistema", icon: Activity },
];

function MiniCard({ icon: Icon, label, value, sub, accent }: {
    icon: React.ElementType; label: string; value: string | number; sub?: string;
    accent: "emerald" | "amber" | "sky" | "rose" | "violet" | "primary";
}) {
    const iconBg = {
        primary: "bg-brand/15 text-brand",
        emerald: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
        amber: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
        sky: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
        rose: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
        violet: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
    };
    return (
        <div className="rounded-xl border border-border bg-card p-4 flex items-start gap-3">
            <div className={cn("flex items-center justify-center size-9 rounded-lg shrink-0", iconBg[accent])}>
                <Icon className="size-4" />
            </div>
            <div className="min-w-0">
                <p className="text-xs text-muted-foreground mb-1 leading-none">{label}</p>
                <p className="text-xl font-bold leading-none tracking-tight tabular-nums">{value}</p>
                {sub && <p className="text-xs text-muted-foreground/60 mt-1.5">{sub}</p>}
            </div>
        </div>
    );
}

function SectionHeader({ icon: Icon, title, color = "brand" }: { icon: React.ElementType; title: string; color?: string }) {
    const colorMap: Record<string, string> = {
        brand: "bg-brand/15 text-brand",
        sky: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
        amber: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
        emerald: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
        violet: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
    };
    return (
        <div className="flex items-center gap-2 mb-3">
            <span className={cn("flex items-center justify-center size-7 rounded-md shrink-0", colorMap[color] ?? colorMap.brand)}>
                <Icon className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-semibold tracking-wide">{title}</h2>
        </div>
    );
}

const PROVIDER_CODES: Record<string, string> = {
    olympus: "OLY",
    leermangaesp: "LME",
    manhwaweb: "MHW",
    inmanga: "INM",
};

function providerCode(name: string) {
    const normalized = name.trim().toLowerCase();
    return PROVIDER_CODES[normalized] ?? normalized.slice(0, 3).toUpperCase();
}

function ProviderLegend({ runs }: { runs: { provider: string }[] }) {
    const providers = [...new Set(runs.map((r) => r.provider))];
    if (providers.length === 0) return null;
    return (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
            {providers.map((provider) => (
                <span key={provider} className="inline-flex items-center gap-1.5">
                    <span className="font-semibold text-foreground">{providerCode(provider)}</span>
                    {provider}
                </span>
            ))}
        </div>
    );
}

function BarChart({ data, getLabel, getValue, getShortLabel, accent = "brand", ariaLabel = "Gráfico de barras" }: {
    data: unknown[];
    getLabel: (d: unknown) => string;
    getValue: (d: unknown) => number;
    getShortLabel?: (d: unknown) => string;
    accent?: string;
    ariaLabel?: string;
}) {
    const max = Math.max(...data.map(getValue), 1);
    const accentGrad = accent === "brand" ? "from-brand to-brand-cyan" : "from-sky-500 to-brand-cyan";
    const maxBarHeight = 78;

    return (
        <div className="flex h-[118px] items-end gap-1 sm:gap-1.5" role="img" aria-label={ariaLabel}>
            {data.map((d, i) => {
                const val = getValue(d);
                const label = getLabel(d);
                const shortLabel = getShortLabel ? getShortLabel(d) : label;
                const barHeight = val > 0 ? Math.max((val / max) * maxBarHeight, 4) : 2;
                return (
                    <div
                        key={i}
                        className="group flex min-w-0 flex-1 flex-col items-center gap-1.5"
                        title={`${label}: ${val}`}
                    >
                        <div className="flex h-[92px] w-full items-end justify-center">
                            <div
                                className={cn(
                                    "relative w-full max-w-6 rounded-t-md transition-all duration-500",
                                    val > 0 ? cn("bg-gradient-to-t", accentGrad) : "bg-muted",
                                )}
                                style={{ height: `${barHeight}px` }}
                            >
                                {val > 0 && (
                                    <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-xs font-semibold tabular-nums text-muted-foreground">
                                        {val}
                                    </span>
                                )}
                            </div>
                        </div>
                        <span className="w-full truncate text-center text-xs text-muted-foreground">
                            {shortLabel}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

function HorizontalBar({ data, getLabel, getValue, accent = "brand" }: {
    data: unknown[];
    getLabel: (d: unknown) => string;
    getValue: (d: unknown) => number;
    accent?: string;
}) {
    const max = Math.max(...data.map(getValue), 1);
    const barAccent = accent === "brand" ? "bg-gradient-to-r from-brand to-brand-cyan" : "bg-gradient-to-r from-sky-500 to-brand-cyan";

    return (
        <div className="space-y-2">
            {data.map((d, i) => {
                const val = getValue(d);
                const label = getLabel(d);
                return (
                    <div key={i} className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground w-24 shrink-0 truncate">{label}</span>
                        <div className="flex-1 h-3 bg-muted rounded-full overflow-hidden">
                            <div className={cn("h-full rounded-full transition-all", barAccent)} style={{ width: `${(val / max) * 100}%` }} />
                        </div>
                        <span className="text-xs text-muted-foreground w-10 text-right tabular-nums">{val}</span>
                    </div>
                );
            })}
        </div>
    );
}

function ScraperTab({ data }: { data: ScraperMetricsData }) {
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {data.providers.map((p) => {
                    const isOk = p.lastRun?.status === "success";
                    const hasRun = !!p.lastRun;
                    return (
                        <div key={p.id} className="rounded-xl border border-border bg-card p-4">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    {hasRun ? (
                                        isOk
                                            ? <CheckCircle2 className="size-4 text-emerald-500" />
                                            : <XCircle className="size-4 text-rose-500" />
                                    ) : (
                                        <Clock className="size-4 text-muted-foreground" />
                                    )}
                                    <span className="text-sm font-semibold capitalize">{p.name}</span>
                                </div>
                                    <span className={cn(
                                    "text-xs font-medium px-2 py-0.5 rounded-full",
                                    isOk ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-muted text-muted-foreground",
                                )}>
                                    {hasRun ? (isOk ? "Operativo" : "Falló") : "Sin datos"}
                                </span>
                            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                <span className="text-muted-foreground">Series vinculadas:</span>
                                <span className="font-medium tabular-nums text-right">{p.seriesCount}</span>
                                {hasRun && (
                                    <>
                                        <span className="text-muted-foreground">Última ejecución:</span>
                                        <span className="font-medium tabular-nums text-right">
                                            {new Date(p.lastRun!.startedAt).toLocaleDateString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                                        </span>
                                        <span className="text-muted-foreground">Duración:</span>
                                        <span className="font-medium tabular-nums text-right">
                                            {p.lastRun!.finishedAt
                                                ? Math.round((new Date(p.lastRun!.finishedAt).getTime() - new Date(p.lastRun!.startedAt).getTime()) / 1000) + "s"
                                                : "—"}
                                        </span>
                                    </>
                                )}
                                <span className="text-muted-foreground">Ejecuciones esta semana:</span>
                                <span className="font-medium tabular-nums text-right">{p.weekRuns}</span>
                                <span className="text-muted-foreground">Capítulos esta semana:</span>
                                <span className="font-medium tabular-nums text-right">{p.weekChaptersCreated}</span>
                                <span className="text-muted-foreground">Errores esta semana:</span>
                                <span className={cn("font-medium tabular-nums text-right", p.weekErrors > 0 && "text-rose-500")}>{p.weekErrors}</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
                <SectionHeader icon={Activity} title="Timeline de ejecuciones (últimas 30)" color="brand" />
                {data.recentRuns.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-8">Sin ejecuciones registradas</p>
                ) : (
                    <div className="space-y-1 max-h-80 overflow-y-auto pr-2 sm:pr-3">
                        <div className="hidden items-center justify-between gap-4 px-1 pb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:flex">
                            <span>Proveedor y fecha</span>
                            <div className="grid w-[192px] shrink-0 grid-cols-[72px_56px_48px] gap-2 text-right">
                                <span>Series</span>
                                <span>Caps</span>
                                <span>Errores</span>
                            </div>
                        </div>
                        {data.recentRuns.map((run) => (
                            <div
                                key={run.id}
                                className="flex flex-col gap-1.5 border-b border-border py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                            >
                                <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                                    {run.status === "success" ? (
                                        <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                                    ) : run.status === "failed" ? (
                                        <XCircle className="size-4 shrink-0 text-rose-500" />
                                    ) : (
                                        <Clock className="size-4 shrink-0 text-amber-500" />
                                    )}
                                    <span className="text-sm font-medium capitalize">{run.provider}</span>
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                        {new Date(run.startedAt).toLocaleDateString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                                    </span>
                                </div>
                                <div className="grid w-[192px] shrink-0 grid-cols-[72px_56px_48px] gap-2 text-right text-xs tabular-nums text-muted-foreground sm:text-xs">
                                    <span className="whitespace-nowrap">
                                        {run.seriesProcessed > 0 ? `${run.seriesProcessed} series` : ""}
                                    </span>
                                    <span className="whitespace-nowrap">
                                        {run.chaptersCreated > 0 ? `${run.chaptersCreated} caps` : ""}
                                    </span>
                                    <span className={cn("whitespace-nowrap", run.errors > 0 && "font-medium text-rose-500")}>
                                        {run.errors > 0 ? `${run.errors} err` : ""}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-border bg-card p-4">
                    <SectionHeader icon={TrendingUp} title="Capítulos por ejecución (últimas 15)" color="sky" />
                    {data.recentRuns.slice(0, 15).reverse().length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-8">Sin datos</p>
                    ) : (
                        <>
                            <BarChart
                                data={data.recentRuns.slice(0, 15).reverse()}
                                getLabel={(d: unknown) => (d as { provider: string }).provider}
                                getShortLabel={(d: unknown) => providerCode((d as { provider: string }).provider)}
                                getValue={(d: unknown) => (d as { chaptersCreated: number }).chaptersCreated}
                                accent="sky"
                                ariaLabel="Capítulos creados por ejecución"
                            />
                            <ProviderLegend runs={data.recentRuns.slice(0, 15).reverse()} />
                        </>
                    )}
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-card p-4">
                    <SectionHeader icon={AlertCircle} title="Errores por ejecución (últimas 15)" color="amber" />
                    {data.recentRuns.slice(0, 15).reverse().length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-8">Sin datos</p>
                    ) : (
                        <>
                            <BarChart
                                data={data.recentRuns.slice(0, 15).reverse()}
                                getLabel={(d: unknown) => (d as { provider: string }).provider}
                                getShortLabel={(d: unknown) => providerCode((d as { provider: string }).provider)}
                                getValue={(d: unknown) => (d as { errors: number }).errors}
                                accent="amber"
                                ariaLabel="Errores por ejecución"
                            />
                            <ProviderLegend runs={data.recentRuns.slice(0, 15).reverse()} />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

function UserTab({ data }: { data: UserMetricsData }) {
    const totalUsers = Object.values(data.byRole).reduce((a, b) => a + b, 0);
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MiniCard icon={Users} label="Usuarios" value={totalUsers} sub={`${data.byRole.ADMIN ?? 0} admins`} accent="primary" />
                <MiniCard icon={Activity} label="Activos hoy" value={data.activeUsers.today} accent="emerald" />
                <MiniCard icon={Flame} label="Activos esta semana" value={data.activeUsers.last7d} accent="amber" />
                <MiniCard icon={Zap} label="Activos este mes" value={data.activeUsers.last30d} accent="sky" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-border bg-card p-4 overflow-hidden">
                    <SectionHeader icon={BarChart3} title="Registros por mes (últimos 12)" color="brand" />
                    {data.monthlyRegistrations.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-8">Sin datos</p>
                    ) : (
                        <BarChart
                            data={data.monthlyRegistrations}
                            getLabel={(d: unknown) => String((d as { month: string }).month).slice(5, 7)}
                            getValue={(d: unknown) => (d as { count: number }).count}
                            accent="brand"
                        />
                    )}
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                    <SectionHeader icon={Users} title="Distribución por estado" color="violet" />
                    <HorizontalBar
                        data={Object.entries(data.byStatus).map(([k, v]) => ({ status: k, count: v }))}
                        getLabel={(d: unknown) => (d as { status: string }).status}
                        getValue={(d: unknown) => (d as { count: number }).count}
                        accent="brand"
                    />
                </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
                <SectionHeader icon={TrendingUp} title="Top lectores" color="amber" />
                {data.topReaders.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-8">Sin datos</p>
                ) : (
                    <div className="space-y-2">
                        {data.topReaders.map((r, i) => (
                            <div key={r.userId} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="text-xs font-bold text-muted-foreground w-5 shrink-0">{i + 1}</span>
                                    <div className="size-7 rounded-full bg-muted-foreground/10 flex items-center justify-center shrink-0 text-xs font-bold text-muted-foreground">
                                        {r.name[0]?.toUpperCase() ?? "?"}
                                    </div>
                                    <span className="text-sm font-medium truncate">{r.name}</span>
                                </div>
                                <span className="text-sm text-muted-foreground tabular-nums">{r.chaptersRead} caps</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

function ContentTab({ data }: { data: ContentMetricsData }) {
    const totalSeries = data.seriesByStatus.reduce((a, s) => a + s.count, 0);
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MiniCard icon={BookOpen} label="Total series" value={totalSeries} accent="primary" />
                <MiniCard icon={FileText} label="Capítulos totales" value={totalSeries > 0 ? "—" : "0"} sub="ver dashboard" accent="sky" />
                <MiniCard icon={AlertCircle} label="Series sin capítulos" value={data.emptySeries} sub="requieren atención" accent="rose" />
                <MiniCard icon={XCircle} label="Capítulos sin páginas" value={data.chaptersNoPages} accent="amber" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-border bg-card p-4">
                    <SectionHeader icon={BarChart3} title="Series por estado" color="brand" />
                    <HorizontalBar
                        data={data.seriesByStatus.slice(0, 10)}
                        getLabel={(d: unknown) => (d as { status: string }).status}
                        getValue={(d: unknown) => (d as { count: number }).count}
                        accent="brand"
                    />
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                    <SectionHeader icon={Tag} title="Top géneros" color="violet" />
                    <HorizontalBar
                        data={data.genreDistribution.slice(0, 10)}
                        getLabel={(d: unknown) => (d as { name: string }).name}
                        getValue={(d: unknown) => (d as { count: number }).count}
                        accent="brand"
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-border bg-card p-4 overflow-hidden">
                    <SectionHeader icon={BarChart3} title="Capítulos por serie" color="sky" />
                    {data.chaptersPerSeries.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-8">Sin datos</p>
                    ) : (
                        <BarChart
                            data={data.chaptersPerSeries}
                            getLabel={(d: unknown) => (d as { bucket: string }).bucket}
                            getValue={(d: unknown) => (d as { count: number }).count}
                            accent="sky"
                        />
                    )}
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                    <SectionHeader icon={TrendingUp} title="Series por tipo" color="amber" />
                    {data.seriesByType.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-8">Sin datos</p>
                    ) : (
                        <HorizontalBar
                            data={data.seriesByType}
                            getLabel={(d: unknown) => (d as { type: string }).type}
                            getValue={(d: unknown) => (d as { count: number }).count}
                            accent="amber"
                        />
                    )}
                </div>
            </div>
        </div>
    );
}

function SystemTab({ data }: { data: SystemMetricsData }) {
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MiniCard icon={Activity} label="Eventos (mes)" value={data.totalEvents} accent="primary" />
                <MiniCard icon={AlertCircle} label="Tasa error" value={`${data.errorRate.toFixed(1)}%`} accent={data.errorRate > 5 ? "rose" : "emerald"} />
                <MiniCard icon={Zap} label="Rate limits (semana)" value={data.rateLimitsLast7d} accent="amber" />
                <MiniCard icon={Server} label="Tipos de evento" value={data.eventsByType.length} accent="sky" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-border bg-card p-4">
                    <SectionHeader icon={BarChart3} title="Eventos por tipo (mes)" color="brand" />
                    <HorizontalBar
                        data={data.eventsByType.slice(0, 15)}
                        getLabel={(d: unknown) => (d as { event: string }).event}
                        getValue={(d: unknown) => (d as { count: number }).count}
                        accent="brand"
                    />
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                    <SectionHeader icon={Activity} title="Top usuarios activos (mes)" color="violet" />
                    {data.topActiveUsers.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-8">Sin datos</p>
                    ) : (
                        <HorizontalBar
                            data={data.topActiveUsers.slice(0, 10)}
                            getLabel={(d: unknown) => (d as { name: string }).name}
                            getValue={(d: unknown) => (d as { events: number }).events}
                            accent="violet"
                        />
                    )}
                </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
                <SectionHeader icon={AlertCircle} title="Últimos errores de API (semana)" color="rose" />
                {data.recentErrors.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">Sin errores recientes</p>
                ) : (
                    <div className="space-y-1 max-h-[32rem] overflow-y-auto pr-1">
                        {data.recentErrors.map((err) => (
                            <ErrorRow key={err.id} err={err} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

function ErrorRow({ err }: { err: RecentError }) {
    const [expanded, setExpanded] = useState(false);
    const [copied, setCopied] = useState(false);
    const meta = err.metadata ?? {};
    const route = (meta as Record<string, unknown>).route as string ?? "";
    const method = (meta as Record<string, unknown>).method as string ?? "";
    const message = (meta as Record<string, unknown>).message as string ?? "";

    async function handleCopy() {
        const text = JSON.stringify({ user: err.user, ...meta, createdAt: err.createdAt }, null, 2);
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }

    return (
        <div className="border border-border/50 rounded-lg px-3 py-2.5">
            <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                    <AlertCircle className="size-4 text-rose-500 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium">{err.user}</span>
                            {route && (
                                <span className="text-xs text-muted-foreground font-mono truncate max-w-64" title={route}>
                                    {method} {route}
                                </span>
                            )}
                        </div>
                        {message && (
                            <p className="text-xs text-muted-foreground/80 mt-0.5 font-mono line-clamp-1 break-all">
                                {message}
                            </p>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(err.createdAt).toLocaleDateString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <button
                        onClick={handleCopy}
                        className="p-1 rounded-md hover:bg-muted transition-colors"
                        title="Copiar error completo"
                    >
                        {copied ? (
                            <CheckCircle2 className="size-3.5 text-emerald-500" />
                        ) : (
                            <Copy className="size-3.5 text-muted-foreground" />
                        )}
                    </button>
                    <button
                        onClick={() => setExpanded(!expanded)}
                        className="p-1 rounded-md hover:bg-muted transition-colors"
                        title={expanded ? "Contraer" : "Expandir"}
                    >
                        {expanded ? (
                            <ChevronUp className="size-3.5 text-muted-foreground" />
                        ) : (
                            <ChevronDown className="size-3.5 text-muted-foreground" />
                        )}
                    </button>
                </div>
            </div>
            {expanded && (
                <pre className="mt-2 p-2 bg-muted/50 rounded-md text-xs leading-relaxed font-mono text-muted-foreground overflow-x-auto whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
                    {JSON.stringify({ user: err.user, ...meta, createdAt: err.createdAt }, null, 2)}
                </pre>
            )}
        </div>
    );
}

export default function AdminMetrics() {
    const [tab, setTab] = useState<Tab>("scrapers");
    const [scraperData, setScraperData] = useState<ScraperMetricsData | null>(null);
    const [userData, setUserData] = useState<UserMetricsData | null>(null);
    const [contentData, setContentData] = useState<ContentMetricsData | null>(null);
    const [systemData, setSystemData] = useState<SystemMetricsData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        Promise.all([
            getScraperMetrics().then((r) => setScraperData(r.data)).catch(() => {}),
            getUserMetrics().then((r) => setUserData(r.data)).catch(() => {}),
            getContentMetrics().then((r) => setContentData(r.data)).catch(() => {}),
            getSystemMetrics().then((r) => setSystemData(r.data)).catch(() => {}),
        ]).finally(() => setLoading(false));
    }, []);

    const renderContent = () => {
        if (loading) {
            return (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <Skeleton key={i} className="h-24 rounded-xl" />
                        ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {Array.from({ length: 2 }).map((_, i) => (
                            <Skeleton key={i} className="h-48 rounded-xl" />
                        ))}
                    </div>
                </div>
            );
        }

        switch (tab) {
            case "scrapers":
                return scraperData ? <ScraperTab data={scraperData} /> : <EmptyState />;
            case "usuarios":
                return userData ? <UserTab data={userData} /> : <EmptyState />;
            case "contenido":
                return contentData ? <ContentTab data={contentData} /> : <EmptyState />;
            case "sistema":
                return systemData ? <SystemTab data={systemData} /> : <EmptyState />;
        }
    };

    return (
        <div className="min-h-screen bg-background flex flex-col">
            <SEO title="Métricas del sistema" />

            <AdminHeader icon={BarChart3} title="Métricas del sistema" />

            <main className="container mx-auto px-4 py-4 flex-1 flex flex-col min-h-0 overflow-x-hidden">
                <div className="flex border-b border-border mb-6 overflow-x-auto">
                    {TABS.map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setTab(t.id)}
                            className={cn(
                                "flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors shrink-0",
                                tab === t.id
                                    ? "border-brand text-foreground"
                                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/30",
                            )}
                        >
                            <t.icon className="size-3.5" />
                            {t.label}
                        </button>
                    ))}
                </div>

                {renderContent()}
            </main>
        </div>
    );
}

function EmptyState() {
    return (
        <div className="flex flex-col items-center justify-center py-24 gap-3 text-center">
            <BarChart3 className="size-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No se pudieron cargar los datos</p>
        </div>
    );
}
