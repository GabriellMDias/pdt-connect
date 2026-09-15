import type { CSSProperties } from "react";

import type { DisplayTheme } from "./types";
import {
  DISPLAY_PRODUCT_PREVIEW_PRODUCTS,
  buildDisplayThemePreviewPresentation,
} from "./display-theme-preview";
import DisplayFooterMarquee from "./DisplayFooterMarquee";

type Props = {
  theme: DisplayTheme;
  showLogo: boolean;
  footerText: string;
  verticalLayout: boolean;
  promotionalOnly: boolean;
  locationCityName?: string | null;
  weatherAvailable?: boolean;
};

export default function DisplayThemePreview({
  theme,
  showLogo,
  footerText,
  verticalLayout,
  promotionalOnly,
  locationCityName,
  weatherAvailable = false,
}: Props) {
  const presentation = buildDisplayThemePreviewPresentation({
    theme,
    showLogo,
    footerText,
    verticalLayout,
    promotionalOnly,
  });
  const { tokens, mode } = presentation;
  const frameStyle = {
    "--preview-background": tokens.background,
    "--preview-surface": tokens.surface,
    "--preview-surface-alternate": tokens.surfaceAlternate,
    "--preview-header": tokens.header,
    "--preview-header-accent": tokens.headerAccent,
    "--preview-accent": tokens.accent,
    "--preview-accent-soft": tokens.accentSoft,
    "--preview-border": tokens.border,
    "--preview-primary-text": tokens.primaryText,
    "--preview-secondary-text": tokens.secondaryText,
    "--preview-header-text": tokens.headerText,
    "--preview-footer": tokens.footer,
    "--preview-footer-text": tokens.footerText,
  } as CSSProperties;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
        <span>
          Visualização aproximada • dados de produtos são demonstrativos
        </span>
        <span className="rounded-full border border-neutral-200 px-2.5 py-1 font-semibold dark:border-neutral-700">
          {verticalLayout ? "9:16 vertical" : "16:9 horizontal"}
        </span>
      </div>

      <div
        aria-label={`Pré-visualização do tema ${tokens.title}`}
        className={[
          "relative flex w-full flex-col overflow-hidden rounded-xl border border-neutral-300 shadow-inner dark:border-neutral-600",
          verticalLayout
            ? "mx-auto aspect-[9/16] max-h-[720px] max-w-[405px]"
            : "aspect-video",
        ].join(" ")}
        style={frameStyle}
      >
        {mode === "MEDIA_ONLY" ? (
          <MediaOnlyPreview />
        ) : (
          <>
            <header className="relative flex min-h-[13.6%] items-center justify-start gap-[clamp(0.25rem,0.8vw,0.75rem)] overflow-hidden bg-[var(--preview-header)] px-[3.2%] py-[1%] text-[var(--preview-header-text)]">
              <img
                src={tokens.headerImageUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
              <span className="absolute inset-0 bg-[var(--preview-header)] opacity-[0.14]" />
              <span className="absolute inset-0 bg-[linear-gradient(to_right,var(--preview-header)_0%,var(--preview-header)_38%,transparent_72%)]" />
              <span className="absolute inset-y-0 left-0 w-1.5 bg-[var(--preview-header-accent)]" />

              <div className="relative min-w-0 shrink overflow-hidden">
                <p
                  className={[
                    "whitespace-nowrap font-black tracking-wide",
                    verticalLayout
                      ? "text-[clamp(0.58rem,1.5vw,1.2rem)]"
                      : "text-[clamp(0.72rem,2.7vw,2.3rem)]",
                  ].join(" ")}
                >
                  {tokens.title}
                </p>
              </div>

              {weatherAvailable && (
                <div
                  className={[
                    "relative flex shrink-0 items-center gap-[clamp(0.2rem,0.6vw,0.55rem)] rounded-xl border border-white/20 bg-neutral-950/60 px-[clamp(0.28rem,0.75vw,0.65rem)] py-[clamp(0.2rem,0.5vw,0.42rem)] shadow-lg shadow-black/20 backdrop-blur-sm",
                    verticalLayout
                      ? "max-w-[42%] gap-1 px-1.5 py-1"
                      : "",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "flex aspect-square items-center justify-center rounded-full bg-white/10",
                      verticalLayout
                        ? "h-5 text-xs"
                        : "h-[clamp(1.1rem,2.7vw,2rem)] text-[clamp(0.65rem,1.8vw,1.3rem)]",
                    ].join(" ")}
                  >
                    ☁
                  </span>
                  <strong
                    className={[
                      "leading-none",
                      verticalLayout
                        ? "text-lg"
                        : "text-[clamp(0.9rem,3vw,2.3rem)]",
                    ].join(" ")}
                  >
                    --°
                  </strong>
                  <div className="min-w-0 text-left">
                    <p
                      className={[
                        "truncate font-bold",
                        verticalLayout
                          ? "max-w-16 text-[0.5rem]"
                          : "max-w-24 text-[clamp(0.42rem,1vw,0.72rem)]",
                      ].join(" ")}
                    >
                      {locationCityName || "Sua cidade"}
                    </p>
                    <p
                      className={[
                        "font-bold tracking-wider opacity-75",
                        verticalLayout
                          ? "text-[0.36rem]"
                          : "text-[clamp(0.32rem,0.72vw,0.52rem)]",
                      ].join(" ")}
                    >
                      CLIMA NO DISPLAY
                    </p>
                  </div>
                </div>
              )}
              {presentation.showLogo && (
                <span
                  className={[
                    "relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-neutral-950/60 shadow-lg shadow-black/20 backdrop-blur-sm",
                    verticalLayout
                      ? "h-8 w-8 p-0.5"
                      : "h-[clamp(1.8rem,4.8vw,3.75rem)] w-[clamp(1.8rem,4.8vw,3.75rem)] p-[clamp(0.15rem,0.38vw,0.34rem)]",
                  ].join(" ")}
                >
                  <img
                    src="/logo.png"
                    alt="Pilar da Terra"
                    className="h-full w-full rounded-lg object-contain"
                  />
                </span>
              )}
              <span
                aria-hidden="true"
                className="relative min-w-[8%] flex-1 self-stretch"
              />
            </header>

            <main
              className={[
                "flex min-h-0 flex-1 gap-[2.2%] bg-[var(--preview-background)] p-[2.6%]",
                verticalLayout ? "flex-col" : "flex-row",
              ].join(" ")}
            >
              <div className="min-h-0 flex-[2.1] overflow-hidden rounded-lg border border-[var(--preview-border)] bg-[var(--preview-surface)]">
                <div className="flex h-[19%] min-h-7 items-center justify-between border-b border-[var(--preview-border)] px-[3%]">
                  <div>
                    <p className="text-[clamp(0.32rem,0.72vw,0.58rem)] font-black tracking-widest text-[var(--preview-accent)]">
                      LISTA DE PRODUTOS
                    </p>
                    <p className="text-[clamp(0.5rem,1.5vw,1.12rem)] font-extrabold text-[var(--preview-primary-text)]">
                      Produtos em destaque
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--preview-accent-soft)] px-2 py-1 text-[clamp(0.27rem,0.6vw,0.48rem)] font-black tracking-wider text-[var(--preview-accent)]">
                    7 DESTAQUES
                  </span>
                </div>
                <div className="grid h-[12%] min-h-5 grid-cols-[1fr_auto_auto] items-center gap-[4%] border-b border-[var(--preview-border)] px-[3%] text-[clamp(0.3rem,0.72vw,0.56rem)] font-black text-[var(--preview-secondary-text)]">
                  <span>PRODUTO</span>
                  <span>PREÇO</span>
                  <span>CONNECT</span>
                </div>
                {DISPLAY_PRODUCT_PREVIEW_PRODUCTS.map(
                  ([name, price, connect], index) => (
                    <div
                      key={name}
                      className="grid h-[9.85%] min-h-0 grid-cols-[1fr_auto_auto] items-center gap-[4%] border-b border-[var(--preview-border)] px-[3%] text-[clamp(0.34rem,1vw,0.8rem)]"
                      style={{
                        background:
                          index % 2 === 0
                            ? tokens.surfaceAlternate
                            : tokens.surface,
                      }}
                    >
                      <span className="truncate font-bold text-[var(--preview-primary-text)]">
                        {name}
                      </span>
                      <span className="font-bold tabular-nums text-[var(--preview-primary-text)]">
                        {price}
                      </span>
                      <span className="font-black tabular-nums text-[var(--preview-accent)]">
                        {connect}
                      </span>
                    </div>
                  ),
                )}
              </div>

              <aside className="flex min-h-0 flex-[0.9] flex-col items-center overflow-hidden rounded-lg border-2 border-[var(--preview-accent)] bg-[var(--preview-surface)] p-[2%]">
                <div className="-mx-[8%] -mt-[8%] mb-[5%] w-[116%] bg-[var(--preview-accent)] px-2 py-[3%] text-center text-[clamp(0.38rem,1vw,0.76rem)] font-black tracking-wide text-white">
                  DESTAQUE DO DIA
                </div>
                <strong className="text-center text-[clamp(0.5rem,1.55vw,1.2rem)] text-[var(--preview-primary-text)]">
                  Produto em evidência
                </strong>
                <div className="my-[5%] flex min-h-0 w-[76%] flex-1 flex-col items-center justify-center rounded-lg bg-[var(--preview-accent-soft)]">
                  <span className="text-[clamp(1.2rem,5vw,4rem)]">
                    {tokens.decorativeSymbol}
                  </span>
                  <span className="text-[clamp(0.25rem,0.58vw,0.45rem)] font-black tracking-wider text-[var(--preview-secondary-text)]">
                    IMAGEM DO PRODUTO
                  </span>
                </div>
                <span className="rounded-full bg-[var(--preview-accent)] px-[8%] py-[2.5%] text-[clamp(0.65rem,2.3vw,1.8rem)] font-black text-white">
                  <small className="mr-1 text-[0.55em]">R$</small>19,90
                </span>
              </aside>
            </main>

            <footer className="flex min-h-[5.4%] items-center gap-2 bg-[var(--preview-footer)] px-[3%] text-[var(--preview-footer-text)]">
              <span className="h-[55%] w-1 rounded-full bg-[var(--preview-header-accent)]" />
              <DisplayFooterMarquee text={presentation.footerText} />
            </footer>
          </>
        )}
      </div>
    </div>
  );
}

function MediaOnlyPreview() {
  return (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,85,59,0.36),transparent_62%)]" />
      <div className="relative max-w-[72%] rounded-lg border border-white/15 bg-white/5 px-[7%] py-[5%] text-center backdrop-blur-sm">
        <p className="text-[clamp(0.7rem,2.3vw,1.8rem)] font-black">
          MÍDIA FULLSCREEN
        </p>
        <p className="mt-2 text-[clamp(0.4rem,1vw,0.72rem)] text-white/65">
          Apenas uso promocional está ativo. Cabeçalho, visão de produtos e
          rodapé permanecem ocultos.
        </p>
      </div>
    </div>
  );
}
