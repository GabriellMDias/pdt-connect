import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import React from "react";
import { fieldControlBaseClass } from "../inputs/styles";
import LookupSearchModal from "./LookupSearchModal";

export type RemoteCodeDescriptionOption = {
  id: number;
  description: string;
};

type RemoteCodeDescriptionLookupProps = {
  value: RemoteCodeDescriptionOption | null;
  onChange: (option: RemoteCodeDescriptionOption | null) => void;
  searchOptions: (search: string) => Promise<RemoteCodeDescriptionOption[]>;
  disabled?: boolean;
  codePlaceholder?: string;
  descriptionPlaceholder?: string;
  invalidCodeMessage?: string;
  maxSuggestions?: number;
  modalTitle?: string;
  modalLabelHeader?: string;
};

const inputBaseClass = [
  fieldControlBaseClass,
  "rounded-none",
].join(" ");

export default function RemoteCodeDescriptionLookup({
  value,
  onChange,
  searchOptions,
  disabled = false,
  codePlaceholder = "Codigo",
  descriptionPlaceholder = "Descricao",
  invalidCodeMessage = "Codigo informado nao existe neste contexto.",
  maxSuggestions = 8,
  modalTitle = "Selecionar item",
  modalLabelHeader = "Descricao",
}: RemoteCodeDescriptionLookupProps) {
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const [codeInput, setCodeInput] = React.useState("");
  const [descriptionQuery, setDescriptionQuery] = React.useState("");
  const [suggestionsOpen, setSuggestionsOpen] = React.useState(false);
  const [suggestions, setSuggestions] = React.useState<RemoteCodeDescriptionOption[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = React.useState(false);
  const [invalidCode, setInvalidCode] = React.useState(false);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [modalSearch, setModalSearch] = React.useState("");
  const [modalRows, setModalRows] = React.useState<RemoteCodeDescriptionOption[]>([]);
  const [modalLoading, setModalLoading] = React.useState(false);

  React.useEffect(() => {
    if (value) {
      setCodeInput(String(value.id));
      setDescriptionQuery(value.description);
      setInvalidCode(false);
      return;
    }

    setCodeInput("");
    setDescriptionQuery("");
  }, [value]);

  React.useEffect(() => {
    if (!suggestionsOpen) return;
    const onDocumentMouseDown = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocumentMouseDown);
    return () => document.removeEventListener("mousedown", onDocumentMouseDown);
  }, [suggestionsOpen]);

  React.useEffect(() => {
    if (!suggestionsOpen || disabled) return;
    const handle = window.setTimeout(async () => {
      setSuggestionsLoading(true);
      try {
        const rows = await searchOptions(descriptionQuery.trim());
        setSuggestions(rows.slice(0, maxSuggestions));
      } catch {
        setSuggestions([]);
      } finally {
        setSuggestionsLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(handle);
  }, [descriptionQuery, disabled, maxSuggestions, searchOptions, suggestionsOpen]);

  React.useEffect(() => {
    if (!modalOpen || disabled) return;
    const handle = window.setTimeout(async () => {
      setModalLoading(true);
      try {
        setModalRows(await searchOptions(modalSearch.trim()));
      } catch {
        setModalRows([]);
      } finally {
        setModalLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(handle);
  }, [disabled, modalOpen, modalSearch, searchOptions]);

  const handleCodeChange = async (rawValue: string) => {
    const clean = rawValue.replace(/\D/g, "");
    setCodeInput(clean);
    setSuggestionsOpen(false);

    if (!clean) {
      onChange(null);
      setInvalidCode(false);
      setDescriptionQuery("");
      return;
    }

    const parsedCode = Number(clean);
    try {
      const rows = await searchOptions(clean);
      const match = rows.find((option) => option.id === parsedCode) ?? null;
      if (match) {
        onChange(match);
        setInvalidCode(false);
        setDescriptionQuery(match.description);
      } else {
        onChange(null);
        setInvalidCode(true);
        setDescriptionQuery("");
      }
    } catch {
      onChange(null);
      setInvalidCode(true);
      setDescriptionQuery("");
    }
  };

  const handleDescriptionChange = (nextValue: string) => {
    setDescriptionQuery(nextValue);
    setCodeInput("");
    setInvalidCode(false);
    if (value) onChange(null);
    setSuggestionsOpen(true);
  };

  const selectOption = (option: RemoteCodeDescriptionOption) => {
    onChange(option);
    setCodeInput(String(option.id));
    setDescriptionQuery(option.description);
    setInvalidCode(false);
    setSuggestionsOpen(false);
    setModalOpen(false);
  };

  const clearSelection = () => {
    onChange(null);
    setCodeInput("");
    setDescriptionQuery("");
    setInvalidCode(false);
    setSuggestionsOpen(false);
  };

  return (
    <div className="space-y-1" ref={wrapperRef}>
      <div className="flex">
        <div className="relative w-[140px] shrink-0">
          <input
            type="text"
            inputMode="numeric"
            className={[
              inputBaseClass,
              "rounded-l-md pr-8",
              invalidCode
                ? "border-red-500 focus:border-red-500 focus:ring-red-200 dark:border-red-500 dark:focus:ring-red-500/20"
                : "",
            ].join(" ")}
            value={codeInput}
            onChange={(event) => void handleCodeChange(event.target.value)}
            placeholder={codePlaceholder}
            disabled={disabled}
          />
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-neutral-500 transition-colors hover:text-neutral-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-neutral-300 dark:hover:text-neutral-100"
            onClick={() => {
              if (disabled) return;
              setSuggestionsOpen(false);
              setModalSearch(descriptionQuery);
              setModalOpen(true);
            }}
            disabled={disabled}
            title="Pesquisar"
            aria-label="Pesquisar"
          >
            <SearchIcon fontSize="small" />
          </button>
        </div>

        <div className="relative min-w-0 flex-1">
          <input
            type="text"
            className={`${inputBaseClass} rounded-r-md border-l-0 pr-9`}
            value={descriptionQuery}
            onChange={(event) => handleDescriptionChange(event.target.value)}
            onFocus={() => setSuggestionsOpen(true)}
            placeholder={descriptionPlaceholder}
            disabled={disabled}
          />

          {(value || codeInput || descriptionQuery) && (
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-neutral-500 transition-colors hover:text-neutral-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-neutral-300 dark:hover:text-neutral-100"
              onClick={clearSelection}
              disabled={disabled}
              title="Limpar"
              aria-label="Limpar"
            >
              <CloseIcon fontSize="small" />
            </button>
          )}

          {suggestionsOpen && (
            <div className="absolute left-0 right-0 z-[80] mt-1 max-h-56 overflow-y-auto rounded-md border border-neutral-200 bg-white shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
              {suggestionsLoading ? (
                <div className="px-3 py-2 text-sm text-neutral-500 dark:text-neutral-400">
                  Carregando...
                </div>
              ) : suggestions.length === 0 ? (
                <div className="px-3 py-2 text-sm text-neutral-500 dark:text-neutral-400">
                  Nenhum resultado encontrado.
                </div>
              ) : (
                suggestions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className="flex w-full cursor-pointer items-center gap-2 border-b border-neutral-100 px-3 py-2 text-left text-sm text-neutral-700 transition-colors last:border-b-0 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
                    onClick={() => selectOption(option)}
                  >
                    <span className="w-16 shrink-0 font-medium text-neutral-500 dark:text-neutral-400">
                      {option.id}
                    </span>
                    <span className="min-w-0 truncate">{option.description}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {invalidCode && (
        <p className="text-xs text-red-600 dark:text-red-400">{invalidCodeMessage}</p>
      )}

      <LookupSearchModal
        open={modalOpen}
        title={modalTitle}
        search={modalSearch}
        onSearchChange={setModalSearch}
        loading={modalLoading}
        rows={modalRows.map((option) => ({
          id: option.id,
          label: option.description,
        }))}
        onSelect={(selectedCode) => {
          const selected = modalRows.find((option) => option.id === selectedCode);
          if (!selected) return;
          selectOption(selected);
        }}
        onClose={() => setModalOpen(false)}
        labelHeader={modalLabelHeader}
      />
    </div>
  );
}
