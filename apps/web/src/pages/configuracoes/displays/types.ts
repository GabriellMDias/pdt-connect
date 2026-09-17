export type DisplayStatus = "LINKED" | "UNLINKED";

export type DeleteDisplayResponse = {
  id: string;
  name: string | null;
  deleted: true;
  removed: {
    removedDevices: number;
    playlistAssignments: number;
    productListingAssignments: number;
  };
};
export type DisplayTheme =
  | "DEFAULT"
  | "BAKERY"
  | "ROTISSERIE"
  | "PRODUCE"
  | "BUTCHERY";
export type DisplayConnectionStatus = "ONLINE" | "OFFLINE" | "NOT_LINKED";
export type DisplayStorageHealth =
  | "HEALTHY"
  | "ATTENTION"
  | "CRITICAL"
  | "UNKNOWN";

export type DisplayDiagnosticsSummary = {
  connectionStatus: DisplayConnectionStatus;
  online: boolean;
  appVersion: string | null;
  appBuild: string | null;
  storageFreePercentage: number | null;
  storageHealth: DisplayStorageHealth;
  telemetryReceivedAt: string | null;
  lastHeartbeatAt: string | null;
};

export type DisplayListItem = {
  id: string;
  name: string | null;
  status: DisplayStatus;
  createdAt: string;
  linkedAt: string | null;
  lastSeenAt: string | null;
  store: { id: number; name: string } | null;
  device: {
    id: string;
    identifier: string;
    identifierMasked: string;
    credentialVersion: number;
    linkedAt: string | null;
    lastSeenAt: string | null;
  } | null;
  diagnostics: DisplayDiagnosticsSummary;
};

export type DisplayPairingLookup = {
  deviceId: string;
  deviceIdentifier: string;
  deviceIdentifierMasked: string;
  status: "PENDING";
  createdAt: string;
  expiresAt: string;
};

export type DisplayConfiguration = {
  storeId: number | null;
  store: { id: number; name: string } | null;
  locationState: string | null;
  locationCityCode: number | null;
  locationCityName: string | null;
  timeZone: string | null;
  listTransitionSeconds: number;
  promoTransitionSeconds: number;
  theme: DisplayTheme;
  footerText: string | null;
  verticalLayout: boolean;
  showLogo: boolean;
  promotionalOnly: boolean;
  showNews: boolean;
};

export type DisplayPlaylistScheduleType =
  | "SPECIFIC_PERIOD"
  | "WEEKLY"
  | "WEEKLY_WITH_DATE_RANGE";

export type DisplayPlaylistSchedule = {
  type: DisplayPlaylistScheduleType;
  specificStartLocal: string | null;
  specificEndLocal: string | null;
  weekdays: number[];
  dailyStartTime: string | null;
  dailyEndTime: string | null;
  validFromLocalDate: string | null;
  validUntilLocalDate: string | null;
};

export type DisplayPlaylistAssignment = {
  id: string;
  position: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  schedule: DisplayPlaylistSchedule;
  playlist: {
    id: string;
    title: string;
    defaultDisplaySeconds: number;
    mediaCount: number;
    totalSizeBytes: string;
  };
};

export type DisplayPlaylistsResponse = {
  displayId: string;
  configurationRevision: number;
  contentRevision: number;
  timeZone: string | null;
  locationState: string | null;
  locationCityCode: number | null;
  locationCityName: string | null;
  items: DisplayPlaylistAssignment[];
};

export type DisplayProductListingStore = {
  id: number;
  description: string | null;
  storeName: string | null;
  activeStatus: boolean | null;
};

export type DisplayProductListingAssignment = {
  id: string;
  position: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  listing: {
    id: string;
    storeId: number;
    description: string;
    status: "ACTIVE" | "INACTIVE";
    productCount: number;
    highlightCount: number;
    store: DisplayProductListingStore;
  };
};

export type DisplayProductListingsResponse = {
  displayId: string;
  displayStoreId: number | null;
  items: DisplayProductListingAssignment[];
};

export type AvailableDisplayProductListing = {
  id: string;
  storeId: number;
  description: string;
  status: "ACTIVE";
  productCount: number;
  store: DisplayProductListingStore;
};

export type AvailableDisplayProductListingsResponse = {
  displayId: string;
  displayStoreId: number | null;
  items: AvailableDisplayProductListing[];
  total: number;
  page: number;
  pageSize: number;
};

export type DisplayPlaylistScheduleInput = {
  type: DisplayPlaylistScheduleType;
  specificStartLocal?: string;
  specificEndLocal?: string;
  weekdays?: number[];
  dailyStartTime?: string;
  dailyEndTime?: string;
  validFromLocalDate?: string;
  validUntilLocalDate?: string;
};

export type DisplayDetail = DisplayListItem & {
  updatedAt: string;
  credentialVersion: number | null;
  configurationRevision: number;
  contentRevision: number;
  configuration: DisplayConfiguration;
  diagnostics: DisplayDiagnosticsSummary & {
    device: {
      manufacturer: string | null;
      model: string | null;
      androidVersion: string | null;
    };
    application: {
      version: string | null;
      build: string | null;
      updater: {
        updateAvailable: boolean;
        availableVersion: string | null;
        availableBuild: number | null;
        state: "IDLE" | "AVAILABLE" | "DOWNLOADING" | "READY" | "ERROR";
        lastError: string | null;
      };
    };
    storage: {
      totalBytes: string | null;
      availableBytes: string | null;
      usedBytes: string | null;
      appBytes: string | null;
      imagesBytes: string | null;
      videosBytes: string | null;
      temporaryBytes: string | null;
      freePercentage: number | null;
      usedPercentage: number | null;
      health: DisplayStorageHealth;
    };
    memory: {
      totalBytes: string | null;
      availableBytes: string | null;
      lowMemory: boolean | null;
    };
    screen: {
      widthPixels: number | null;
      heightPixels: number | null;
      resolution: string | null;
      orientation: "LANDSCAPE" | "PORTRAIT" | "SQUARE" | "UNKNOWN";
    };
    synchronization: {
      lastHeartbeatAt: string | null;
      lastConfigurationSyncAt: string | null;
      telemetryReceivedAt: string | null;
    };
    content: {
      configuredRevision: number;
      reportedConfiguredRevision: number | null;
      activeRevision: number | null;
      status: "SYNCHRONIZED" | "PENDING";
      associatedPlaylistCount: number | null;
      localPlaylistCount: number | null;
      activePlaylistIds: string[];
      nextScheduleChangeAt: string | null;
      lastSuccessfulSyncAt: string | null;
    };
    products: {
      configuredRevision: string | null;
      activeRevision: string | null;
      status: "SYNCHRONIZED" | "PENDING" | "ERROR";
      storedListingCount: number | null;
      productCount: number | null;
      imageCount: number | null;
      imageBytes: string | null;
      pendingImageDownloads: number | null;
      pendingImageBytes: string | null;
      lastSuccessfulSyncAt: string | null;
      lastError: {
        code: string;
        message: string;
        occurredAt: string;
      } | null;
    };
    downloads: {
      pendingCount: number | null;
      pendingBytes: string | null;
      insufficientStorage: boolean;
      storageError: string | null;
      lastError: {
        code: string;
        message: string;
        occurredAt: string;
      } | null;
    };
    clock: {
      timeZone: string | null;
      observedAt: string | null;
      serverOffsetMs: number | null;
      significantDifference: boolean;
    };
    localMedia: {
      imageCount: number | null;
      videoCount: number | null;
      totalBytes: string | null;
    };
    player: {
      state:
        | "STARTING"
        | "PLAYING"
        | "IDLE_NO_SCHEDULE"
        | "IDLE_NO_VALID_MEDIA"
        | null;
      current: {
        playlistId: string;
        playlistTitle: string;
        mediaId: string;
        mediaName: string;
        mediaType: "IMAGE" | "VIDEO";
        startedAt: string;
      } | null;
      products: {
        listingId: string;
        listingDescription: string;
        page: number;
        totalPages: number;
        productIds: number[];
        highlightedProductId: number | null;
        startedAt: string;
      } | null;
      lastSuccessfulItem: {
        playlistId: string;
        playlistTitle: string;
        mediaId: string;
        mediaName: string;
        mediaType: "IMAGE" | "VIDEO";
        finishedAt: string;
      } | null;
      lastError: {
        playlistId: string | null;
        mediaId: string | null;
        code: string;
        message: string;
        occurredAt: string;
      } | null;
    };
    weather: {
      state: "UPDATED" | "CACHED" | "STALE_HIDDEN" | "UNAVAILABLE";
      lastSuccessfulAt: string | null;
      ageSeconds: number | null;
      location: string | null;
    };
    lastError: {
      code: string;
      message: string;
      occurredAt: string;
    } | null;
  };
};

export type UpdateDisplayConfigurationInput = Omit<
  DisplayConfiguration,
  "store" | "timeZone"
> & {
  name: string;
  expectedConfigurationRevision: number;
};

export type BrazilState = {
  id: number;
  code: string;
  name: string;
};

export type BrazilCity = {
  id: number;
  name: string;
};
