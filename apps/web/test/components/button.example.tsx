import { useState } from "react";
import DefaultButton from "../../src/components/inputs/DefaultButton";

export function ButtonExample() {
  const [pending, setPending] = useState(false);
  const [submissions, setSubmissions] = useState(0);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setSubmissions((count) => count + 1);
      }}
    >
      <DefaultButton type="submit" disabled={pending}>
        Salvar exemplo
      </DefaultButton>
      <DefaultButton
        type="button"
        variant="secondary"
        onClick={() => setPending((value) => !value)}
      >
        {pending ? "Liberar ação" : "Simular envio"}
      </DefaultButton>
      <output aria-label="Envios confirmados">{submissions}</output>
    </form>
  );
}
