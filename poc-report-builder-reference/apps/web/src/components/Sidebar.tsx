import { Database, FileText, LayoutDashboard } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { cn } from "../lib/cn";

const links = [
  { to: "/", label: "Início", icon: LayoutDashboard },
  { to: "/connections", label: "Conexões", icon: Database },
  { to: "/reports", label: "Relatórios", icon: FileText }
];

export function Sidebar() {
  return (
    <aside className="border-line bg-panel md:fixed md:inset-y-0 md:left-0 md:w-64 md:border-r">
      <div className="flex h-16 items-center border-b border-line px-5">
        <Link to="/" className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label="Ir para o início">
          <div className="text-sm font-bold tracking-wide text-ink">Report Builder</div>
          <div className="text-xs text-muted">NestJS + React POC</div>
        </Link>
      </div>
      <nav className="flex gap-1 overflow-x-auto p-3 md:grid md:overflow-visible" aria-label="Navegação principal">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) =>
                cn(
                  "flex min-w-max items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-slate-100 hover:text-ink",
                  isActive && "bg-blue-50 text-accent"
                )
              }
            >
              <Icon size={18} />
              {link.label}
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}
