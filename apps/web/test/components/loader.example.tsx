import { useState } from "react";
import ContentLoader from "../../src/components/loading/ContentLoader";

export function LoaderExample() {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <button type="button" onClick={() => setOpen((value) => !value)}>
        {open ? "Concluir carga" : "Iniciar carga"}
      </button>
      <div className="relative h-32" aria-label="Área de conteúdo sintético">
        <p>O estado da operação pertence ao consumidor.</p>
        <ContentLoader open={open} label="Consultando exemplo..." />
      </div>
    </section>
  );
}
