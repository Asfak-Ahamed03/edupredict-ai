import { Activity, ChartLine, FileUp, LayoutDashboard, ListChecks, LogOut, Menu, School, UsersRound, X } from "lucide-react";
import { Suspense, useEffect, useRef, type ComponentType } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { cn } from "../lib/utils";
import { Skeleton } from "./feedback";
import { Avatar, Logo } from "./ui";

type NavItem = { to: string; label: string; icon: ComponentType<{ className?: string }> };

const staffNav: NavItem[] = [
  { to: "/dashboard", label: "Caseload", icon: ListChecks },
  { to: "/upload", label: "Import data", icon: FileUp },
  { to: "/model", label: "Model card", icon: Activity },
];
const adminNav: NavItem[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard },
  { to: "/dashboard", label: "Caseload", icon: ListChecks },
  { to: "/admin/classes", label: "Classes", icon: School },
  { to: "/admin/people", label: "People", icon: UsersRound },
  { to: "/upload", label: "Import data", icon: FileUp },
  { to: "/model", label: "Model card", icon: Activity },
];
const studentNav: NavItem[] = [{ to: "/me", label: "My progress", icon: ChartLine }];

function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  return (
    <ul className="space-y-0.5">
      {items.map(({ to, label, icon: Icon }) => (
        <li key={to}>
          <NavLink
            to={to}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "group flex h-9 items-center gap-2.5 rounded-control px-2.5 text-sm transition-colors duration-150",
                isActive
                  ? "bg-surface font-medium text-ink shadow-panel ring-1 ring-line"
                  : "text-ink-2 hover:bg-[#e3e6e0] hover:text-ink",
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={cn("size-4 shrink-0", isActive ? "text-accent" : "text-ink-3 group-hover:text-ink-2")} />
                {label}
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function UserCard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <div className="flex items-center gap-2.5 rounded-control p-1.5">
      <Avatar name={user.full_name} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium leading-4">{user.full_name}</p>
        <p className="truncate text-xs capitalize text-ink-3">{user.role}</p>
      </div>
      <button
        type="button"
        onClick={() => { logout(); navigate("/login"); }}
        className="press grid size-8 place-items-center rounded-control text-ink-3 hover:bg-[#e3e6e0] hover:text-ink"
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}

export function PageFallback() {
  return (
    <div aria-busy className="space-y-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80" />
      <Skeleton className="h-64 w-full rounded-panel" />
    </div>
  );
}

export default function Layout() {
  const { user } = useAuth();
  const location = useLocation();
  const drawer = useRef<HTMLDialogElement>(null);
  const items = user?.role === "student" ? studentNav : user?.role === "admin" ? adminNav : staffNav;
  const closeDrawer = () => drawer.current?.close();

  useEffect(() => { closeDrawer(); window.scrollTo({ top: 0 }); }, [location.pathname]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:shadow-raised">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <div className="hidden border-r border-line bg-panel lg:block">
      <aside className="sticky top-0 flex h-dvh flex-col px-3 py-4">
        <div className="px-2 pb-6"><Logo /></div>
        <nav aria-label="Main" className="flex-1"><NavLinks items={items} /></nav>
        <div className="border-t border-line pt-3"><UserCard /></div>
      </aside>
      </div>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-canvas/90 px-4 backdrop-blur-md lg:hidden">
        <Logo />
        <button
          type="button"
          className="press grid size-10 place-items-center rounded-control text-ink-2 hover:bg-panel"
          aria-label="Open menu"
          aria-haspopup="dialog"
          onClick={() => drawer.current?.showModal()}
        >
          <Menu className="size-5" />
        </button>
      </header>

      <dialog
        ref={drawer}
        aria-label="Menu"
        onClick={(e) => { if (e.target === drawer.current) closeDrawer(); }}
        className="drawer fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(300px,86vw)] max-w-none bg-panel p-0 text-ink shadow-overlay backdrop:bg-ink/30"
      >
        <div className="flex h-full flex-col px-3 py-4">
          <div className="flex items-center justify-between px-2 pb-6">
            <Logo />
            <button type="button" onClick={closeDrawer} aria-label="Close menu"
              className="press grid size-10 place-items-center rounded-control text-ink-2 hover:bg-[#e3e6e0]">
              <X className="size-5" />
            </button>
          </div>
          <nav aria-label="Main" className="flex-1"><NavLinks items={items} onNavigate={closeDrawer} /></nav>
          <div className="border-t border-line pt-3"><UserCard /></div>
        </div>
      </dialog>

      <main id="main" className="min-w-0 px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-10">
        <div key={location.pathname} className="mx-auto w-full max-w-[1180px] animate-enter">
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
