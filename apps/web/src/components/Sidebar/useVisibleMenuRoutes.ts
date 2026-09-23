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
): ProtectedRoute[] {
  return routes.map((route) => {
    const staticChildren = route.children
      ? mergeReportLaunchers(route.children, launchers)
      : [];
    const dynamicChildren = route.menuKey
      ? launchers
          .filter((launcher) => launcher.parentMenuKey === route.menuKey)
          .sort(
            (left, right) =>
              left.sortOrder - right.sortOrder ||
              left.label.localeCompare(right.label),
          )
          .map<ProtectedRoute>((launcher) => ({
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
          }))
      : [];

    if (staticChildren.length === 0 && dynamicChildren.length === 0) {
      return { ...route, children: route.children };
    }

    return {
      ...route,
      children: [...staticChildren, ...dynamicChildren],
    };
  });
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
  }>({ reports: [], dashboards: [] });

  useEffect(() => {
    let active = true;
    let latestRequest = 0;
    setLaunchers({ reports: [], dashboards: [] });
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
    };
    load();
    window.addEventListener("dashboard-launchers:changed", load);
    window.addEventListener("report-launchers:changed", load);
    return () => {
      active = false;
      window.removeEventListener("dashboard-launchers:changed", load);
      window.removeEventListener("report-launchers:changed", load);
    };
  }, [token, userId, permissions]);

  return useMemo(() => {
    const userPermissions = Array.isArray(permissions) ? permissions : [];
    const routesWithLaunchers = mergeReportLaunchers(
      protectedRoutes,
      [...launchers.reports, ...launchers.dashboards],
    );
    return filterRoutesByPermissions(
      routesWithLaunchers,
      userPermissions,
      userId,
    );
  }, [launchers, permissions, userId]);
}
