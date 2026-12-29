import { useState } from "react";
import { Outlet, Link } from "react-router-dom";
import { SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { PageTransition } from "@/components/page-transition";
import { HeaderProvider, useHeader } from "@/context/headerContext";
import { SearchBar } from "@/components/search-bar";
import { ArrowLeft, BookHeart } from "lucide-react";

function getSidebarInitialState(): boolean {
    if (typeof document === "undefined") return true;
    const match = document.cookie.match(/(^| )sidebar_state=([^;]+)/);
    return match ? match[2] === "true" : true;
}

function GlobalHeader({ hidden }: { hidden: boolean }) {
    const { content, searchMode, setSearchMode, searchContent } = useHeader();
    const { isMobile } = useSidebar();

    if (hidden) return null;

    if (isMobile && searchMode) {
        return (
            <div className="flex items-center h-16 px-2 gap-2">
                <button
                    onClick={() => setSearchMode(false)}
                    className="shrink-0 p-2 rounded-lg hover:bg-accent transition-colors"
                    aria-label="Cerrar búsqueda"
                >
                    <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="flex-1 min-w-0">
                    {searchContent ?? <SearchBar />}
                </div>
            </div>
        );
    }

    const trigger = (
        <SidebarTrigger className="size-9 shrink-0 rounded-xl border border-border bg-card/60 text-muted-foreground hover:text-foreground" />
    );

    if (isMobile) {
        return (
            <div className="flex h-16 items-center gap-2 px-3">
                <div className="flex shrink-0 items-center gap-2">
                    {trigger}
                    <Link
                        to="/"
                        aria-label="Mangalovers, ir al inicio"
                        className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-brand-cyan text-white shadow-sm shadow-brand/30"
                    >
                        <BookHeart className="size-4" aria-hidden="true" />
                    </Link>
                </div>
                <div className="flex min-w-0 flex-1 justify-center px-1">
                    {content.center ?? <SearchBar />}
                </div>
                <div className="flex shrink-0 items-center justify-end gap-1.5">
                    {content.right}
                </div>
            </div>
        );
    }

    return (
        <div className="grid h-16 grid-cols-[minmax(0,1fr)_minmax(0,min(32rem,50%))_minmax(0,1fr)] items-center gap-4 px-4">
            <div className="flex min-w-0 items-center gap-2.5 justify-self-start">
                {trigger}
                {content.left}
            </div>
            <div className="flex min-w-0 w-full justify-center">
                {content.center ?? <SearchBar />}
            </div>
            <div className="flex min-w-0 items-center justify-end gap-2 justify-self-end">
                {content.right}
            </div>
        </div>
    );
}

function LayoutInner() {
    const { hidden } = useHeader();

    return (
        <div className="flex min-h-svh w-full">
            <AppSidebar />
            <div className="flex min-w-0 flex-1 flex-col">
                <header
                    className={`sticky top-0 z-40 w-full bg-background/95 backdrop-blur border-b border-border shadow-[0_1px_0_0] shadow-brand/5 h-16 transition-transform duration-200 ${hidden ? "-translate-y-full" : ""}`}
                >
                    <GlobalHeader hidden={hidden} />
                </header>
                <div
                    id="main-content"
                    className="w-full flex-1"
                    style={{ padding: "env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)" }}
                >
                    <PageTransition>
                        <Outlet />
                    </PageTransition>
                </div>
            </div>
        </div>
    );
}

export default function MainLayout() {
    const [defaultOpen] = useState(getSidebarInitialState);

    return (
        <HeaderProvider>
            <SidebarProvider defaultOpen={defaultOpen} className="flex-col">
                <LayoutInner />
            </SidebarProvider>
        </HeaderProvider>
    );
}
