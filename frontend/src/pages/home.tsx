import { SEO } from "@/components/seo";
import { JsonLd } from "@/components/jsonld";
import { useEffect, useState, memo, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { CoverImage } from "@/components/coverImage";
import { fetchLatestManga, fetchReadingStats, fetchRecommended } from "@/api/manga";
import type { Manga, RecommendedSeries } from "@/types/manga";
import { RecommendedSection } from "@/components/recommended-section";
import { useAuthStore } from "@/store/authStore";
import { useFavoriteIds } from "@/hooks/useFavoriteIds";
import { getLocalLastReadName } from "@/hooks/useReadChapters";
import { timeAgo } from "@/lib/date";
import { getSeriesActivity } from "@/api/friends";
import { FriendAvatars } from "@/components/FriendAvatars";
import {
    Clock,
    Flame,
    BookOpen,
    Eye,
    Heart,
    BarChart3,
    CheckCircle2,
    Timer,
    TrendingUp,
    ChevronRight,
    Trophy,
    Search,
    TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PullToRefresh } from "@/components/pullToRefresh";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useViewportGrid } from "@/hooks/useViewportGrid";
import { useGridColumnCount } from "@/hooks/useGridColumnCount";
import { toast } from "sonner";
import { SearchBar } from "@/components/search-bar";
import { AnnouncementModal } from "@/components/AnnouncementModal";
import { useHeader } from "@/context/headerContext";
import {
    ContinueReadingSection,
    ContinueSkeleton,
    type ContinueReadingItem,
} from "@/components/continue-reading";

interface ReadingStats {
    totalChaptersRead: number;
    totalSeries: number;
    completedSeries: number;
    completionPercent: number;
    estimatedHours: number;
    currentStreak: number;
    bestStreak: number;
    chaptersThisMonth: number;
    estimatedHoursThisMonth: number;
    continueReading: ContinueReadingItem[];
}

const StatCard = memo(function StatCard({
    icon: Icon,
    label,
    value,
    sub,
    color = "primary",
}: {
    icon: React.ElementType;
    label: string;
    value: string | number;
    sub?: string;
    color?: "primary" | "emerald" | "amber" | "sky";
}) {
    const colorMap = {
        primary: "bg-brand/15 text-brand shadow-[0_0_12px_-4px] shadow-brand/30",
        emerald: "bg-brand-green/15 text-brand-green shadow-[0_0_12px_-4px] shadow-brand-green/30",
        amber: "bg-brand-amber/15 text-brand-amber shadow-[0_0_12px_-4px] shadow-brand-amber/30",
        sky: "bg-brand-cyan/15 text-brand-cyan shadow-[0_0_12px_-4px] shadow-brand-cyan/30",
    };

    return (
        <div className="flex flex-col items-start gap-2.5 rounded-xl border border-white/10 bg-card p-3.5 transition-all duration-200 hover:border-brand/20 hover:shadow-[0_0_20px_-8px] hover:shadow-brand/20 sm:flex-row sm:items-center sm:gap-3 sm:p-4 dark:border-white/[0.05]">
            <div
                className={`flex size-9 shrink-0 items-center justify-center rounded-lg sm:size-10 ${colorMap[color]}`}
            >
                <Icon className="size-[18px] sm:size-5" />
            </div>
            <div className="min-w-0">
                <p className="mb-1 whitespace-nowrap text-[11px] leading-none text-muted-foreground sm:text-xs">
                    {label}
                </p>
                <p className="text-xl font-bold leading-none tabular-nums">{value}</p>
                {sub && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                        {sub}
                    </p>
                )}
            </div>
        </div>
    );
});

function StatsSection({ stats }: { stats: ReadingStats }) {
    const navigate = useNavigate();
    return (
        <section>
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-muted-foreground" />
                    <h2 className="text-sm font-semibold tracking-wide">
                        Tu progreso
                    </h2>
                </div>
                <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-muted-foreground h-7 px-2 hover:text-foreground"
                    onClick={() => navigate("/estadisticas")}
                >
                    Ver estadísticas completas
                    <ChevronRight className="h-3 w-3 ml-1" />
                </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
                <StatCard
                    icon={BookOpen}
                    label="Capítulos este mes"
                    value={stats.chaptersThisMonth.toLocaleString()}
                    sub={`${stats.totalChaptersRead.toLocaleString()} en total`}
                    color="primary"
                />
                <StatCard
                    icon={CheckCircle2}
                    label="Series terminadas"
                    value={stats.completedSeries}
                    sub={`de ${stats.totalSeries} seguidas`}
                    color="emerald"
                />
                <StatCard
                    icon={TrendingUp}
                    label="Finalización media"
                    value={`${stats.completionPercent}%`}
                    color="amber"
                />
                <StatCard
                    icon={Timer}
                    label="Horas este mes"
                    value={stats.estimatedHoursThisMonth.toLocaleString()}
                    sub={`${stats.estimatedHours.toLocaleString()} en total`}
                    color="sky"
                />
            </div>

            {(stats.currentStreak > 0 || stats.bestStreak > 0) && (
                <div className="flex items-center justify-center gap-8 p-4 rounded-xl border border-white/10 dark:border-white/[0.05] bg-card transition-all duration-200 hover:border-brand/20 hover:shadow-[0_0_20px_-8px] hover:shadow-brand/20">
                    <div className="flex items-center gap-2">
                        <div className="flex items-center justify-center size-7 rounded-lg bg-orange-500/10 text-orange-500 shrink-0">
                            <Flame className="size-3.5" />
                        </div>
                        <div>
                            <p className="text-xs text-muted-foreground leading-none mb-0.5">
                                Racha actual
                            </p>
                            <p className="text-sm font-bold leading-none tabular-nums">
                                {stats.currentStreak}{" "}
                                {stats.currentStreak === 1 ? "día" : "días"}
                            </p>
                        </div>
                    </div>
                    <div className="h-6 w-px bg-border/50" />
                    <div className="flex items-center gap-2">
                        <div className="flex items-center justify-center size-7 rounded-lg bg-amber-500/10 text-amber-500 shrink-0">
                            <Trophy className="size-3.5" />
                        </div>
                        <div>
                            <p className="text-xs text-muted-foreground leading-none mb-0.5">
                                Mejor racha
                            </p>
                            <p className="text-sm font-bold leading-none tabular-nums">
                                {stats.bestStreak}{" "}
                                {stats.bestStreak === 1 ? "día" : "días"}
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}

const MangaCard = memo(function MangaCard({
    manga,
    index,
    isFavorited,
    friends,
}: {
    manga: Manga;
    index: number;
    isFavorited?: boolean;
    friends: { userId: string; name: string; lastname: string; alias: string | null; avatarUrl: string | null }[];
}) {
    return (
        <div className="group animate-fade-in-up" style={{ animationDelay: `${index * 30}ms` }}>
            <div className="relative aspect-[2/3] rounded-xl overflow-hidden border border-white/10 dark:border-white/[0.05] shadow-md transition-all duration-200 group-hover:scale-[1.03] group-hover:shadow-[0_0_25px_-5px] group-hover:shadow-brand/30 group-hover:border-brand/20 active:scale-[0.98] active:shadow-[0_0_25px_-3px] active:shadow-brand/50">
                <CoverImage src={manga.cover} alt={manga.name} priority={index === 0} fallbackSrc={manga.fallbackCover} />
                {isFavorited && (
                    <div className="absolute top-2 left-2 z-10 p-1.5 rounded-full bg-black/50 text-rose-400 pointer-events-none">
                        <Heart className="h-3 w-3 fill-rose-400" />
                    </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent pointer-events-none" />
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-gradient-to-t from-brand/20 via-transparent to-transparent pointer-events-none" />
                {friends.length > 0 && (
                    <div className="absolute bottom-2 right-2 z-10 pointer-events-none">
                        <FriendAvatars friends={friends} size="xs" />
                    </div>
                )}
                {(() => {
                    const localLastRead = manga.lastReadChapterName ?? getLocalLastReadName(manga.id);
                    return (
                        <Badge
                            variant="secondary"
                            className="absolute top-2 right-2 z-10 flex items-center gap-1 text-[9px] px-1.5 py-0 h-4 pointer-events-none"
                        >
                            {localLastRead !== null && (
                                <>
                                    <Eye className="h-2 w-2" />
                                    {localLastRead}
                                    <span className="opacity-40">/</span>
                                </>
                            )}
                            <BookOpen className="h-2 w-2" />
                            {manga.lastAvailableChapterName ?? "-"}
                        </Badge>
                    );
                })()}
                <div className="absolute bottom-2 left-2 z-10 flex items-center gap-1 text-[9px] text-white/60 pointer-events-none">
                    <Clock className="h-2.5 w-2.5" />
                    {timeAgo(manga.lastChapterPublishedAt!)}
                </div>
                <Link
                    to={`/manga/${manga.slug}`}
                    state={{ from: "/" }}
                    className="absolute inset-0 z-10"
                    aria-label={manga.name}
                />
            </div>
            <div className="mt-2">
                <h3
                    className="text-[11px] font-semibold text-foreground truncate leading-tight"
                    title={manga.name}
                >
                    {manga.name}
                </h3>
            </div>
        </div>
    );
});

function MangaCardSkeleton() {
    return (
        <div className="space-y-2">
            <Skeleton className="aspect-[2/3] rounded-xl w-full" />
            <Skeleton className="h-3 w-3/4 rounded" />
        </div>
    );
}

const StatsSkeleton = memo(function StatsSkeleton() {
    return (
        <section>
            <Skeleton className="h-4 w-32 mb-4" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-20 rounded-xl" />
                ))}
            </div>
            <Skeleton className="h-16 rounded-xl" />
        </section>
    );
});

export default function Home() {
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
    const user = useAuthStore((s) => s.user);
    const [mangas, setMangas] = useState<Manga[]>([]);
    const [stats, setStats] = useState<ReadingStats | null>(null);
    const [loadingLatest, setLoadingLatest] = useState(true);
    const [loadingStats, setLoadingStats] = useState(false);
    const [error, setError] = useState(false);
    const [recommended, setRecommended] = useState<RecommendedSeries[]>([]);
    const [basedOn, setBasedOn] = useState<string[]>([]);
    const [loadingRecommended, setLoadingRecommended] = useState(false);
    const [activityMap, setActivityMap] = useState<Record<number, { userId: string; name: string; lastname: string; alias: string | null; avatarUrl: string | null }[]>>({});
    const [recActivityMap, setRecActivityMap] = useState<Record<number, { userId: string; name: string; lastname: string; alias: string | null; avatarUrl: string | null }[]>>({});
    const { favoriteIds, error: favoriteIdsError, refetch: refetchFavoriteIds } = useFavoriteIds();
    const { columns, latestItems, isMobile } = useViewportGrid();
    const gridColumns = isMobile ? 2 : columns;
    const latestGridRef = useRef<HTMLDivElement | null>(null);
    const actualColumns = useGridColumnCount(latestGridRef, gridColumns);
    const displayCount = actualColumns * (isMobile ? 6 : 3);
    const { setContent, setSearchMode } = useHeader();

    const handleRefresh = useCallback(async () => {
        try {
            const latest = await fetchLatestManga(Math.max(latestItems + 6, 24));
            setMangas(latest);
            if (isAuthenticated) {
                const statsData = await fetchReadingStats();
                setStats(statsData);
                const recData = await fetchRecommended();
                setRecommended(recData.series);
                setBasedOn(recData.basedOn);
            }
        } catch {
            toast.error("Error al actualizar");
        }
    }, [isAuthenticated, latestItems]);

    const { pull, refreshing } = usePullToRefresh(handleRefresh);

    useEffect(() => {
        fetchLatestManga(Math.max(latestItems + 6, 24))
            .then(setMangas)
            .catch(() => {
                setError(true);
                toast.error("No se pudieron cargar las actualizaciones");
            })
            .finally(() => setLoadingLatest(false));
    }, [latestItems]);

    useEffect(() => {
        if (!user || mangas.length === 0) { setActivityMap({}); return; }
        const ids = mangas.map((m) => m.id);
        getSeriesActivity(ids).then(setActivityMap).catch(() => setActivityMap({}));
    }, [mangas, user]);

    useEffect(() => {
        if (!isAuthenticated) return;
        async function load() {
            setLoadingStats(true);
            try {
                const data = await fetchReadingStats();
                setStats(data);
            } catch {
                setStats(null);
            } finally {
                setLoadingStats(false);
            }
        }
        load();
    }, [isAuthenticated]);

    useEffect(() => {
        if (!isAuthenticated) return;
        setLoadingRecommended(true);
        fetchRecommended()
            .then((data) => {
                setRecommended(data.series);
                setBasedOn(data.basedOn);
            })
            .catch(() => {
                setRecommended([]);
                setBasedOn([]);
            })
            .finally(() => setLoadingRecommended(false));
    }, [isAuthenticated]);

    useEffect(() => {
        if (!user || recommended.length === 0) { setRecActivityMap({}); return; }
        const ids = recommended.map((r) => r.id);
        getSeriesActivity(ids).then(setRecActivityMap).catch(() => setRecActivityMap({}));
    }, [recommended, user]);

    useEffect(() => {
        if (isMobile) {
            setContent({
                right: (
                    <button
                        onClick={() => setSearchMode(true)}
                        className="p-2 rounded-lg hover:bg-accent transition-colors"
                        aria-label="Buscar series"
                    >
                        <Search className="h-5 w-5" />
                    </button>
                ),
            });
        } else {
            setContent({
                center: <SearchBar />,
            });
        }
        return () => setContent({});
    }, [isMobile, setContent, setSearchMode]);

    useEffect(() => {
        return () => setSearchMode(false);
    }, [setSearchMode]);

    return (
        <>
            <SEO />
            <JsonLd schema={{
                "@context": "https://schema.org",
                "@type": "Organization",
                "name": "Mangalovers",
                "url": "https://mangalovers.josenunez.cl",
                "logo": "https://mangalovers.josenunez.cl/icon-512.png",
                "description": "Plataforma para leer manga y manhwa online. Explora cientos de series, sigue tu progreso y descubre nuevos capítulos cada día.",
            }} />
            <PullToRefresh pull={pull} refreshing={refreshing} />
            <AnnouncementModal />
            <div className="min-h-screen bg-background">
                <main className="w-full mx-auto px-4 py-8 space-y-10">
                    {isAuthenticated && (
                        <div className="grid grid-cols-1 2xl:grid-cols-[1fr_340px] gap-6 items-start">
                            {loadingStats ? (
                                <ContinueSkeleton />
                            ) : (
                                stats && (
                                    <ContinueReadingSection
                                        items={stats.continueReading}
                                        allUpToDate={stats.totalSeries > 0 && stats.continueReading.length === 0}
                                    />
                                )
                            )}
                            {loadingStats ? (
                                <StatsSkeleton />
                            ) : (
                                stats && <StatsSection stats={stats} />
                            )}
                        </div>
                    )}

                    {isAuthenticated && (
                        <RecommendedSection
                            items={recommended}
                            basedOn={basedOn}
                            loading={loadingRecommended}
                            friendActivity={recActivityMap}
                            columns={gridColumns}
                            isMobile={isMobile}
                            limit={8}
                        />
                    )}

                    <section aria-labelledby="latest-updates-heading">
                    <div className="flex items-center gap-2 mb-4">
                            <span className="relative flex items-center justify-center size-6 rounded-md bg-brand-amber/15 text-brand-amber">
                                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <h2 id="latest-updates-heading" className="text-sm font-semibold tracking-wide">
                                Últimas actualizaciones
                            </h2>
                        </div>

                        {favoriteIdsError && (
                            <Alert variant="destructive" className="mb-4">
                                <TriangleAlert aria-hidden="true" />
                                <AlertTitle>No se pudo cargar el estado de tus favoritos</AlertTitle>
                                <AlertDescription>
                                    <p>Los corazones pueden no coincidir con tus favoritos reales.</p>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="mt-2"
                                        onClick={refetchFavoriteIds}
                                    >
                                        Reintentar
                                    </Button>
                                </AlertDescription>
                            </Alert>
                        )}

                        {error && (
                            <div className="flex flex-col items-center justify-center py-16 gap-3 text-center" role="alert">
                                <p className="text-muted-foreground text-sm">
                                    No se pudieron cargar las actualizaciones
                                </p>
                            </div>
                        )}

                        <div
                            ref={latestGridRef}
                            className="grid gap-3"
                            style={{ gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`, contentVisibility: "auto" }}
                            aria-live="polite"
                            aria-atomic="true"
                        >
                            {loadingLatest
                                ? Array.from({ length: displayCount }).map((_, i) => (
                                      <MangaCardSkeleton key={i} />
                                  ))
                                : mangas.slice(0, displayCount).map((manga, i) => (
                                      <MangaCard
                                          key={manga.id}
                                          manga={manga}
                                          index={i}
                                          isFavorited={favoriteIdsError ? undefined : favoriteIds.has(manga.id)}
                                          friends={activityMap[manga.id] ?? []}
                                      />
                                  ))}
                        </div>

                        {!loadingLatest && mangas.length === 0 && !error && (
                            <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
                                <BookOpen className="h-10 w-10 text-muted-foreground/30" />
                                <p className="text-muted-foreground text-sm">
                                    No hay actualizaciones recientes
                                </p>
                            </div>
                        )}
                    </section>
                </main>
            </div>
        </>
    );
}
