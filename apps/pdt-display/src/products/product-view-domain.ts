import type { ActiveProductSnapshot } from "../content/product-database.ts";

export const PRODUCT_PAGE_SIZE = 7;

export type DisplayProduct =
  ActiveProductSnapshot["listings"][number]["products"][number];
export type DisplayProductListing = ActiveProductSnapshot["listings"][number];

export type ProductPage = {
  key: string;
  listingId: string;
  listingDescription: string;
  listingOrder: number;
  pageNumber: number;
  totalPages: number;
  products: DisplayProduct[];
  showConnectColumn: boolean;
};

export type HighlightPresentation = {
  callout: "CONNECT" | "OFFER" | "HIGHLIGHT";
  lines: string[];
  price: string | null;
};

export type TablePricePresentation = {
  normal: string | null;
  offer: string | null;
  strikeNormal: boolean;
};

export function buildProductPages(
  listings: DisplayProductListing[],
  pageSize = PRODUCT_PAGE_SIZE,
): ProductPage[] {
  if (!Number.isSafeInteger(pageSize) || pageSize <= 0) return [];
  return [...listings]
    .filter((listing) => listing.active && listing.status === "ACTIVE")
    .sort(
      (left, right) =>
        left.order - right.order || left.id.localeCompare(right.id),
    )
    .flatMap((listing) => {
      const totalPages = Math.ceil(listing.products.length / pageSize);
      return Array.from({ length: totalPages }, (_, pageIndex) => {
        const products = listing.products.slice(
          pageIndex * pageSize,
          (pageIndex + 1) * pageSize,
        );
        return {
          key: `${listing.id}:${pageIndex + 1}`,
          listingId: listing.id,
          listingDescription: listing.description,
          listingOrder: listing.order,
          pageNumber: pageIndex + 1,
          totalPages,
          products,
          showConnectColumn: products.some(
            (product) => product.precoConnect !== null,
          ),
        };
      });
    });
}

export function nextProductPageIndex(
  pages: ProductPage[],
  currentIndex: number,
): number {
  if (pages.length === 0) return 0;
  if (!Number.isSafeInteger(currentIndex) || currentIndex < 0) return 0;
  return (currentIndex + 1) % pages.length;
}

export function productName(product: DisplayProduct): string {
  return (
    product.descricaoLojaVirtual?.trim() ||
    product.descricaoCompleta.trim() ||
    product.descricao.trim()
  );
}

export function eligibleHighlightProducts(
  listing: DisplayProductListing | undefined,
  rejectedImageHashes: ReadonlySet<string> = new Set(),
): DisplayProduct[] {
  if (!listing) return [];
  return listing.products.filter(
    (product) =>
      product.possuiImagem &&
      product.imghash !== null &&
      product.localImagePath !== null &&
      !rejectedImageHashes.has(product.imghash.toLowerCase()) &&
      (product.precoConnect !== null ||
        product.precoOferta !== null ||
        product.destaque),
  );
}

export function highlightForVisit(
  products: DisplayProduct[],
  visitIndex: number,
): DisplayProduct | null {
  if (products.length === 0) return null;
  const normalized =
    Number.isSafeInteger(visitIndex) && visitIndex >= 0 ? visitIndex : 0;
  return products[normalized % products.length];
}

export function highlightPresentation(
  product: DisplayProduct,
): HighlightPresentation {
  if (product.precoConnect !== null) {
    return {
      callout: "CONNECT",
      lines: ["BAIXE O APP", "ATIVE E PAGUE"],
      price: product.precoConnect,
    };
  }
  if (product.precoOferta !== null) {
    return {
      callout: "OFFER",
      lines: ["OFERTA DO DIA"],
      price: product.precoOferta,
    };
  }
  return {
    callout: "HIGHLIGHT",
    lines: ["DESTAQUE"],
    price: product.precoNormal,
  };
}

export function tablePricePresentation(
  product: DisplayProduct,
): TablePricePresentation {
  return {
    normal: product.precoNormal,
    offer: product.precoOferta,
    strikeNormal: product.precoOferta !== null,
  };
}

export function formatBrazilianPrice(value: string | null): string {
  if (value === null || !/^\d+(?:\.\d+)?$/.test(value)) return "-";
  const [integerPart, decimalPart = ""] = value.split(".");
  const integer = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = `${decimalPart}00`.slice(0, 2);
  return `${integer},${cents}`;
}
