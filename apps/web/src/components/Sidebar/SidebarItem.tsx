// src/components/Sidebar/SidebarItem.tsx
import { memo, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, matchPath } from "react-router-dom";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SidebarButton from "./SidebarButton";
import type { ProtectedRoute } from "../../routes/protectedRoutes";
import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";

interface Props {
  item: ProtectedRoute;
  isOpen: boolean;
  level?: number;
  onRequestOpen?: () => void; // <- novo: pedir para abrir o sidebar
}

function isRouteActive(path: string | undefined, pathname: string) {
  if (!path) return false;
  const exact = matchPath({ path, end: true }, pathname);
  const partial = matchPath({ path, end: false }, pathname);
  return Boolean(exact || partial);
}

function hasActiveDescendant(item: ProtectedRoute, pathname: string): boolean {
  return (item.children ?? []).some(
    (child) =>
      isRouteActive(child.path, pathname) || hasActiveDescendant(child, pathname),
  );
}

export default memo(function SidebarItem({
  item,
  isOpen,
  level = 0,
  onRequestOpen,
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const isActiveSelf = useMemo(
    () => isRouteActive(item.path, location.pathname),
    [item.path, location.pathname],
  );
  const [expanded, setExpanded] = useState(false);

  const anyChildActive = useMemo(
    () => hasActiveDescendant(item, location.pathname),
    [item, location.pathname],
  );
  const isActive = isActiveSelf || anyChildActive;

  // Auto-expand quando rota atual estiver dentro do grupo
  useEffect(() => {
    if (anyChildActive && !expanded) setExpanded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anyChildActive]);

  const handleClick = () => {
    // Se o sidebar está fechado, o primeiro clique apenas abre
    if (!isOpen) {
      onRequestOpen?.();
      if (item.children?.length) setExpanded(true);
      return;
    }

    if (item.children?.length) {
      setExpanded((v) => !v);
    } else if (item.path) {
      navigate(item.path);
    }
  };

  const indent = level * 14 + 16;

  return (
    <div>
      <SidebarButton
        icon={
          item.icon ||
          (item.children && (
            <ExpandMoreIcon
              className={clsx(
                "transition-transform duration-300",
                expanded ? "rotate-180" : "rotate-0",
              )}
            />
          ))
        }
        label={item.label}
        isOpen={isOpen}
        onClick={handleClick}
        style={{ paddingLeft: `${indent}px` }}
        className="w-full"
        active={isActive}
        expandable={Boolean(item.children?.length)}
      />

      <AnimatePresence initial={false}>
        {expanded && item.children?.length ? (
          <motion.div
            key="submenu"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            aria-label={`Submenu de ${item.label}`}
          >
            {item.children.map((child, idx) => (
              <SidebarItem
                key={`${child.label}-${idx}`}
                item={child}
                isOpen={isOpen}
                level={level + 1}
                onRequestOpen={onRequestOpen}
              />
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
});
