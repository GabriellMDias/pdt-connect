import { useEffect, useState } from "react";
import { fieldControlBaseClass } from "../../../../components/inputs/styles";
import type { ParameterType } from "../types/parameters";

export type EditorProps = {
  type: ParameterType;
  value: unknown;
  disabled?: boolean;
  secret?: boolean;
  ariaLabel?: string;
  onChange: (value: unknown) => void;
};

function coerceBool(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0" || normalized === "") return false;
  }
  return Boolean(value);
}

function inputValue(value: unknown): string | number {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "boolean") return value ? "true" : "false";
  return JSON.stringify(value);
}

function JsonEditor({
  value,
  disabled,
  onChange,
}: {
  value: unknown;
  disabled?: boolean;
  onChange: (value: unknown) => void;
}) {
  const [text, setText] = useState(value == null ? "" : JSON.stringify(value, null, 2));

  useEffect(() => {
    setText(value == null ? "" : JSON.stringify(value, null, 2));
  }, [value]);

  return (
    <textarea
      rows={6}
      className={`${fieldControlBaseClass} min-h-[120px] font-mono text-xs`}
      value={text}
      onChange={(event) => {
        const raw = event.target.value;
        setText(raw);
        try {
          onChange(JSON.parse(raw));
        } catch {
          // Mantem o texto parcial ate virar JSON valido.
        }
      }}
      placeholder={'{\n  "key": "value"\n}'}
      disabled={disabled}
    />
  );
}

export function ValueEditor({
  type,
  value,
  disabled,
  secret,
  ariaLabel,
  onChange,
}: EditorProps) {
  if (type === "BOOL") {
    const checked = coerceBool(value);

    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={
          ariaLabel ?? (checked ? "Parametro ativo" : "Parametro inativo")
        }
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
        disabled={disabled}
        className={`inline-flex h-9 min-w-[128px] items-center justify-between gap-3 rounded-xl border px-3 text-sm font-semibold transition-colors ${
          checked
            ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
            : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-white/15 dark:bg-pilar-default-bg-dark dark:text-neutral-300 dark:hover:bg-white/10"
        } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
      >
        <span className={`relative h-5 w-9 flex-none overflow-hidden rounded-full transition-colors ${checked ? "bg-pilar-green" : "bg-neutral-300 dark:bg-neutral-600"}`}>
          <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-4" : "translate-x-0"}`} />
        </span>
        <span>{checked ? "Ativo" : "Inativo"}</span>
      </button>
    );
  }

  if (type === "INT") {
    return (
      <input
        type="number"
        className={fieldControlBaseClass}
        value={inputValue(value)}
        onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
        disabled={disabled}
      />
    );
  }

  if (type === "DECIMAL") {
    return (
      <input
        type="number"
        step="any"
        className={fieldControlBaseClass}
        value={inputValue(value)}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        disabled={disabled}
      />
    );
  }

  if (type === "JSON") {
    return <JsonEditor value={value} disabled={disabled} onChange={onChange} />;
  }

  return (
    <div className="space-y-1">
      <input
        type={secret ? "password" : "text"}
        className={fieldControlBaseClass}
        value={inputValue(value)}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        disabled={disabled}
        autoComplete={secret ? "new-password" : undefined}
        placeholder={secret ? "Valor protegido" : undefined}
      />
      {secret && (
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Valor sensivel mascarado na tela.
        </p>
      )}
    </div>
  );
}
