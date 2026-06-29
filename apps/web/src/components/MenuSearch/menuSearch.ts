import type { ReactNode } from 'react';
import type { ProtectedRoute } from '../../routes/protectedRoutes';

export interface SearchableMenuItem {
  label: string;
  path: string;
  parentLabels: string[];
  fullLabel: string;
  icon?: ReactNode;
  keywords: string[];
}

export function flattenMenuRoutes(
  routes: ProtectedRoute[],
  parentLabels: string[] = [],
  inheritedIcon?: ReactNode,
): SearchableMenuItem[] {
  return routes.flatMap((route) => {
    const labels = [...parentLabels, route.label];
    const icon = route.icon ?? inheritedIcon;
    const currentItem: SearchableMenuItem[] = route.path
      ? [
          {
            label: route.label,
            path: route.path,
            parentLabels,
            fullLabel: labels.join(' > '),
            icon,
            keywords: route.keywords ?? [],
          },
        ]
      : [];

    const childItems = route.children
      ? flattenMenuRoutes(route.children, labels, icon)
      : [];

    return [...currentItem, ...childItems];
  });
}

function normalizeSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

export function searchMenuItems(
  items: SearchableMenuItem[],
  query: string,
): SearchableMenuItem[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [];

  const terms = normalizedQuery.split(/\s+/);

  return items
    .map((item, menuOrder) => {
      const normalizedLabel = normalizeSearchText(item.label);
      const searchableText = normalizeSearchText(
        [item.fullLabel, item.path, ...item.keywords].join(' '),
      );

      if (!terms.every((term) => searchableText.includes(term))) return null;

      let score = 3;
      if (normalizedLabel === normalizedQuery) score = 0;
      else if (normalizedLabel.startsWith(normalizedQuery)) score = 1;
      else if (normalizedLabel.includes(normalizedQuery)) score = 2;

      return { item, menuOrder, score };
    })
    .filter(
      (
        result,
      ): result is { item: SearchableMenuItem; menuOrder: number; score: number } =>
        result !== null,
    )
    .sort((a, b) => a.score - b.score || a.menuOrder - b.menuOrder)
    .map(({ item }) => item);
}
