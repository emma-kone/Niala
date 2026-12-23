import { NavLink } from "@/components/layout/nav-link";
import { NAV_ITEMS, isNavActive } from "@/constants/navigation";
import { cn } from "@/utils/cn";

/** Entrées du menu, communes à la barre latérale (éventuellement repliée) et au menu mobile (`large`). */
export function NavList({ pathname, collapsed = false, large = false, onNavigate }: { pathname: string; collapsed?: boolean; large?: boolean; onNavigate?: () => void }) {
  return (
    <ul className="space-y-0.5">
      {NAV_ITEMS.map((item) => {
        const active = isNavActive(pathname, item);
        return (
          <li key={item.href}>
            <NavLink
              href={item.href}
              prefetch
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              aria-label={collapsed ? item.label : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                "relative flex items-center rounded-xl transition-colors",
                large ? "gap-3 px-3 py-2.5 text-sm" : "gap-2.5 py-2 text-[13px]",
                !large && (collapsed ? "justify-center px-2" : "px-2.5"),
                active ? "bg-[var(--nav-active)] font-medium text-[var(--nav-active-foreground)]" : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                active && !large && "niala-nav-active",
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" aria-hidden />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}
