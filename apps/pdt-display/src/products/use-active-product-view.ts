import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { subscribeToActiveContent } from "../content/content-activation";
import {
  loadActiveProductSnapshot,
  markProductImageInvalid,
  type ActiveProductSnapshot,
} from "../content/product-database";
import { recordRelevantDisplayError } from "../display/display-telemetry";
import {
  clearProductPageTelemetry,
  setProductPageTelemetry,
} from "../player/player-telemetry";
import {
  buildProductPages,
  eligibleHighlightProducts,
  highlightForVisit,
  nextProductPageIndex,
  type DisplayProduct,
  type ProductPage,
} from "./product-view-domain";

const MINIMUM_PAGE_TRANSITION_SECONDS = 1;

type ProductViewState = {
  ready: boolean;
  revision: string | null;
  snapshot: ActiveProductSnapshot | null;
  pages: ProductPage[];
  currentIndex: number;
  visit: number;
};

type ProductViewOptions = {
  active?: boolean;
  onPageComplete?: () => void;
};

export function useActiveProductView(
  transitionSeconds: number,
  options: ProductViewOptions = {},
) {
  const active = options.active ?? true;
  const [state, setState] = useState<ProductViewState>({
    ready: false,
    revision: null,
    snapshot: null,
    pages: [],
    currentIndex: 0,
    visit: 0,
  });
  const [highlight, setHighlight] = useState<DisplayProduct | null>(null);
  const [rejectedVersion, setRejectedVersion] = useState(0);
  const mountedRef = useRef(true);
  const refreshVersionRef = useRef(0);
  const highlightVisitsRef = useRef(new Map<string, number>());
  const rejectedHashesRef = useRef(new Set<string>());
  const onPageCompleteRef = useRef(options.onPageComplete);
  onPageCompleteRef.current = options.onPageComplete;

  const refresh = useCallback(async () => {
    const refreshVersion = ++refreshVersionRef.current;
    const snapshot = await loadActiveProductSnapshot();
    if (!mountedRef.current || refreshVersion !== refreshVersionRef.current) {
      return;
    }
    highlightVisitsRef.current.clear();
    rejectedHashesRef.current.clear();
    setRejectedVersion((current) => current + 1);
    setHighlight(null);
    setState({
      ready: true,
      revision: snapshot?.revision ?? null,
      snapshot,
      pages: buildProductPages(snapshot?.listings ?? []),
      currentIndex: 0,
      visit: 0,
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh().catch((cause) =>
      recordRelevantDisplayError("player", cause),
    );
    const unsubscribe = subscribeToActiveContent(() => refresh());
    return () => {
      mountedRef.current = false;
      refreshVersionRef.current += 1;
      unsubscribe();
      void clearProductPageTelemetry();
    };
  }, [refresh]);

  useEffect(() => {
    if (!active || state.pages.length === 0) return;
    const seconds = Math.max(
      MINIMUM_PAGE_TRANSITION_SECONDS,
      Number.isFinite(transitionSeconds) ? transitionSeconds : 1,
    );
    const timer = setTimeout(() => {
      setState((current) => ({
        ...current,
        currentIndex: nextProductPageIndex(current.pages, current.currentIndex),
        visit: current.visit + 1,
      }));
      onPageCompleteRef.current?.();
    }, seconds * 1_000);
    return () => clearTimeout(timer);
  }, [active, state.currentIndex, state.pages, state.visit, transitionSeconds]);

  const page = state.pages[state.currentIndex] ?? null;
  const listing = useMemo(
    () => state.snapshot?.listings.find((item) => item.id === page?.listingId),
    [page?.listingId, state.snapshot],
  );

  useEffect(() => {
    if (!active || !page || !listing) {
      setHighlight(null);
      void clearProductPageTelemetry();
      return;
    }
    const eligible = eligibleHighlightProducts(
      listing,
      rejectedHashesRef.current,
    );
    const visit = highlightVisitsRef.current.get(listing.id) ?? 0;
    const selected = highlightForVisit(eligible, visit);
    highlightVisitsRef.current.set(listing.id, visit + 1);
    setHighlight(selected);
    void setProductPageTelemetry({
      listingId: listing.id,
      listingDescription: listing.description,
      page: page.pageNumber,
      totalPages: page.totalPages,
      productIds: page.products.map((product) => product.idProduto),
      highlightedProductId: selected?.idProduto ?? null,
      occurredAt: new Date().toISOString(),
    });
  }, [active, listing, page, rejectedVersion, state.revision, state.visit]);

  const rejectHighlightImage = useCallback((product: DisplayProduct) => {
    if (!product.imghash) return;
    const imghash = product.imghash.toLowerCase();
    if (rejectedHashesRef.current.has(imghash)) return;
    rejectedHashesRef.current.add(imghash);
    void markProductImageInvalid(imghash).catch(() => undefined);
    void recordRelevantDisplayError("player", {
      code: "product_image_render_failed",
      message: `A imagem local do produto ${product.idProduto} não pôde ser exibida.`,
    });
    setRejectedVersion((current) => current + 1);
  }, []);

  return {
    ready: state.ready,
    loading: !state.ready,
    hasEligibleProducts: state.pages.length > 0,
    page,
    listing,
    highlight,
    rejectHighlightImage,
  };
}
