import { useState } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import DefaultSelect from "../../src/components/inputs/DefaultSelect";

function Selection() {
  const [value, setValue] = useState<string | number>("");
  const location = useLocation();
  return (
    <section>
      <DefaultSelect
        label="Loja sintética"
        aria-label="Loja sintética"
        value={value}
        onChangeValue={setValue}
        paramKey="exampleStore"
        legacyKeys={["oldStore"]}
        options={[
          { value: "", label: "Selecione" },
          { value: 1, label: "Loja exemplo 1" },
          { value: 2, label: "Loja exemplo 2" },
          { value: 3, label: "Loja indisponível", disabled: true },
        ]}
      />
      <output aria-label="Tipo e seleção">
        {typeof value}:{value}
      </output>
      <output aria-label="Consulta local">{location.search}</output>
    </section>
  );
}

export function SelectExample() {
  // O select usa hooks de Router mesmo quando syncUrl=false; o exemplo fornece o contexto real.
  return (
    <MemoryRouter initialEntries={["/?oldStore=2&preserve=yes"]}>
      <Selection />
    </MemoryRouter>
  );
}
