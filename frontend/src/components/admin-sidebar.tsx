import { api } from "@/api/axios";
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuItem,
    SidebarGroupLabel,
    SidebarGroupContent,
    useSidebar,
} from "@/components/ui/sidebar";
import { SidebarNavItem } from "@/components/sidebar-nav-item";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    LayoutDashboard,
    Users,
    MessageSquare,
    BarChart3,
    ScrollText,
    Shield,
    UserRound,
    EllipsisVertical,
    Moon,
    Sun,
    LogOut,
    Megaphone,
    BookOpen,
    Wrench,
    Flag,
} from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";
import { getPendingReportCount, getPendingChatReportCount } from "@/api/admin";
import { getAllSuggestions } from "@/api/suggestions";

function AdminUserCard({ collapsed }: { collapsed: boolean }) {
    const navigate = useNavigate();
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
    const user = useAuthStore((s) => s.user);
    const storeLogout = useAuthStore((s) => s.logout);
    const { theme, setTheme } = useTheme();
    const { setOpenMobile } = useSidebar();

    const handleNavigateToUser = () => {
        setOpenMobile(false);
        setTimeout(() => navigate("/"), 350);
    };

    const handleLogout = async () => {
        try {
            await api.post("/auth/logout");
        } catch {
            // Silenciar error del lado del servidor
        }
        storeLogout();
        window.location.href = "/";
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label="Abrir menú de administrador"
                    title={
                        collapsed
                            ? isAuthenticated
                                ? `${user?.name ?? ""} ${user?.lastname ?? ""}`.trim()
                                : "Invitado"
                            : undefined
                    }
                    className={cn(
                        "flex items-center rounded-xl border border-sidebar-border bg-sidebar-accent/55 text-left outline-none transition-[background-color,border-color,box-shadow] duration-150 hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:border-amber-400/40 data-[state=open]:bg-sidebar-accent",
                        collapsed
                            ? "mx-auto size-11 justify-center p-0"
                            : "w-full gap-3 px-2.5 py-2.5",
                    )}
                >
                    <div className="relative shrink-0">
                        <Avatar className="h-8 w-8 rounded-lg">
                            {user?.avatarUrl && (
                                <AvatarImage
                                    src={`${import.meta.env.VITE_API_URL?.replace("/api", "") ?? ""}/uploads/avatars/${user.avatarUrl}`}
                                    alt={user.name ?? ""}
                                    className="rounded-lg object-cover"
                                />
                            )}
                            <AvatarFallback
                                className={cn(
                                    "rounded-lg text-xs font-bold",
                                    isAuthenticated
                                        ? "bg-primary/10 text-primary"
                                        : "bg-muted-foreground/10 text-muted-foreground",
                                )}
                            >
                                {isAuthenticated && user?.name ? (
                                    user.name[0].toUpperCase()
                                ) : (
                                    <UserRound className="h-4 w-4" />
                                )}
                            </AvatarFallback>
                        </Avatar>
                        <span
                            className={cn(
                                "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-sidebar",
                                isAuthenticated
                                    ? "bg-emerald-500"
                                    : "bg-muted-foreground/50",
                            )}
                        />
                    </div>

                    {!collapsed && (
                        <>
                            <div className="grid flex-1 text-left text-sm leading-tight min-w-0">
                                <span className="truncate font-semibold text-[13px]">
                                    {isAuthenticated
                                        ? `${user?.name} ${user?.lastname}`
                                        : "Invitado"}
                                </span>
                                <span className="text-muted-foreground truncate text-xs">
                                    {isAuthenticated
                                        ? user?.email
                                        : "Sin cuenta"}
                                </span>
                                {isAuthenticated && user?.alias && (
                                    <span className="text-muted-foreground truncate text-xs">
                                        @{user.alias}
                                    </span>
                                )}
                            </div>
                            <EllipsisVertical className="ml-auto size-4 text-muted-foreground shrink-0" />
                        </>
                    )}
                </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
                className="w-60 rounded-xl shadow-lg border border-border"
                side="top"
                align={collapsed ? "start" : "end"}
                sideOffset={8}
            >
                <DropdownMenuLabel className="p-0 font-normal">
                    <div
                        className={cn(
                            "flex items-center gap-3 px-3 py-3 rounded-t-xl",
                            isAuthenticated
                                ? "bg-primary/5"
                                : "bg-muted/50",
                        )}
                    >
                        <div className="relative shrink-0">
                            <Avatar className="h-10 w-10 rounded-xl">
                                {user?.avatarUrl && (
                                    <AvatarImage
                                        src={`${import.meta.env.VITE_API_URL?.replace("/api", "") ?? ""}/uploads/avatars/${user.avatarUrl}`}
                                        alt={user.name ?? ""}
                                        className="rounded-xl object-cover"
                                    />
                                )}
                                <AvatarFallback
                                    className={cn(
                                        "rounded-xl text-sm font-bold",
                                        isAuthenticated
                                            ? "bg-primary/10 text-primary"
                                            : "bg-muted-foreground/10 text-muted-foreground",
                                    )}
                                >
                                    {isAuthenticated && user?.name ? (
                                        user.name[0].toUpperCase()
                                    ) : (
                                        <UserRound className="h-5 w-5" />
                                    )}
                                </AvatarFallback>
                            </Avatar>
                            <span
                                className={cn(
                                    "absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-background",
                                    isAuthenticated
                                        ? "bg-emerald-500"
                                        : "bg-muted-foreground/40",
                                )}
                            />
                        </div>
                        <div className="grid flex-1 text-left leading-tight min-w-0">
                            <span className="truncate font-semibold text-sm">
                                {isAuthenticated
                                    ? `${user?.name} ${user?.lastname}`
                                    : "Invitado"}
                            </span>
                            <span className="text-muted-foreground truncate text-xs">
                                {isAuthenticated
                                    ? user?.email
                                    : "Navegando sin cuenta"}
                            </span>
                            {isAuthenticated && user?.alias && (
                                <span className="text-muted-foreground/60 truncate text-xs">
                                    @{user.alias}
                                </span>
                            )}
                        </div>
                    </div>
                </DropdownMenuLabel>

                <DropdownMenuSeparator />

                <DropdownMenuGroup className="p-1">
                    <DropdownMenuItem
                        onSelect={() =>
                            setTheme(
                                theme === "dark"
                                    ? "light"
                                    : "dark",
                            )
                        }
                        className="rounded-lg cursor-pointer gap-2.5"
                    >
                        {theme === "light" ? (
                            <Moon className="h-4 w-4 text-muted-foreground" />
                        ) : (
                            <Sun className="h-4 w-4 text-muted-foreground" />
                        )}
                        <span>
                            {theme === "light"
                                ? "Modo oscuro"
                                : "Modo claro"}
                        </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        onSelect={handleNavigateToUser}
                        className="rounded-lg cursor-pointer gap-2.5"
                    >
                        <UserRound className="h-4 w-4 text-muted-foreground" />
                        <span>Usuario</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onSelect={handleLogout}
                        className="rounded-lg cursor-pointer gap-2.5 text-rose-500 focus:text-rose-500 focus:bg-rose-500/10"
                    >
                        <LogOut className="h-4 w-4" />
                        <span>Cerrar sesión</span>
                    </DropdownMenuItem>
                </DropdownMenuGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function ReportsNavItem() {
    const [pendingCount, setPendingCount] = useState(0);

    useEffect(() => {
        Promise.all([getPendingReportCount(), getPendingChatReportCount()])
            .then(([comments, chat]) => setPendingCount(comments.count + chat.count))
            .catch(() => {});
    }, []);

    return (
        <SidebarNavItem
            href="/admin/reportes"
            icon={Flag}
            label="Reportes"
            badge={pendingCount}
            accent="amber"
        />
    );
}

function SuggestionsNavItem() {
    const [openCount, setOpenCount] = useState(0);

    useEffect(() => {
        getAllSuggestions({ limit: 1 })
            .then((res) => setOpenCount(res.meta.counts?.OPEN ?? 0))
            .catch(() => {});
    }, []);

    return (
        <SidebarNavItem
            href="/admin/sugerencias"
            icon={MessageSquare}
            label="Sugerencias"
            badge={openCount}
            accent="amber"
        />
    );
}

export function AdminSidebar() {
    const { state, isMobile, setOpenMobile } = useSidebar();
    const collapsed = !isMobile && state === "collapsed";

    return (
        <Sidebar collapsible="icon">
            <SidebarHeader
                className={cn(
                    "h-16 flex-row items-center px-3 py-0",
                    isMobile && "border-b border-sidebar-border px-4",
                )}
            >
                <Link
                    to="/admin/dashboard"
                    onClick={() => {
                        if (isMobile) setOpenMobile(false);
                    }}
                    title={collapsed ? "Mangalovers Admin" : undefined}
                    className={cn(
                        "flex items-center",
                        collapsed ? "w-full justify-center" : "gap-2.5",
                    )}
                >
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-amber-950 shadow-[0_6px_16px_-6px] shadow-amber-500/60">
                        <Shield className="size-[18px]" aria-hidden="true" />
                    </div>
                    {!collapsed && (
                        <div className="flex flex-col">
                            <span className="text-base font-extrabold leading-tight tracking-tight">
                                Mangalovers
                            </span>
                            <span className="text-[10px] font-semibold uppercase leading-tight tracking-[0.18em] text-amber-500">
                                Admin
                            </span>
                        </div>
                    )}
                </Link>
            </SidebarHeader>

            <SidebarContent className="px-3 pt-3">
                <SidebarGroup className={cn("p-0", !collapsed && "px-0.5")}>
                    {!collapsed && (
                        <SidebarGroupLabel className="mb-2 h-6 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                            Panel de control
                        </SidebarGroupLabel>
                    )}
                    <SidebarGroupContent>
                        <SidebarMenu className={cn("gap-1", collapsed && "gap-1.5")}>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/admin/dashboard"
                                    icon={LayoutDashboard}
                                    label="Dashboard"
                                    accent="amber"
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/admin/usuarios"
                                    icon={Users}
                                    label="Usuarios"
                                    accent="amber"
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SuggestionsNavItem />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <ReportsNavItem />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/admin/logs"
                                    icon={ScrollText}
                                    label="Actividad"
                                    accent="amber"
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/admin/metricas"
                                    icon={BarChart3}
                                    label="Métricas"
                                    accent="amber"
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/admin/series"
                                    icon={BookOpen}
                                    label="Series"
                                    accent="amber"
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/admin/anuncios"
                                    icon={Megaphone}
                                    label="Anuncios"
                                    accent="amber"
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/admin/herramientas"
                                    icon={Wrench}
                                    label="Herramientas"
                                    accent="amber"
                                />
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>

            <SidebarFooter className="gap-0 px-3 pb-3 pt-2">
                <div className="mx-auto mb-3 h-px w-full bg-sidebar-border" />
                <SidebarMenu>
                    <SidebarMenuItem>
                        <AdminUserCard collapsed={collapsed} />
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
        </Sidebar>
    );
}
