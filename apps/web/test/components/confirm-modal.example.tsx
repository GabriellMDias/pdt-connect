import { useState } from "react";
import ConfirmModal from "../../src/components/modals/ConfirmModal";

export function ConfirmModalExample() {
  const [mode, setMode] = useState<"primary" | "danger" | null>(null);
  const [pending, setPending] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [effects, setEffects] = useState(0);
  const [cancellations, setCancellations] = useState(0);
  const [error, setError] = useState("");

  function open(tone: "primary" | "danger") {
    setError("");
    setMode(tone);
  }
  function finish(succeeded: boolean) {
    setPending(false);
    if (succeeded) {
      setEffects((value) => value + 1);
      setMode(null);
    } else {
      setError("Falha sintética; confirme novamente para tentar outra vez.");
    }
  }

  return (
    <section>
      <p>A resposta é controlada pelos botões sintéticos, sem API.</p>
      <button type="button" onClick={() => open("primary")}>
        Abrir confirmação padrão
      </button>
      <button type="button" onClick={() => open("danger")}>
        Abrir exclusão sintética
      </button>
      <output aria-label="Tentativas de confirmação">{attempts}</output>
      <output aria-label="Efeitos confirmados">{effects}</output>
      <output aria-label="Cancelamentos de confirmação">{cancellations}</output>
      <output aria-label="Resposta de confirmação">{error || "Sem falha"}</output>
      {pending && (
        <div className="fixed bottom-4 right-4 z-[80] space-x-2 bg-white p-3 text-black"
          role="group" aria-label="Resposta sintética da confirmação">
          <button type="button" onClick={() => finish(true)}>
            Concluir confirmação sintética
          </button>
          <button type="button" onClick={() => finish(false)}>
            Falhar confirmação sintética
          </button>
        </div>
      )}
      <ConfirmModal
        open={mode !== null}
        title="Confirmar ação sintética"
        message={"Texto <strong>literal</strong>.\nSegunda linha da confirmação."}
        confirmTone={mode ?? "primary"}
        confirmLabel={mode === "danger" ? pending ? "Excluindo..." : "Excluir" : undefined}
        loading={pending}
        onCancel={() => {
          setCancellations((value) => value + 1);
          setMode(null);
        }}
        onConfirm={() => {
          setAttempts((value) => value + 1);
          setError("");
          setPending(true);
        }}
      />
    </section>
  );
}
