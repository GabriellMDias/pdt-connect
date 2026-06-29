import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import SearchIcon from "@mui/icons-material/Search";
import { useNavigate } from "react-router-dom";
import { useVisibleMenuRoutes } from "../Sidebar/useVisibleMenuRoutes";
import {
  flattenMenuRoutes,
  searchMenuItems,
  type SearchableMenuItem,
} from "./menuSearch";

const MAX_RESULTS = 8;

export default function GlobalMenuSearch() {
  const navigate = useNavigate();
  const visibleRoutes = useVisibleMenuRoutes();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const listboxId = useId();
  const [query, setQuery] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const searchableItems = useMemo(
    () => flattenMenuRoutes(visibleRoutes),
    [visibleRoutes],
  );
  const results = useMemo(
    () => searchMenuItems(searchableItems, query).slice(0, MAX_RESULTS),
    [query, searchableItems],
  );
  const hasQuery = query.trim().length > 0;

  const closeSearch = useCallback((blurInput = false) => {
    setIsDropdownOpen(false);
    setIsExpanded(false);
    if (blurInput) inputRef.current?.blur();
  }, []);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (target && !rootRef.current?.contains(target)) {
        closeSearch(true);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [closeSearch]);

  useEffect(() => {
    setSelectedIndex((current) => {
      if (results.length === 0) return 0;
      return Math.min(current, results.length - 1);
    });
  }, [results.length]);

  useEffect(() => {
    if (!isDropdownOpen || results.length === 0) return;
    optionRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [isDropdownOpen, results.length, selectedIndex]);

  const selectItem = useCallback(
    (item: SearchableMenuItem) => {
      navigate(item.path);
      setQuery("");
      setSelectedIndex(0);
      closeSearch(true);
    },
    [closeSearch, navigate],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSearch(true);
      return;
    }

    if (!isDropdownOpen || results.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((current) => (current + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex(
        (current) => (current - 1 + results.length) % results.length,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      selectItem(results[selectedIndex]);
    }
  };

  return (
    <div
      ref={rootRef}
      className={[
        "relative h-9 shrink-0 transition-[width] duration-300 ease-out",
        isExpanded ? "w-[min(20rem,calc(100vw-9rem))]" : "w-10 sm:w-44",
      ].join(" ")}
      data-layout-menu-search-root
    >
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 z-10 -translate-y-1/2 text-neutral-500 dark:text-neutral-300"
        fontSize="small"
      />
      <input
        ref={inputRef}
        type="search"
        value={query}
        placeholder="Pesquisar"
        autoComplete="off"
        aria-label="Pesquisar telas e menus"
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-expanded={isDropdownOpen}
        aria-activedescendant={
          isDropdownOpen && results.length > 0
            ? `${listboxId}-option-${selectedIndex}`
            : undefined
        }
        role="combobox"
        className="h-full w-full rounded-xl border border-neutral-300 bg-white/90 pl-9 pr-3 text-sm text-neutral-800 outline-none transition-all duration-200 placeholder:text-neutral-400 hover:border-neutral-400 focus:border-emerald-400 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-white/15 dark:bg-white/5 dark:text-neutral-100 dark:placeholder:text-neutral-500 dark:hover:border-white/30 dark:focus:border-emerald-400/60 dark:focus:bg-white/10 dark:focus:ring-emerald-400/15 [&::-webkit-search-cancel-button]:hidden"
        onFocus={() => {
          setIsExpanded(true);
          setIsDropdownOpen(hasQuery);
        }}
        onBlur={(event) => {
          const nextFocusedElement = event.relatedTarget as Node | null;
          if (
            !nextFocusedElement ||
            !rootRef.current?.contains(nextFocusedElement)
          ) {
            closeSearch();
          }
        }}
        onChange={(event) => {
          const nextQuery = event.target.value;
          setQuery(nextQuery);
          setSelectedIndex(0);
          setIsDropdownOpen(nextQuery.trim().length > 0);
        }}
        onKeyDown={handleKeyDown}
      />

      {isDropdownOpen && (
        <div
          id={listboxId}
          className="absolute right-0 top-full z-[100] mt-2.5 w-[min(24rem,calc(100vw-5rem))] overflow-hidden rounded-2xl border border-neutral-200 bg-white/95 shadow-[0_20px_48px_-22px_rgba(15,23,42,0.55)] ring-1 ring-black/5 backdrop-blur-md dark:border-white/15 dark:bg-pilar-default-bg-dark/95 dark:shadow-[0_24px_64px_-24px_rgba(0,0,0,0.85)] dark:ring-white/10"
        >
          {results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-neutral-500 dark:text-neutral-400">
              Nenhuma tela encontrada
            </p>
          ) : (
            <ul
              role="listbox"
              aria-label="Telas encontradas"
              className="max-h-80 overflow-y-auto py-1.5"
            >
              {results.map((item, index) => {
                const isSelected = index === selectedIndex;

                return (
                  <li
                    ref={(element) => {
                      optionRefs.current[index] = element;
                    }}
                    id={`${listboxId}-option-${index}`}
                    key={item.path}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <button
                      type="button"
                      className={[
                        "flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors",
                        isSelected
                          ? "bg-emerald-50 text-emerald-950 dark:bg-emerald-500/15 dark:text-emerald-50"
                          : "text-neutral-800 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-white/10",
                      ].join(" ")}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => selectItem(item)}
                    >
                      <span
                        aria-hidden="true"
                        className={[
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg [&_svg]:text-[19px]",
                          isSelected
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-200"
                            : "bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300",
                        ].join(" ")}
                      >
                        {item.icon ?? <SearchIcon fontSize="small" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {item.label}
                        </span>
                        <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">
                          {item.fullLabel}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
