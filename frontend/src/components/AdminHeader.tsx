import { SidebarTrigger } from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import type { ReactNode, RefObject } from "react";

interface AdminHeaderSearch {
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
    onEnter: (value: string) => void;
    onClear: () => void;
    inputRef: RefObject<HTMLInputElement | null>;
}

interface AdminHeaderProps {
    icon: React.ElementType;
    title: string;
    search?: AdminHeaderSearch;
    children?: ReactNode;
}

export function AdminHeader({ icon: Icon, title, search, children }: AdminHeaderProps) {
    const { value, placeholder, onChange, onEnter, onClear, inputRef } = search ?? {};
    return (
        <header className="sticky top-0 z-40 w-full bg-background/95 backdrop-blur border-b border-border shadow-[0_1px_0_0] shadow-brand/5">
            <div className="container mx-auto grid h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 md:grid-cols-[minmax(0,1fr)_minmax(0,min(30rem,50%))_minmax(0,1fr)] md:gap-4">
                <div className="flex min-w-0 items-center justify-self-start">
                    <SidebarTrigger className="size-9 shrink-0 rounded-xl border border-border bg-card/60 text-muted-foreground hover:text-foreground" />
                </div>
                <div className="flex min-w-0 w-full justify-center">
                    <div className={`flex min-w-0 w-full items-center justify-center ${search ? "gap-2 sm:gap-4" : ""}`}>
                        <div className={`min-w-0 items-center gap-2 ${search ? "hidden shrink-0 sm:flex" : "flex"}`}>
                            <Icon className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
                            <span className="text-sm font-semibold truncate">{title}</span>
                        </div>
                        {search && (
                            <div className="min-w-0 w-full max-w-md">
                                <div className="relative">
                                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
                                    <Input
                                        ref={inputRef}
                                        placeholder={placeholder}
                                        className="pl-9 pr-8 h-9 text-sm bg-muted/40 border-none"
                                        value={value}
                                        onChange={(e) => onChange?.(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") onEnter?.(value ?? "");
                                        }}
                                    />
                                    {value && (
                                        <button
                                            type="button"
                                            onClick={onClear}
                                            aria-label="Limpiar búsqueda"
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                        >
                                            <X className="size-4" aria-hidden="true" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
                <div className="flex min-w-0 items-center justify-end justify-self-end gap-2">
                    {children}
                </div>
            </div>
        </header>
    );
}
