import { useState } from "react";
import DefaultInput from "../../src/components/inputs/DefaultInput";

export function InputExample() {
  const [value, setValue] = useState("");
  const [disabled, setDisabled] = useState(false);
  return (
    <section>
      {/* O label visual atual não associa htmlFor; o consumidor fornece o nome acessível. */}
      <DefaultInput
        label="Descrição sintética"
        aria-label="Descrição sintética"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        disabled={disabled}
      />
      <button type="button" onClick={() => setDisabled((state) => !state)}>
        Alternar campo
      </button>
      <output aria-label="Descrição recebida">
        {value || "Sem descrição"}
      </output>
    </section>
  );
}
