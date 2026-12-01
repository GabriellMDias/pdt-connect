import { createRoot } from "react-dom/client";
import { ButtonExample } from "./components/button.example";
import { InputExample } from "./components/input.example";
import { SelectExample } from "./components/select.example";
import { DialogExample } from "./components/dialog.example";
import { LoaderExample } from "./components/loader.example";
import { TableExample } from "./components/table.example";
import { GridFormExample } from "./components/grid-form.example";
import { MultiSelectExample } from "./components/multi-select.example";
import { ConfirmModalExample } from "./components/confirm-modal.example";
import { NotificationDetailsExample } from "./components/notification-details.example";

// Both test and portal hosts use explicitly imported examples.
const examples = {
  ButtonExample: ["button", ButtonExample],
  InputExample: ["input", InputExample],
  SelectExample: ["select", SelectExample],
  DialogExample: ["dialog", DialogExample],
  LoaderExample: ["loader", LoaderExample],
  TableExample: ["table", TableExample],
  GridFormExample: ["gridform", GridFormExample],
  MultiSelectExample: ["multiselect", MultiSelectExample],
  ConfirmModalExample: ["confirmmodal", ConfirmModalExample],
  NotificationDetailsExample: ["notificationdetails", NotificationDetailsExample],
} as const;
const selected = document.body.dataset.preview;
const visible = selected
  ? Object.hasOwn(examples, selected) ? [examples[selected as keyof typeof examples]] : []
  : Object.values(examples);
const root = document.getElementById("root");
if (!root) throw new Error("Missing component example fixture root");
createRoot(root).render(
  <main data-pdt-component-examples>
    {visible.map(([name, Example]) => (
      <section key={name} data-example={name} className="mb-8 space-y-3">
        {!selected && <h2>{name}</h2>}
        <Example />
      </section>
    ))}
  </main>,
);
