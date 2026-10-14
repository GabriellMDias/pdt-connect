import type { MouseEvent } from "react";
import FilterAltOutlinedIcon from "@mui/icons-material/FilterAltOutlined";

export default function TableColumnFilterButton({
  label,
  active = false,
  disabled = false,
  expanded,
  popup = "dialog",
  onClick,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  popup?: "dialog" | "listbox";
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Filtrar ${label}`}
      title={`Filtrar ${label}`}
      aria-haspopup={popup}
      aria-pressed={active}
      aria-expanded={expanded}
      disabled={disabled}
      className={`cursor-pointer rounded p-1 hover:bg-neutral-200 dark:hover:bg-neutral-700 ${active ? "text-emerald-700 dark:text-emerald-300" : "text-neutral-500"}`}
      onClick={onClick}
    >
      <FilterAltOutlinedIcon fontSize="small" />
    </button>
  );
}
