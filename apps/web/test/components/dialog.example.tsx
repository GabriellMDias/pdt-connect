import { useState } from "react";
import WorkspaceDialog from "../../src/components/modals/WorkspaceDialog";

export function DialogExample() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nested, setNested] = useState(false);
  return (
    <section>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir área de exemplo
      </button>
      {open && (
        <WorkspaceDialog
          title="Área sintética"
          onClose={() => setOpen(false)}
          busy={busy}
          nestedDialog={nested}
        >
          <p>Fechamento depende do estado do consumidor.</p>
          <button type="button" onClick={() => setBusy((value) => !value)}>
            {busy ? "Concluir envio" : "Iniciar envio"}
          </button>
          <button type="button" onClick={() => setNested((value) => !value)}>
            {nested
              ? "Encerrar contexto aninhado"
              : "Simular contexto aninhado"}
          </button>
        </WorkspaceDialog>
      )}
    </section>
  );
}
