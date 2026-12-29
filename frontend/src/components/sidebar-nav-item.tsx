import type { ElementType } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type SidebarAccent = "brand" | "amber";

const ACTIVE_STYLES: Record<SidebarAccent, string> = {
    brand:
        "border-primary/40 bg-gradient-to-br from-primary to-[oklch(0.46_0.21_258)] text-primary-foreground shadow-[0_8px_20px_-8px] shadow-primary/55",
    amber:
        "border-amber-200/40 bg-gradient-to-br from-amber-300 to-amber-500 text-amber-950 shadow-[0_8px_20px_-8px] shadow-amber-500/45",
};

const BADGE_IDLE: Record<SidebarAccent, string> = {
    brand: "bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary-foreground",
    amber:
        "bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
};

export function SidebarNavItem({
    href,
    icon: Icon,
    label,
    badge,
    disabled = false,
    accent = "brand",
}: {
    href: string;
    icon: ElementType;
    label: string;
    badge?: number;
    disabled?: boolean;
    accent?: SidebarAccent;
}) {
    const { state, isMobile, setOpenMobile } = useSidebar();
    const collapsed = !isMobile && state === "collapsed";
    const location = useLocation();
    const isActive = location.pathname === href;
    const hasBadge = badge != null && badge > 0;
    const badgeLabel = badge != null && badge > 99 ? "99+" : String(badge ?? "");

    const itemClassName = cn(
        "group relative flex h-11 w-full items-center gap-3 rounded-xl border border-transparent px-3 text-sm font-medium outline-none transition-[background-color,border-color,color,box-shadow,transform] duration-200 focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
        isActive
            ? ACTIVE_STYLES[accent]
            : disabled
              ? "cursor-not-allowed text-sidebar-foreground/35"
              : "text-sidebar-foreground/70 hover:border-sidebar-border hover:bg-sidebar-accent hover:text-sidebar-foreground active:scale-[0.98]",
        collapsed && "mx-auto w-11 justify-center px-0",
    );

    const icon = (
        <Icon
            className={cn(
                "shrink-0 transition-transform duration-200",
                collapsed ? "size-5" : "size-[18px]",
                !disabled && "group-hover:scale-105",
            )}
            aria-hidden="true"
        />
    );

    const content = (
        <>
            {collapsed && isActive && (
                <span
                    aria-hidden="true"
                    className="absolute bottom-1 left-1/2 h-0.5 w-3.5 -translate-x-1/2 rounded-full bg-current opacity-70"
                />
            )}
            {icon}
            {!collapsed && (
                <>
                    <span className="truncate">{label}</span>
                    <span className="ml-auto flex shrink-0 items-center gap-1.5">
                        {hasBadge && (
                            <span
                                className={cn(
                                    "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold leading-none tabular-nums",
                                    isActive
                                        ? accent === "amber"
                                            ? "bg-amber-950/12 text-amber-950"
                                            : "bg-white/15 text-primary-foreground"
                                        : BADGE_IDLE[accent],
                                )}
                            >
                                {badgeLabel}
                            </span>
                        )}
                        {isActive && (
                            <ChevronRight className="size-3.5 opacity-70" aria-hidden="true" />
                        )}
                    </span>
                </>
            )}
            {collapsed && hasBadge && (
                <span
                    className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-sidebar bg-rose-500 px-1 text-[9px] font-bold leading-none text-white shadow-sm"
                    aria-hidden="true"
                >
                    {badgeLabel}
                </span>
            )}
        </>
    );

    const trigger = disabled ? (
        <span
            className={itemClassName}
            aria-disabled="true"
            aria-current={undefined}
        >
            {content}
        </span>
    ) : (
        <Link
            to={href}
            onClick={() => {
                if (isMobile) setOpenMobile(false);
            }}
            className={itemClassName}
            aria-current={isActive ? "page" : undefined}
        >
            {content}
        </Link>
    );

    if (!collapsed) {
        return trigger;
    }

    return (
        <Tooltip>
            <TooltipTrigger asChild>{trigger}</TooltipTrigger>
            <TooltipContent side="right" align="center" sideOffset={10}>
                <span className="font-medium">{label}</span>
                {hasBadge && (
                    <span className="ml-1.5 opacity-70">({badgeLabel})</span>
                )}
            </TooltipContent>
        </Tooltip>
    );
}
