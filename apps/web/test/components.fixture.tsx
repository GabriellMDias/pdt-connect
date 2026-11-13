import { createRoot } from "react-dom/client";
import { ButtonExample } from "./components/button.example";
import { InputExample } from "./components/input.example";
import { SelectExample } from "./components/select.example";
import { DialogExample } from "./components/dialog.example";
import { LoaderExample } from "./components/loader.example";
import { TableExample } from "./components/table.example";

// Explicit test-only registration: documentation metadata never executes components.
const examples = [
  ["button", <ButtonExample />],
  ["input", <InputExample />],
  ["select", <SelectExample />],
  ["dialog", <DialogExample />],
  ["loader", <LoaderExample />],
  ["table", <TableExample />],
] as const;
const root = document.getElementById("root");
if (!root) throw new Error("Missing component example fixture root");
createRoot(root).render(
  <main data-pdt-component-examples>
    {examples.map(([name, example]) => (
      <section key={name} data-example={name} className="mb-8 space-y-3">
        <h2>{name}</h2>
        {example}
      </section>
    ))}
  </main>,
);
