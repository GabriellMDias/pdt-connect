import DefaultCheckbox from "../../components/inputs/DefaultCheckbox";
import DefaultInput from "../../components/inputs/DefaultInput";
import DefaultSelect from "../../components/inputs/DefaultSelect";
import type { Component, DashboardTextConfig } from "./api";
import {
  DASHBOARD_TEXT_ALIGNMENTS,
  DASHBOARD_TEXT_BORDER_STYLES,
  DASHBOARD_TEXT_FONTS,
  dashboardTextConfig,
} from "./text-config";

export default function TextProperties({
  component,
  onChange,
}: {
  component: Component;
  onChange: (patch: Partial<Component>) => void;
}) {
  const config = dashboardTextConfig(component);
  const update = (patch: Partial<DashboardTextConfig>) =>
    onChange({ textConfig: { ...config, ...patch } });
  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1 block">Conteúdo</span>
        <textarea
          className="min-h-32 w-full rounded-md border border-neutral-300 bg-transparent p-2 dark:border-neutral-700"
          maxLength={20000}
          value={component.text}
          onChange={(event) => onChange({ text: event.target.value })}
        />
        <span className="mt-1 block text-xs text-neutral-500">
          Insira Parameters com $P&#123;nome&#125;. HTML e JavaScript são
          exibidos como texto.
        </span>
      </label>
      <DefaultSelect
        label="Fonte"
        value={config.fontFamily}
        options={DASHBOARD_TEXT_FONTS.map((value) => ({ value, label: value }))}
        syncUrl={false}
        onChangeValue={(value) =>
          update({ fontFamily: value as DashboardTextConfig["fontFamily"] })
        }
      />
      <div className="grid grid-cols-2 gap-2">
        <DefaultInput
          label="Tamanho (px)"
          type="number"
          min={8}
          max={96}
          value={config.fontSize}
          onChange={(event) => update({ fontSize: Number(event.target.value) })}
        />
        <DefaultSelect
          label="Alinhamento"
          value={config.alignment}
          options={DASHBOARD_TEXT_ALIGNMENTS.map((value) => ({
            value,
            label:
              value === "left"
                ? "Esquerda"
                : value === "center"
                  ? "Centro"
                  : value === "right"
                    ? "Direita"
                    : "Justificado",
          }))}
          syncUrl={false}
          onChangeValue={(value) =>
            update({ alignment: value as DashboardTextConfig["alignment"] })
          }
        />
      </div>
      <div className="flex flex-wrap gap-4">
        <DefaultCheckbox
          label="Negrito"
          checked={config.bold}
          onChange={(event) => update({ bold: event.target.checked })}
        />
        <DefaultCheckbox
          label="Itálico"
          checked={config.italic}
          onChange={(event) => update({ italic: event.target.checked })}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <DefaultInput
          label="Cor"
          type="color"
          value={config.color}
          onChange={(event) => update({ color: event.target.value })}
          className="h-10 p-1"
        />
        <DefaultInput
          label="Background"
          type="color"
          disabled={config.background === "transparent"}
          value={
            config.background === "transparent" ? "#ffffff" : config.background
          }
          onChange={(event) => update({ background: event.target.value })}
          className="h-10 p-1"
        />
      </div>
      <DefaultCheckbox
        label="Background transparente"
        checked={config.background === "transparent"}
        onChange={(event) =>
          update({
            background: event.target.checked ? "transparent" : "#ffffff",
          })
        }
      />
      <div className="grid grid-cols-2 gap-2">
        <DefaultInput
          label="Padding (px)"
          type="number"
          min={0}
          max={64}
          value={config.padding}
          onChange={(event) => update({ padding: Number(event.target.value) })}
        />
        <DefaultInput
          label="Borda (px)"
          type="number"
          min={0}
          max={8}
          value={config.borderWidth}
          onChange={(event) =>
            update({ borderWidth: Number(event.target.value) })
          }
        />
        <DefaultSelect
          label="Estilo da borda"
          value={config.borderStyle}
          options={DASHBOARD_TEXT_BORDER_STYLES.map((value) => ({
            value,
            label:
              value === "solid"
                ? "Sólida"
                : value === "dashed"
                  ? "Tracejada"
                  : value === "dotted"
                    ? "Pontilhada"
                    : "Dupla",
          }))}
          syncUrl={false}
          onChangeValue={(value) =>
            update({
              borderStyle: value as DashboardTextConfig["borderStyle"],
            })
          }
        />
        <DefaultInput
          label="Cor da borda"
          type="color"
          value={config.borderColor}
          onChange={(event) => update({ borderColor: event.target.value })}
          className="h-10 p-1"
        />
        <DefaultInput
          label="Raio (px)"
          type="number"
          min={0}
          max={64}
          value={config.borderRadius}
          onChange={(event) =>
            update({ borderRadius: Number(event.target.value) })
          }
        />
      </div>
    </div>
  );
}
