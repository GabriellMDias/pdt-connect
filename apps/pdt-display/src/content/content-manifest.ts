export type ContentScheduleType =
  | "SPECIFIC_PERIOD"
  | "WEEKLY"
  | "WEEKLY_WITH_DATE_RANGE";

export type ContentSchedule = {
  type: ContentScheduleType;
  specificStartLocal: string | null;
  specificEndLocal: string | null;
  weekdays: number[];
  dailyStartTime: string | null;
  dailyEndTime: string | null;
  validFromLocalDate: string | null;
  validUntilLocalDate: string | null;
};

export type ContentMedia = {
  id: string;
  originalName: string;
  type: "IMAGE" | "VIDEO";
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  widthPixels: number | null;
  heightPixels: number | null;
  durationSeconds: number | null;
  downloadUrl: string;
};

export type ContentPlaylist = {
  assignmentId: string;
  playlistId: string;
  title: string;
  order: number;
  active: boolean;
  defaultDisplaySeconds: number;
  schedule: ContentSchedule;
  items: Array<{ itemId: string; order: number; media: ContentMedia }>;
};

export type ContentProduct = {
  idProduto: number;
  descricaoLojaVirtual: string | null;
  descricaoCompleta: string;
  descricao: string;
  codigoBarras: string;
  precoNormal: string | null;
  precoOferta: string | null;
  precoConnect: string | null;
  emOferta: boolean;
  destaque: boolean;
  possuiImagem: boolean;
  imghash: string | null;
  imageDownloadUrl: string | null;
  imageSizeBytes: number | null;
  imageMimeType: string | null;
};

export type ContentProductListing = {
  id: string;
  assignmentId: string;
  description: string;
  store: {
    id: number;
    description: string | null;
    storeName: string | null;
  };
  order: number;
  active: true;
  status: "ACTIVE";
  revision: string;
  generatedAt: string;
  products: ContentProduct[];
};

export type DisplayContentManifest = {
  displayId: string;
  revision: number;
  timeZone: string;
  serverTime: string;
  upToDate: false;
  productsRevision: string | null;
  productsGeneratedAt: string | null;
  productsAvailable: boolean;
  productListings: ContentProductListing[] | null;
  playlists: ContentPlaylist[];
};

export type DisplayContentManifestResponse =
  | DisplayContentManifest
  | {
      displayId: string;
      revision: number;
      timeZone: string;
      serverTime: string;
      upToDate: true;
      productsRevision: string | null;
      productsAvailable: boolean;
    };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256 = /^[a-f0-9]{64}$/i;
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;

function validLocalDate(value: string): boolean {
  if (!LOCAL_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    year >= 1 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validLocalDateTime(value: string): boolean {
  return LOCAL_DATE_TIME.test(value) && validLocalDate(value.slice(0, 10));
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function validTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function validSchedule(value: unknown): value is ContentSchedule {
  if (!object(value)) return false;
  const weekdays = value.weekdays;
  const common =
    Array.isArray(weekdays) &&
    weekdays.every((day) => Number.isInteger(day) && day >= 1 && day <= 7) &&
    new Set(weekdays).size === weekdays.length &&
    nullableString(value.specificStartLocal) &&
    nullableString(value.specificEndLocal) &&
    nullableString(value.dailyStartTime) &&
    nullableString(value.dailyEndTime) &&
    nullableString(value.validFromLocalDate) &&
    nullableString(value.validUntilLocalDate);
  if (!common) return false;

  if (value.type === "SPECIFIC_PERIOD") {
    return (
      typeof value.specificStartLocal === "string" &&
      validLocalDateTime(value.specificStartLocal) &&
      typeof value.specificEndLocal === "string" &&
      validLocalDateTime(value.specificEndLocal) &&
      value.specificEndLocal > value.specificStartLocal &&
      weekdays.length === 0 &&
      value.dailyStartTime === null &&
      value.dailyEndTime === null &&
      value.validFromLocalDate === null &&
      value.validUntilLocalDate === null
    );
  }

  const timePair =
    (value.dailyStartTime === null && value.dailyEndTime === null) ||
    (typeof value.dailyStartTime === "string" &&
      LOCAL_TIME.test(value.dailyStartTime) &&
      typeof value.dailyEndTime === "string" &&
      LOCAL_TIME.test(value.dailyEndTime) &&
      value.dailyStartTime !== value.dailyEndTime);
  if (weekdays.length === 0 || !timePair) return false;

  if (value.type === "WEEKLY") {
    return (
      value.specificStartLocal === null &&
      value.specificEndLocal === null &&
      value.validFromLocalDate === null &&
      value.validUntilLocalDate === null
    );
  }
  return (
    value.type === "WEEKLY_WITH_DATE_RANGE" &&
    value.specificStartLocal === null &&
    value.specificEndLocal === null &&
    typeof value.validFromLocalDate === "string" &&
    validLocalDate(value.validFromLocalDate) &&
    typeof value.validUntilLocalDate === "string" &&
    validLocalDate(value.validUntilLocalDate) &&
    value.validUntilLocalDate >= value.validFromLocalDate
  );
}

function validMedia(value: unknown): value is ContentMedia {
  return (
    object(value) &&
    typeof value.id === "string" &&
    UUID.test(value.id) &&
    typeof value.originalName === "string" &&
    value.originalName.length > 0 &&
    (value.type === "IMAGE" || value.type === "VIDEO") &&
    typeof value.mimeType === "string" &&
    Number.isSafeInteger(value.sizeBytes) &&
    (value.sizeBytes as number) > 0 &&
    typeof value.sha256 === "string" &&
    SHA256.test(value.sha256) &&
    typeof value.downloadUrl === "string" &&
    /^\/displays\/content\/media\/[0-9a-f-]+$/i.test(value.downloadUrl) &&
    value.downloadUrl.endsWith(`/${value.id}`) &&
    value.mimeType.startsWith(value.type === "IMAGE" ? "image/" : "video/") &&
    (value.widthPixels === null || Number.isInteger(value.widthPixels)) &&
    (value.heightPixels === null || Number.isInteger(value.heightPixels)) &&
    (value.durationSeconds === null ||
      (typeof value.durationSeconds === "number" && value.durationSeconds >= 0))
  );
}

function validPlaylist(value: unknown): value is ContentPlaylist {
  return (
    object(value) &&
    typeof value.assignmentId === "string" &&
    UUID.test(value.assignmentId) &&
    typeof value.playlistId === "string" &&
    UUID.test(value.playlistId) &&
    typeof value.title === "string" &&
    Number.isInteger(value.order) &&
    (value.order as number) >= 0 &&
    typeof value.active === "boolean" &&
    Number.isInteger(value.defaultDisplaySeconds) &&
    (value.defaultDisplaySeconds as number) > 0 &&
    validSchedule(value.schedule) &&
    Array.isArray(value.items) &&
    value.items.every(
      (item) =>
        object(item) &&
        typeof item.itemId === "string" &&
        UUID.test(item.itemId) &&
        Number.isInteger(item.order) &&
        (item.order as number) >= 0 &&
        validMedia(item.media),
    )
  );
}

const SNAPSHOT_HASH = /^[a-f0-9]{64}$/i;
const IMAGE_HASH = /^[a-f0-9]{32,128}$/i;
const MONEY = /^\d+(?:\.\d+)?$/;

function nullableMoney(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && MONEY.test(value));
}

function validProduct(value: unknown): value is ContentProduct {
  if (!object(value)) return false;
  const validImage = value.possuiImagem
    ? typeof value.imghash === "string" &&
      IMAGE_HASH.test(value.imghash) &&
      typeof value.imageDownloadUrl === "string" &&
      value.imageDownloadUrl.endsWith(`/${value.imghash}`) &&
      Number.isSafeInteger(value.imageSizeBytes) &&
      (value.imageSizeBytes as number) > 0 &&
      typeof value.imageMimeType === "string" &&
      value.imageMimeType.startsWith("image/")
    : value.imghash === null &&
      value.imageDownloadUrl === null &&
      value.imageSizeBytes === null &&
      value.imageMimeType === null;
  return (
    Number.isSafeInteger(value.idProduto) &&
    (value.idProduto as number) > 0 &&
    nullableString(value.descricaoLojaVirtual) &&
    typeof value.descricaoCompleta === "string" &&
    typeof value.descricao === "string" &&
    value.descricao.length > 0 &&
    typeof value.codigoBarras === "string" &&
    nullableMoney(value.precoNormal) &&
    nullableMoney(value.precoOferta) &&
    nullableMoney(value.precoConnect) &&
    typeof value.emOferta === "boolean" &&
    typeof value.destaque === "boolean" &&
    typeof value.possuiImagem === "boolean" &&
    (!value.destaque || value.possuiImagem) &&
    validImage
  );
}

function validProductListing(value: unknown): value is ContentProductListing {
  return (
    object(value) &&
    typeof value.id === "string" &&
    UUID.test(value.id) &&
    typeof value.assignmentId === "string" &&
    UUID.test(value.assignmentId) &&
    typeof value.description === "string" &&
    object(value.store) &&
    Number.isSafeInteger(value.store.id) &&
    nullableString(value.store.description) &&
    nullableString(value.store.storeName) &&
    Number.isSafeInteger(value.order) &&
    (value.order as number) >= 0 &&
    value.active === true &&
    value.status === "ACTIVE" &&
    typeof value.revision === "string" &&
    SNAPSHOT_HASH.test(value.revision) &&
    typeof value.generatedAt === "string" &&
    Number.isFinite(Date.parse(value.generatedAt)) &&
    Array.isArray(value.products) &&
    value.products.every(validProduct) &&
    new Set(value.products.map((product) => product.idProduto)).size ===
      value.products.length
  );
}

export function parseContentManifestResponse(
  value: unknown,
  expectedDisplayId: string,
): DisplayContentManifestResponse | null {
  if (
    !object(value) ||
    value.displayId !== expectedDisplayId ||
    typeof value.displayId !== "string" ||
    !UUID.test(value.displayId) ||
    !Number.isSafeInteger(value.revision) ||
    (value.revision as number) < 1 ||
    !validTimeZone(value.timeZone) ||
    typeof value.serverTime !== "string" ||
    !Number.isFinite(Date.parse(value.serverTime)) ||
    typeof value.upToDate !== "boolean"
  ) {
    return null;
  }
  if (value.upToDate) {
    if (
      typeof value.productsAvailable !== "boolean" ||
      !(
        value.productsRevision === null ||
        (typeof value.productsRevision === "string" &&
          SNAPSHOT_HASH.test(value.productsRevision))
      )
    ) {
      return null;
    }
    return value as DisplayContentManifestResponse;
  }
  if (
    !Array.isArray(value.playlists) ||
    !value.playlists.every(validPlaylist) ||
    typeof value.productsAvailable !== "boolean" ||
    !(
      value.productsRevision === null ||
      (typeof value.productsRevision === "string" &&
        SNAPSHOT_HASH.test(value.productsRevision))
    ) ||
    !(
      value.productsGeneratedAt === null ||
      (typeof value.productsGeneratedAt === "string" &&
        Number.isFinite(Date.parse(value.productsGeneratedAt)))
    ) ||
    !(
      value.productListings === null ||
      (Array.isArray(value.productListings) &&
        value.productListings.every(validProductListing))
    ) ||
    (value.productsAvailable &&
      (value.productsRevision === null || value.productListings === null)) ||
    (!value.productsAvailable && value.productListings !== null)
  ) {
    return null;
  }
  if (value.productListings) {
    const listingIds = value.productListings.map((listing) => listing.id);
    const assignmentIds = value.productListings.map(
      (listing) => listing.assignmentId,
    );
    const orders = value.productListings.map((listing) => listing.order);
    if (
      new Set(listingIds).size !== listingIds.length ||
      new Set(assignmentIds).size !== assignmentIds.length ||
      new Set(orders).size !== orders.length
    ) {
      return null;
    }
  }
  const positions = value.playlists.map((playlist) => playlist.order);
  const assignments = value.playlists.map((playlist) => playlist.assignmentId);
  const playlists = value.playlists.map((playlist) => playlist.playlistId);
  if (
    new Set(positions).size !== positions.length ||
    new Set(assignments).size !== assignments.length ||
    new Set(playlists).size !== playlists.length
  ) {
    return null;
  }
  const mediaById = new Map<string, ContentMedia>();
  for (const playlist of value.playlists) {
    const itemPositions = playlist.items.map((item) => item.order);
    const itemIds = playlist.items.map((item) => item.itemId);
    if (
      new Set(itemPositions).size !== itemPositions.length ||
      new Set(itemIds).size !== itemIds.length
    ) {
      return null;
    }
    for (const item of playlist.items) {
      const existing = mediaById.get(item.media.id);
      if (
        existing &&
        (existing.sha256.toLowerCase() !== item.media.sha256.toLowerCase() ||
          existing.sizeBytes !== item.media.sizeBytes ||
          existing.type !== item.media.type)
      ) {
        return null;
      }
      mediaById.set(item.media.id, item.media);
    }
  }
  return value as DisplayContentManifest;
}

export function uniqueManifestMedia(
  manifest: DisplayContentManifest,
): ContentMedia[] {
  const media = new Map<string, ContentMedia>();
  for (const playlist of manifest.playlists) {
    for (const item of playlist.items) media.set(item.media.id, item.media);
  }
  return [...media.values()];
}
