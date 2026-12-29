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
import { useAuth } from "@/hooks/useAuth";
import { useAuthStore } from "@/store/authStore";
import { useNotificationStore } from "@/store/notificationStore";
import { useFriendStore } from "@/store/friendStore";
import { SuggestionForm } from "@/components/suggestion-form";
import { memo, useState } from "react";
import { useHeader } from "@/context/headerContext";
import {
    UserRound,
    EllipsisVertical,
    Moon,
    Sun,
    LogOut,
    LogIn,
    House,
    LibraryBig,
    Heart,
    Settings,
    BarChart3,
    Users,
    MessageCirclePlus,
    MessageCircle,
    Shield,
    Bell,
    BookHeart,
} from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { Link, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

const DONATE_URL =
    import.meta.env.VITE_DONATE_URL ?? "https://buymeacoffee.com/josenunez";

const SidebarUserSection = memo(function SidebarUserSection({
    collapsed,
    onOpenSuggestions,
}: {
    collapsed: boolean;
    onOpenSuggestions: () => void;
}) {
    const navigate = useNavigate();
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
    const user = useAuthStore((s) => s.user);
    const storeLogout = useAuthStore((s) => s.logout);
    const { theme, setTheme } = useTheme();
    const { setOpenMobile } = useSidebar();

    const closeMobileAndNavigate = (path: string) => {
        setOpenMobile(false);
        setTimeout(() => navigate(path), 350);
    };

    const handleLogout = async () => {
        try {
            await api.post("/auth/logout");
        } catch {
            // Silenciar error del lado del servidor
        }
        storeLogout();
        closeMobileAndNavigate("/");
    };

    return (
        <SidebarFooter className="gap-0 px-3 pb-3 pt-2">
            <div className="mx-auto mb-3 h-px w-full bg-sidebar-border" />

            <SidebarMenu>
                <SidebarMenuItem>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                aria-label="Abrir menú de cuenta"
                                title={
                                    collapsed
                                        ? isAuthenticated
                                            ? `${user?.name ?? ""} ${user?.lastname ?? ""}`.trim()
                                            : "Invitado"
                                        : undefined
                                }
                                className={cn(
                                    "flex items-center rounded-xl border border-sidebar-border bg-sidebar-accent/55 text-left outline-none transition-[background-color,border-color,box-shadow] duration-150 hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:border-primary/35 data-[state=open]:bg-sidebar-accent",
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
                                            {isAuthenticated &&
                                            user?.name ? (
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
                                                    : ""}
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
                                                {isAuthenticated &&
                                                user?.name ? (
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
                                    asChild
                                    className="rounded-lg cursor-pointer gap-2.5 text-rose-500 focus:text-rose-500 focus:bg-rose-500/10"
                                >
                                    <a
                                        href={DONATE_URL}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        <Heart className="h-4 w-4" />
                                        <span>Apoyar</span>
                                    </a>
                                </DropdownMenuItem>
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
                                {isAuthenticated ? (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            onSelect={() => closeMobileAndNavigate(`/usuario/${user?.alias}`)}
                                            className="rounded-lg cursor-pointer gap-2.5"
                                        >
                                            <UserRound className="h-4 w-4 text-muted-foreground" />
                                            <span>Mi perfil</span>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            onSelect={() => closeMobileAndNavigate("/configuracion")}
                                            className="rounded-lg cursor-pointer gap-2.5"
                                        >
                                            <Settings className="h-4 w-4 text-muted-foreground" />
                                            <span>Configuración</span>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            onSelect={onOpenSuggestions}
                                            className="rounded-lg cursor-pointer gap-2.5"
                                        >
                                            <MessageCirclePlus className="h-4 w-4 text-muted-foreground" />
                                            <span>Enviar sugerencia</span>
                                        </DropdownMenuItem>
                                        {user?.role === "ADMIN" && (
                                            <DropdownMenuItem
                                                onSelect={() => closeMobileAndNavigate("/admin/dashboard")}
                                                className="rounded-lg cursor-pointer gap-2.5"
                                            >
                                                <Shield className="h-4 w-4 text-muted-foreground" />
                                                <span>Admin</span>
                                            </DropdownMenuItem>
                                        )}
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            onSelect={handleLogout}
                                            className="rounded-lg cursor-pointer gap-2.5 text-rose-500 focus:text-rose-500 focus:bg-rose-500/10"
                                        >
                                            <LogOut className="h-4 w-4" />
                                            <span>Cerrar sesión</span>
                                        </DropdownMenuItem>
                                    </>
                                ) : (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            onSelect={() => closeMobileAndNavigate("/acceso")}
                                            className="rounded-lg cursor-pointer gap-2.5 text-primary focus:text-primary focus:bg-primary/10"
                                        >
                                            <LogIn className="h-4 w-4" />
                                            <span>Iniciar sesión</span>
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuGroup>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </SidebarMenuItem>
            </SidebarMenu>
        </SidebarFooter>
    );
});

export function AppSidebar() {
    const { isAuthenticated } = useAuth();
    const { state, isMobile, setOpenMobile } = useSidebar();
    const { sidebarCollapsible } = useHeader();
    const collapsed = !isMobile && state === "collapsed";
    const [showSuggestionForm, setShowSuggestionForm] = useState(false);
    const unreadNotifCount = useNotificationStore((s) => s.unreadCount);
    const pendingFriendCount = useFriendStore((s) => s.pendingCount);

    return (
        <>
        <SuggestionForm
            open={showSuggestionForm}
            onClose={() => setShowSuggestionForm(false)}
        />
        <Sidebar collapsible={sidebarCollapsible}>
            <SidebarHeader
                className={cn(
                    "h-16 flex-row items-center px-3 py-0",
                    isMobile && "border-b border-sidebar-border px-4",
                )}
            >
                <Link
                    to="/"
                    onClick={() => {
                        if (isMobile) setOpenMobile(false);
                    }}
                    title={collapsed ? "Mangalovers" : undefined}
                    className={cn(
                        "flex items-center",
                        collapsed ? "w-full justify-center" : "gap-2.5",
                    )}
                >
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-brand-cyan text-white shadow-[0_6px_16px_-6px] shadow-brand/60">
                        <BookHeart className="size-[18px]" aria-hidden="true" />
                    </div>
                    {!collapsed && (
                        <span className="text-lg font-extrabold tracking-tight">
                            Mangalovers
                        </span>
                    )}
                </Link>
            </SidebarHeader>

            <SidebarContent className="px-3 pt-3">
                <SidebarGroup className={cn("p-0", !collapsed && "px-0.5")}>
                    {!collapsed && (
                        <SidebarGroupLabel className="mb-2 h-6 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                            Navegación
                        </SidebarGroupLabel>
                    )}
                    <SidebarGroupContent>
                        <SidebarMenu className={cn("gap-1", collapsed && "gap-1.5")}>
                            <SidebarMenuItem>
                                <SidebarNavItem href="/" icon={House} label="Inicio" />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/mangas"
                                    icon={LibraryBig}
                                    label="Catálogo"
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/favoritos"
                                    icon={Heart}
                                    label="Favoritos"
                                    disabled={!isAuthenticated}
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/amigos"
                                    icon={Users}
                                    label="Amigos"
                                    disabled={!isAuthenticated}
                                    badge={pendingFriendCount}
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/estadisticas"
                                    icon={BarChart3}
                                    label="Estadísticas"
                                    disabled={!isAuthenticated}
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/notificaciones"
                                    icon={Bell}
                                    label="Notificaciones"
                                    disabled={!isAuthenticated}
                                    badge={unreadNotifCount}
                                />
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarNavItem
                                    href="/chat"
                                    icon={MessageCircle}
                                    label="Chat global"
                                    disabled={!isAuthenticated}
                                />
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>

            <SidebarUserSection
                collapsed={collapsed}
                onOpenSuggestions={() => setShowSuggestionForm(true)}
            />
        </Sidebar>
        </>
    );
}
