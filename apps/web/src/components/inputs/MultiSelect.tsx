import React, { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import Popover from "@mui/material/Popover";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  fieldControlBaseClass,
  fieldControlInteractiveClass,
  fieldMenuSurfaceClass,
} from "./styles";

export type Option = {
  value: string | number;
  label: string;
  disabled?: boolean;
};
type Props = {
  options: Option[];
  value: Array<string | number>;
  onChange: (values: Array<string | number>) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  searchable?: boolean;
  showSelectAll?: boolean;
  clearable?: boolean;
  maxMenuHeight?: number;
  ariaLabel?: string;
  selectedLabels?: Record<string, string>;
  showValueInLabel?: boolean;
  single?: boolean;
  portal?: boolean;
  virtualized?: boolean;
  onOpenChange?: (open: boolean) => void;
  remote?: {
    search: string;
    onSearch: (search: string) => void;
    loading: boolean;
    hasMore: boolean;
    onLoadMore: () => void;
    error?: string;
    onRetry: () => void;
    capped?: boolean;
  };
};

export default function MultiSelect({
  options,
  value,
  onChange,
  placeholder = "Selecione...",
  className,
  disabled,
  searchable = true,
  showSelectAll = true,
  clearable = true,
  maxMenuHeight = 240,
  ariaLabel,
  selectedLabels,
  showValueInLabel = false,
  single = false,
  portal = false,
  virtualized = false,
  onOpenChange,
  remote,
}: Props) {
  const [open, setOpen] = useState(false);
  const menuOpen = open && !disabled;
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocus = useRef<{ value: string; options: Option[] } | null>(null);
  // The Popover mounts after the parent's layout effect. Re-render when its viewport exists.
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  useEffect(() => {
    onOpenChange?.(menuOpen);
  }, [menuOpen, onOpenChange]);
  const selectedSet = useMemo(() => new Set(value.map(String)), [value]);
  const displayLabel = (optionValue: string | number, optionLabel: string) => {
    if (
      !showValueInLabel ||
      optionLabel === "Carregando..." ||
      optionLabel === String(optionValue)
    ) return optionLabel;
    const prefix = `${optionValue} - `;
    return optionLabel.startsWith(prefix)
      ? optionLabel
      : `${prefix}${optionLabel}`;
  };
  const filtered = useMemo(() => {
    if (remote || !query.trim()) return options;
    return options.filter((option) =>
      option.label.toLowerCase().includes(query.toLowerCase()) ||
      (showValueInLabel && String(option.value).toLowerCase().includes(query.toLowerCase())),
    );
  }, [options, query, remote, showValueInLabel]);
  useEffect(() => {
    if (!menuOpen || pendingFocus.current?.options !== filtered)
      pendingFocus.current = null;
  }, [menuOpen, filtered]);
  const allEnabledValues = useMemo(
    () =>
      options
        .filter((option) => !option.disabled)
        .map((option) => String(option.value)),
    [options],
  );
  const allSelected =
    allEnabledValues.length > 0 &&
    allEnabledValues.every((item) => selectedSet.has(item));
  const virtual = useVirtualizer({
    count: virtualized ? filtered.length : 0,
    getScrollElement: () => scrollElement,
    estimateSize: () => 36,
    overscan: 5,
    enabled: menuOpen && virtualized,
  });
  function dismissMenu() {
    pendingFocus.current = null;
    const trigger = buttonRef.current;
    // Restore inline focus only while the menu still owns it; MUI handles portals.
    if (!portal && trigger?.isConnected && !trigger.disabled &&
      menuRef.current?.contains(document.activeElement)) {
      trigger.focus({ preventScroll: true });
    }
    setOpen(false);
  }
  function toggle(next: string | number) {
    if (disabled) return;
    if (single) {
      onChange([next]);
      dismissMenu();
      return;
    }
    const selection = new Set(selectedSet);
    if (selection.has(String(next))) selection.delete(String(next));
    else selection.add(String(next));
    onChange([...selection]);
  }
  function toggleAll() {
    if (disabled) return;
    if (!remote) {
      onChange(allSelected ? [] : allEnabledValues);
      return;
    }
    const selection = new Set(selectedSet);
    for (const item of allEnabledValues) {
      if (allSelected) selection.delete(item);
      else selection.add(item);
    }
    onChange([...selection]);
  }
  useEffect(() => {
    if (portal) return;
    function outside(event: MouseEvent) {
      if (
        !containerRef.current?.contains(event.target as Node) &&
        !menuRef.current?.contains(event.target as Node)
      )
        setOpen(false);
    }
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [portal]);
  function menuKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      dismissMenu();
      return;
    }
    const button = event.target instanceof Element
      ? event.target.closest<HTMLButtonElement>("button")
      : null;
    // Buttons own Enter/Space activation; auxiliary controls also own their arrows.
    if (button && button.getAttribute("role") !== "option") return;
    if (
      !["ArrowDown", "ArrowUp"].includes(event.key) ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.nativeEvent.isComposing
    ) return;
    event.preventDefault();
    const pending = pendingFocus.current;
    const current = pending?.options === filtered
      ? filtered.findIndex(option => String(option.value) === pending.value)
      : filtered.findIndex(option => optionRefs.current.get(String(option.value)) === button);
    const step = event.key === "ArrowDown" ? 1 : -1;
    let next = current < 0 ? (step === 1 ? 0 : filtered.length - 1) : current + step;
    while (next >= 0 && next < filtered.length && filtered[next].disabled) next += step;
    if (next < 0 || next >= filtered.length) return;
    const key = String(filtered[next].value);
    pendingFocus.current = { value: key, options: filtered };
    setActiveIndex(next);
    if (virtualized) virtual.scrollToIndex(next);
    const node = optionRefs.current.get(key);
    if (node) {
      pendingFocus.current = null;
      node.focus({ preventScroll: virtualized });
    }
  }
  const label =
    value.length === 0
      ? placeholder
      : value.length === 1
        ? displayLabel(
            value[0],
            options.find((option) => String(option.value) === String(value[0]))
              ?.label ??
              selectedLabels?.[String(value[0])] ??
              String(value[0]),
          )
        : value.length + " selecionadas";
  const row = (option: Option, index: number, style?: React.CSSProperties) => (
    <button
      key={String(option.value)}
      type="button"
      ref={(node) => {
        const key = String(option.value);
        if (node) optionRefs.current.set(key, node);
        else optionRefs.current.delete(key);
        const pending = pendingFocus.current;
        if (node && pending?.value === key && pending.options === filtered && menuOpen && !disabled && !option.disabled) {
          // A virtual row can only receive DOM focus after it mounts.
          pendingFocus.current = null;
          node.focus({ preventScroll: true });
        }
      }}
      disabled={disabled || option.disabled}
      style={style}
      onFocus={() => setActiveIndex(index)}
      onClick={() => toggle(option.value)}
      className={clsx(
        "flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-neutral-800 dark:text-neutral-100",
        "cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-700/50",
        activeIndex === index && "bg-neutral-100 dark:bg-neutral-700/40",
        (disabled || option.disabled) && "cursor-not-allowed opacity-50",
      )}
      role="option"
      aria-selected={selectedSet.has(String(option.value))}
    >
      <span
        className={clsx(
          "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
          selectedSet.has(String(option.value))
            ? "border-pilar-green bg-pilar-green text-white"
            : "border-neutral-400 bg-transparent",
        )}
      >
        {selectedSet.has(String(option.value)) && (
          <svg width="12" height="12" viewBox="0 0 20 20">
            <path
              d="M5 10l3 3 7-7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
        )}
      </span>
      <span className="truncate" title={displayLabel(option.value, option.label)}>
        {displayLabel(option.value, option.label)}
      </span>
    </button>
  );
  const menu = (
    <div
      ref={menuRef}
      className={clsx(
        fieldMenuSurfaceClass,
        !portal && "absolute z-20 mt-2 w-full",
      )}
      onKeyDown={menuKey}
      tabIndex={-1}
    >
      <div className="flex items-center justify-between border-b border-neutral-200 px-2 py-2 dark:border-neutral-700">
        {showSelectAll && !single ? (
          <button
            type="button"
            disabled={disabled || (remote?.loading && !options.length)}
            className="cursor-pointer rounded px-2 py-1 text-sm text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-700/50"
            onClick={toggleAll}
          >
            {remote?.hasMore || remote?.capped || remote?.search
              ? allSelected
                ? "Desmarcar carregadas"
                : "Selecionar carregadas"
              : allSelected
                ? "Desmarcar todas"
                : "Selecionar todas"}
          </button>
        ) : (
          <span />
        )}
        {clearable && (
          <button
            type="button"
            title="Limpar seleção"
            aria-label="Limpar seleção"
            disabled={disabled}
            onClick={() => { if (!disabled) onChange([]); }}
            className="rounded px-2 py-1 text-sm text-neutral-600 dark:text-neutral-300"
          >
            Limpar
          </button>
        )}
      </div>
      {searchable && (
        <div className="px-2 pt-2">
          <input
            autoFocus
            disabled={disabled}
            value={remote?.search ?? query}
            onChange={(event) => {
              if (disabled) return;
              pendingFocus.current = null;
              setActiveIndex(-1);
              if (remote) remote.onSearch(event.target.value);
              else setQuery(event.target.value);
              scrollElement?.scrollTo({ top: 0 });
            }}
            placeholder="Buscar..."
            aria-label={ariaLabel ? "Buscar " + ariaLabel : "Buscar opções"}
            className={clsx(fieldControlBaseClass, "mb-2 rounded-lg")}
          />
        </div>
      )}
      <div
        ref={setScrollElement}
        style={{
          maxHeight: maxMenuHeight,
          ...(virtualized && filtered.length
            ? { height: Math.min(maxMenuHeight, filtered.length * 36) }
            : {}),
        }}
        className="overflow-auto"
        role="listbox"
        aria-label={ariaLabel}
        aria-multiselectable={!single}
        onScroll={(event) => {
          const node = event.currentTarget;
          if (
            !disabled &&
            remote?.hasMore &&
            !remote.loading &&
            !remote.error &&
            !remote.capped &&
            node.scrollTop + node.clientHeight >= node.scrollHeight - 72
          )
            remote.onLoadMore();
        }}
      >
        {!filtered.length && !remote?.loading && (
          <div className="px-3 py-2 text-sm text-neutral-500">Sem opções</div>
        )}
        {virtualized ? (
          <div style={{ height: virtual.getTotalSize(), position: "relative" }}>
            {virtual
              .getVirtualItems()
              .map((item) =>
                row(filtered[item.index], item.index, {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  height: item.size,
                  transform: "translateY(" + item.start + "px)",
                }),
              )}
          </div>
        ) : (
          filtered.map((option, index) => row(option, index))
        )}
      </div>
      {remote?.loading && (
        <div role="status" className="px-3 py-2 text-xs text-neutral-500">
          Carregando...
        </div>
      )}
      {remote?.error && (
        <div role="alert" className="px-3 py-2 text-xs text-red-600">
          {remote.error}{" "}
          <button type="button" disabled={disabled} onClick={() => { if (!disabled) remote.onRetry(); }} className="underline">
            Tentar novamente
          </button>
        </div>
      )}
      {remote?.capped ? (
        <p className="px-3 py-2 text-xs text-neutral-500">
          Refine a busca para encontrar mais opções.
        </p>
      ) : (
        remote?.hasMore &&
        !remote.loading &&
        !remote.error && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => { if (!disabled) remote.onLoadMore(); }}
            className="w-full px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300"
          >
            Carregar mais
          </button>
        )
      )}
    </div>
  );
  return (
    <div ref={containerRef} className={clsx("relative", className)}>
      <button
        ref={buttonRef}
        type="button"
        className={clsx(
          fieldControlInteractiveClass,
          "inline-flex items-center justify-between",
          disabled && "cursor-not-allowed opacity-60",
        )}
        onClick={() => !disabled && setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (disabled) return;
          if (["ArrowDown", "Enter", " "].includes(event.key)) {
            event.preventDefault();
            setOpen(true);
            setActiveIndex(-1);
          }
        }}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={menuOpen}
        disabled={disabled}
        title={value.length ? value.join(", ") : undefined}
      >
        <span
          className={clsx(
            "truncate",
            !value.length && "text-neutral-500 dark:text-neutral-400",
          )}
        >
          {label}
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          className="ml-2 shrink-0 opacity-80"
        >
          <path
            d="M6 8l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {portal ? (
        <Popover
          open={menuOpen}
          anchorEl={buttonRef.current}
          onClose={() => setOpen(false)}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
          transformOrigin={{ vertical: "top", horizontal: "left" }}
          marginThreshold={8}
          slotProps={{
            paper: {
              sx: {
                width: Math.max(buttonRef.current?.clientWidth ?? 280, 280),
                maxWidth: "calc(100vw - 16px)",
                maxHeight: "calc(100dvh - 16px)",
              },
            },
          }}
        >
          {menu}
        </Popover>
      ) : (
        menuOpen && menu
      )}
    </div>
  );
}
