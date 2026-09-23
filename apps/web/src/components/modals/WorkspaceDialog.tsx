import CloseIcon from "@mui/icons-material/Close";
import Dialog from "@mui/material/Dialog";
import { useId, type ReactNode } from "react";

/** Workspace dialogs use the PDT surfaces and MUI's focus/keyboard handling. */
export default function WorkspaceDialog({
  title,
  children,
  onClose,
  busy = false,
  fullHeight = false,
  nestedDialog = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  fullHeight?: boolean;
  nestedDialog?: boolean;
}) {
  const titleId = useId();
  return (
    <Dialog
      open
      onClose={busy || nestedDialog ? undefined : onClose}
      aria-labelledby={titleId}
      disableEnforceFocus={nestedDialog}
      onKeyDown={(event) => {
        if (event.ctrlKey || event.metaKey) event.stopPropagation();
      }}
      maxWidth={false}
      sx={{ zIndex: 100 }}
      slotProps={{
        paper: {
          className:
            "!rounded-xl !bg-white !text-neutral-900 dark:!bg-neutral-900 dark:!text-neutral-100",
          sx: {
            width: fullHeight ? "calc(100vw - 32px)" : 900,
            maxWidth: "calc(100vw - 32px)",
            margin: 2,
            ...(fullHeight
              ? {
                  height: "calc(100dvh - 32px)",
                  maxHeight: "calc(100dvh - 32px)",
                }
              : {}),
          },
        },
      }}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-700">
        <h2 id={titleId} className="font-semibold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={busy || nestedDialog}
          aria-label={`Fechar ${title}`}
          className="cursor-pointer rounded p-1 hover:bg-neutral-100 disabled:opacity-50 dark:hover:bg-neutral-800"
        >
          <CloseIcon fontSize="small" />
        </button>
      </header>
      <div
        className={
          fullHeight
            ? "min-h-0 flex-1 overflow-hidden p-3"
            : "overflow-y-auto p-4"
        }
      >
        {children}
      </div>
    </Dialog>
  );
}
