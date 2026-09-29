import AnalyticsIcon from "@mui/icons-material/Analytics";
import AssessmentIcon from "@mui/icons-material/Assessment";
import DescriptionIcon from "@mui/icons-material/Description";
import QueryStatsIcon from "@mui/icons-material/QueryStats";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import TableChartIcon from "@mui/icons-material/TableChart";
import { createElement, useEffect, useMemo, useState } from "react";
import { reportLaunchersApi } from "../../features/report-builder/api";
import {
  dashboardMenu,
  type DashboardMenuItem,
} from "../../features/dashboard-builder/api";
import type { ReportLauncherMenuItem } from "../../features/report-builder/types";
import type { LauncherMenuSection } from "../../features/report-builder/launcher-menu";
import {
  LAUNCHER_MENU_SECTIONS_CHANGED,
  menuSectionsApi,
} from "../../features/launchers/menu-sections-api";
import { useAuth } from "../../hooks/useAuth";
import {
  protectedRoutes,
  type ProtectedRoute,
} from "../../routes/protectedRoutes";
import { filterRoutesByPermissions } from "./filterRoutesByPermissions";

type DynamicMenuLauncher =
  | Omit<ReportLauncherMenuItem, "launcherKey">
  | DashboardMenuItem;

export function mergeReportLaunchers(
  routes: ProtectedRoute[],
  launchers: DynamicMenuLauncher[],
  sections: LauncherMenuSection[] = [],
): ProtectedRoute[] {
  const childrenFor = (
    parentMenuKey: string | null,
    visited = new Set<string>(),
  ): ProtectedRoute[] => {
    const dynamicChildren: Array<{
      sortOrder: number;
      label: string;
      route: ProtectedRoute;
    }> = launchers
      .filter((launcher) => launcher.parentMenuKey === parentMenuKey)
      .map((launcher) => ({
        sortOrder: launcher.sortOrder,
        label: launcher.label,
        route: {
          path: launcher.path,
          label: launcher.label,
          icon: launcherIcon(launcher.iconKey),
          showInSidebar: true,
          keywords: [
            "dashboardKey" in launcher ? "dashboard" : "relatorio",
            "dashboardKey" in launcher
              ? launcher.dashboardKey
              : launcher.reportKey,
            launcher.description ?? "",
            ...(launcher.keywords ?? []),
          ],
        } as ProtectedRoute,
      }));
    const sectionChildren: Array<{
      sortOrder: number;
      label: string;
      route: ProtectedRoute;
    }> = sections
      .filter(
        (section) =>
          section.parentMenuKey === parentMenuKey && !visited.has(section.key),
      )
      .map((section) => {
        const nested = childrenFor(
          section.key,
          new Set([...visited, section.key]),
        );
        return {
          sortOrder: section.sortOrder,
          label: section.label,
          route: {
            menuKey: section.key,
            label: section.label,
            icon: launcherIcon(section.iconKey),
            showInSidebar: true,
            children: nested,
          } as ProtectedRoute,
        };
      })
      .filter((item) => item.route.children?.length);
    return [...dynamicChildren, ...sectionChildren]
      .sort(
        (left, right) =>
          left.sortOrder - right.sortOrder ||
          left.label.localeCompare(right.label),
      )
      .map((item) => item.route);
  };
  const mergeStatic = (items: ProtectedRoute[]): ProtectedRoute[] =>
    items.map((route) => {
      const staticChildren = route.children ? mergeStatic(route.children) : [];
      const dynamicChildren = route.menuKey ? childrenFor(route.menuKey) : [];
      return dynamicChildren.length || staticChildren.length
        ? { ...route, children: [...staticChildren, ...dynamicChildren] }
        : { ...route, children: route.children };
    });
  return [...mergeStatic(routes), ...childrenFor(null)];
}

const launcherIcons = {
  assessment: AssessmentIcon,
  description: DescriptionIcon,
  "table-chart": TableChartIcon,
  analytics: AnalyticsIcon,
  "receipt-long": ReceiptLongIcon,
  "query-stats": QueryStatsIcon,
} as const;

function launcherIcon(iconKey?: string | null) {
  const Icon =
    launcherIcons[
      (iconKey && iconKey in launcherIcons
        ? iconKey
        : "assessment") as keyof typeof launcherIcons
    ];
  return createElement(Icon);
}

export function useVisibleMenuRoutes() {
  const { permissions, token, userId } = useAuth();
  const [launchers, setLaunchers] = useState<{
    reports: ReportLauncherMenuItem[];
    dashboards: DashboardMenuItem[];
    sections: LauncherMenuSection[];
  }>({ reports: [], dashboards: [], sections: [] });

  useEffect(() => {
    let active = true;
    let latestRequest = 0;
    setLaunchers({ reports: [], dashboards: [], sections: [] });
    if (!token)
      return () => {
        active = false;
      };
    const load = () => {
      const request = ++latestRequest;
      void reportLaunchersApi
        .menu(token)
        .then((items) => {
          if (active && request === latestRequest)
            setLaunchers((current) => ({ ...current, reports: items }));
        })
        .catch(() => {
          if (active && request === latestRequest)
            setLaunchers((current) => ({ ...current, reports: [] }));
        });
      void dashboardMenu(token)
        .then((items) => {
          if (active && request === latestRequest)
            setLaunchers((current) => ({ ...current, dashboards: items }));
        })
        .catch(() => {
          if (active && request === latestRequest)
            setLaunchers((current) => ({ ...current, dashboards: [] }));
        });
      void menuSectionsApi
        .list(token)
        .then((items) => {
          if (active && request === latestRequest)
            setLaunchers((current) => ({ ...current, sections: items }));
        })
        .catch(() => {
          if (active && request === latestRequest)
            setLaunchers((current) => ({ ...current, sections: [] }));
        });
    };
    load();
    window.addEventListener("dashboard-launchers:changed", load);
    window.addEventListener("report-launchers:changed", load);
    window.addEventListener(LAUNCHER_MENU_SECTIONS_CHANGED, load);
    return () => {
      active = false;
      window.removeEventListener("dashboard-launchers:changed", load);
      window.removeEventListener("report-launchers:changed", load);
      window.removeEventListener(LAUNCHER_MENU_SECTIONS_CHANGED, load);
    };
  }, [token, userId, permissions]);

  return useMemo(() => {
    const userPermissions = Array.isArray(permissions) ? permissions : [];
    const routesWithLaunchers = mergeReportLaunchers(
      protectedRoutes,
      [...launchers.reports, ...launchers.dashboards],
      launchers.sections,
    );
    return filterRoutesByPermissions(
      routesWithLaunchers,
      userPermissions,
      userId,
    );
  }, [launchers, permissions, userId]);
}
