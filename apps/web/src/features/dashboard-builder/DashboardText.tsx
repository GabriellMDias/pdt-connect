import { memo, type CSSProperties } from "react";
import type { Component } from "./api";
import { dashboardTextConfig, renderDashboardText } from "./text-config";

const DashboardText = memo(function DashboardText({
  component,
  parameters,
  className = "",
}: {
  component: Pick<Component, "text" | "textConfig">;
  parameters: Record<string, unknown>;
  className?: string;
}) {
  const config = dashboardTextConfig(component);
  const style: CSSProperties = {
    boxSizing: "border-box",
    width: "100%",
    height: "100%",
    overflow: "auto",
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
    fontFamily: config.fontFamily,
    fontSize: config.fontSize,
    fontWeight: config.bold ? 700 : 400,
    fontStyle: config.italic ? "italic" : "normal",
    color: config.color,
    textAlign: config.alignment,
    backgroundColor: config.background,
    borderWidth: config.borderWidth,
    borderStyle: config.borderStyle,
    borderColor: config.borderColor,
    borderRadius: config.borderRadius,
    padding: config.padding,
  };
  return (
    <div className={className} style={style}>
      {renderDashboardText(component.text, parameters)}
    </div>
  );
});

export default DashboardText;
