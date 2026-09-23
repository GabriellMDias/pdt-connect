import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Divider from "@mui/material/Divider";
import type { ReactNode } from "react";

export interface MenuAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean;
}
export default function ContextMenu({
  x,
  y,
  title,
  actions,
  onClose,
}: {
  x: number;
  y: number;
  title?: ReactNode;
  actions: MenuAction[];
  onClose: () => void;
}) {
  return (
    <Menu
      open
      anchorReference="anchorPosition"
      anchorPosition={{ left: x, top: y }}
      marginThreshold={8}
      onClose={onClose}
      slotProps={{
        paper: {
          className:
            "min-w-56 max-w-[320px] border border-neutral-200 !bg-white !text-neutral-900 dark:border-neutral-700 dark:!bg-neutral-900 dark:!text-neutral-100",
          sx: { maxHeight: "calc(100dvh - 16px)", borderRadius: 2 },
        },
        list: {
          "aria-label": typeof title === "string" ? title : "Ações do Designer",
        },
      }}
    >
      {title && (
        <div
          className="truncate border-b border-neutral-100 px-3 py-2 font-semibold dark:border-neutral-800"
          title={typeof title === "string" ? title : undefined}
        >
          {title}
        </div>
      )}
      {actions.flatMap((action, index) => [
        ...(action.separator ? [<Divider key={`separator-${index}`} />] : []),
        <MenuItem
          key={`${action.label}-${index}`}
          disabled={action.disabled}
          onClick={() => {
            if (!action.disabled) {
              action.onClick();
              onClose();
            }
          }}
          className={action.danger ? "!text-red-600" : ""}
          sx={{ fontSize: 13, minHeight: 32 }}
        >
          {action.label}
        </MenuItem>,
      ])}
    </Menu>
  );
}
