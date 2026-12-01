import { getSchemaPath, type OpenAPIObject } from "@nestjs/swagger";
import {
  DisplayMediaType,
  DisplayPlayerState,
  DisplayScreenOrientation,
  DisplayUpdaterState,
  DisplayWeatherState,
} from "@prisma/client";
import {
  DisplayConfigurationEntity,
  DisplayConfigurationStoreEntity,
} from "./display-configuration.entity";

type Components = NonNullable<OpenAPIObject["components"]>;
type Schema = NonNullable<Components["schemas"]>[string];
type InlineSchema = Exclude<Schema, { $ref: string }>;

function object(properties: Record<string, Schema>): InlineSchema {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

function enumeration(values: string[]): InlineSchema {
  return { type: "string", enum: values };
}

const text = { type: "string" };
const nullableText = { ...text, nullable: true };
const uuid = { ...text, format: "uuid" };
const nullableUuid = { ...uuid, nullable: true };
const date = { ...text, format: "date-time" };
const nullableDate = { ...date, nullable: true };
const integer = { type: "integer" };
const nullableInteger = { ...integer, nullable: true };
const bool = { type: "boolean" };
const nullableBytes = {
  ...nullableText,
  pattern: "^-?[0-9]+$",
  description: "Quantidade em bytes como string decimal para preservar a precisão.",
};
const nullablePercentage = { type: "number", nullable: true, minimum: 0, maximum: 100 };
const storageHealth = enumeration(["HEALTHY", "ATTENTION", "CRITICAL", "UNKNOWN"]);
const contentStatuses = ["SYNCHRONIZED", "PENDING"];

const diagnosticErrorFields = { code: text, message: text, occurredAt: date };
const nullableError = { ...object(diagnosticErrorFields), nullable: true };

const summaryFields = {
  connectionStatus: enumeration(["ONLINE", "OFFLINE", "NOT_LINKED"]),
  online: bool,
  appVersion: nullableText,
  appBuild: nullableText,
  storageFreePercentage: nullablePercentage,
  storageHealth,
  telemetryReceivedAt: nullableDate,
  lastHeartbeatAt: nullableDate,
};

const mediaFields = {
  playlistId: uuid,
  playlistTitle: text,
  mediaId: uuid,
  mediaName: text,
  mediaType: enumeration(Object.values(DisplayMediaType)),
};

const displayFields = {
  id: uuid,
  name: text,
  status: enumeration(["LINKED", "UNLINKED"]),
  createdAt: date,
  linkedAt: nullableDate,
  lastSeenAt: nullableDate,
  store: {
    oneOf: [
      { $ref: getSchemaPath(DisplayConfigurationStoreEntity) },
      { type: "object", nullable: true, enum: [null] },
    ],
  },
  device: {
    ...object({
      id: uuid,
      identifier: uuid,
      identifierMasked: text,
      credentialVersion: integer,
      linkedAt: nullableDate,
      lastSeenAt: nullableDate,
    }),
    nullable: true,
  },
};

export const displayAdminListItemSchema = object({ ...displayFields, diagnostics: object(summaryFields) });

export const displayAdminListSchema: InlineSchema = {
  type: "array",
  items: displayAdminListItemSchema,
};

export const displayAdminPairingLookupSchema = object({
  deviceId: uuid,
  deviceIdentifier: uuid,
  deviceIdentifierMasked: text,
  status: enumeration(["PENDING"]),
  createdAt: date,
  expiresAt: date,
});

const removedCount = { ...integer, minimum: 0 };
export const displayAdminDeletionSchema = object({
  id: uuid,
  name: text,
  deleted: { ...bool, enum: [true] },
  removed: object({
    removedDevices: removedCount,
    playlistAssignments: removedCount,
    productListingAssignments: removedCount,
  }),
});

export const displayAdminDetailSchema = object({
  ...displayFields,
  updatedAt: date,
  credentialVersion: nullableInteger,
  configurationRevision: integer,
  contentRevision: integer,
  configuration: { $ref: getSchemaPath(DisplayConfigurationEntity) },
  diagnostics: object({
    ...summaryFields,
    device: object({ manufacturer: nullableText, model: nullableText, androidVersion: nullableText }),
    application: object({
      version: nullableText,
      build: nullableText,
      updater: object({
        updateAvailable: bool,
        availableVersion: nullableText,
        availableBuild: nullableInteger,
        state: enumeration(Object.values(DisplayUpdaterState)),
        lastError: nullableText,
      }),
    }),
    storage: object({
      totalBytes: nullableBytes,
      availableBytes: nullableBytes,
      usedBytes: nullableBytes,
      appBytes: nullableBytes,
      imagesBytes: nullableBytes,
      videosBytes: nullableBytes,
      temporaryBytes: nullableBytes,
      freePercentage: nullablePercentage,
      usedPercentage: nullablePercentage,
      health: storageHealth,
    }),
    memory: object({
      totalBytes: nullableBytes,
      availableBytes: nullableBytes,
      lowMemory: { ...bool, nullable: true },
    }),
    screen: object({
      widthPixels: nullableInteger,
      heightPixels: nullableInteger,
      resolution: nullableText,
      orientation: enumeration(Object.values(DisplayScreenOrientation)),
    }),
    synchronization: object({
      lastHeartbeatAt: nullableDate,
      lastConfigurationSyncAt: nullableDate,
      telemetryReceivedAt: nullableDate,
    }),
    content: object({
      configuredRevision: integer,
      reportedConfiguredRevision: nullableInteger,
      activeRevision: nullableInteger,
      status: enumeration(contentStatuses),
      associatedPlaylistCount: nullableInteger,
      localPlaylistCount: nullableInteger,
      activePlaylistIds: { type: "array", items: uuid },
      nextScheduleChangeAt: nullableDate,
      lastSuccessfulSyncAt: nullableDate,
    }),
    products: object({
      configuredRevision: nullableText,
      activeRevision: nullableText,
      status: enumeration([...contentStatuses, "ERROR"]),
      storedListingCount: nullableInteger,
      productCount: nullableInteger,
      imageCount: nullableInteger,
      imageBytes: nullableBytes,
      pendingImageDownloads: nullableInteger,
      pendingImageBytes: nullableBytes,
      lastSuccessfulSyncAt: nullableDate,
      lastError: nullableError,
    }),
    downloads: object({
      pendingCount: nullableInteger,
      pendingBytes: nullableBytes,
      insufficientStorage: bool,
      storageError: nullableText,
      lastError: nullableError,
    }),
    clock: object({
      timeZone: nullableText,
      observedAt: nullableDate,
      serverOffsetMs: nullableInteger,
      significantDifference: bool,
    }),
    localMedia: object({ imageCount: nullableInteger, videoCount: nullableInteger, totalBytes: nullableBytes }),
    player: object({
      state: {
        ...enumeration(Object.values(DisplayPlayerState)),
        nullable: true,
        enum: [...Object.values(DisplayPlayerState), null],
      },
      current: { ...object({ ...mediaFields, startedAt: date }), nullable: true },
      products: {
        ...object({
          listingId: uuid,
          listingDescription: text,
          page: integer,
          totalPages: integer,
          productIds: { type: "array", items: integer },
          highlightedProductId: nullableInteger,
          startedAt: date,
        }),
        nullable: true,
      },
      lastSuccessfulItem: { ...object({ ...mediaFields, finishedAt: date }), nullable: true },
      lastError: {
        ...object({ playlistId: nullableUuid, mediaId: nullableUuid, ...diagnosticErrorFields }),
        nullable: true,
      },
    }),
    weather: object({
      state: enumeration(Object.values(DisplayWeatherState)),
      lastSuccessfulAt: nullableDate,
      ageSeconds: nullableInteger,
      location: nullableText,
    }),
    lastError: nullableError,
  }),
});
