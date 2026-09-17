export type PendingPairingSession = {
  deviceId: string;
  deviceIdentifier: string;
  pairingCode: string;
  pairingToken: string;
  expiresAt: string;
};

export type LinkedDisplayCredential = {
  displayId: string;
  deviceIdentifier: string;
  deviceToken: string;
  name: string | null;
  linkedAt: string | null;
};

export type DisplayTheme =
  | "DEFAULT"
  | "BAKERY"
  | "ROTISSERIE"
  | "PRODUCE"
  | "BUTCHERY";

export type DisplayConfiguration = {
  storeId: number | null;
  store: { id: number; name: string } | null;
  locationState: string | null;
  locationCityCode: number | null;
  locationCityName: string | null;
  timeZone?: string | null;
  listTransitionSeconds: number;
  promoTransitionSeconds: number;
  theme: DisplayTheme;
  footerText: string | null;
  verticalLayout: boolean;
  showLogo: boolean;
  promotionalOnly: boolean;
  showNews: boolean;
};

export type DisplayConfigurationResponse = {
  displayId: string;
  name: string;
  configurationRevision: number;
  contentRevision?: number;
  serverTime?: string;
  updatedAt: string;
  configuration: DisplayConfiguration;
};

export type StoredDisplayConfiguration = DisplayConfigurationResponse & {
  synchronizedAt: string;
};

export type DisplayWeatherData = {
  city: string;
  region: string;
  temperatureC: number;
  condition: string;
  conditionCode: number;
  isDay: boolean;
  observedAt: string;
  fetchedAt: string;
};

export type DisplayWeatherResponse = {
  locationKey: string;
  requestedLocation: {
    city: string;
    state: string;
    cityCode: number;
  };
  weather: DisplayWeatherData;
  source: "PROVIDER" | "CACHE" | "STALE_CACHE";
  serverTime: string;
};

export type StoredDisplayWeather = {
  displayId: string;
  locationKey: string;
  weather: DisplayWeatherData | null;
  source: DisplayWeatherResponse["source"] | null;
  lastSuccessfulAt: string | null;
  lastAttemptAt: string;
  lastAttemptSucceeded: boolean;
};

export type DisplayWeatherState = {
  state: "UPDATED" | "CACHED" | "STALE_HIDDEN" | "UNAVAILABLE";
  weather: DisplayWeatherData | null;
  location: string | null;
  lastSuccessfulAt: string | null;
  ageSeconds: number | null;
};

export type DisplayRelevantError = {
  code: string;
  message: string;
  occurredAt: string;
};

export type DisplayHeartbeatTelemetry = {
  device: {
    manufacturer: string | null;
    model: string | null;
    androidVersion: string | null;
  };
  application: {
    version: string | null;
    build: string | null;
  };
  screen: {
    widthPixels: number | null;
    heightPixels: number | null;
    resolution: string | null;
    orientation: "LANDSCAPE" | "PORTRAIT" | "SQUARE" | "UNKNOWN";
  };
  storage: {
    totalBytes: number | null;
    availableBytes: number | null;
    usedBytes: number | null;
    appBytes: number | null;
    imagesBytes: number | null;
    videosBytes: number | null;
    temporaryBytes: number | null;
  };
  memory: {
    totalBytes: number | null;
    availableBytes: number | null;
    lowMemory: boolean | null;
  };
  lastConfigurationSyncAt: string | null;
  lastError: DisplayRelevantError | null;
  content: {
    configuredRevision: number | null;
    activeRevision: number | null;
    lastSuccessfulSyncAt: string | null;
    associatedPlaylistCount: number;
    localPlaylistCount: number;
    activePlaylistIds: string[];
    nextScheduleChangeAt: string | null;
    timeZone: string | null;
    observedAt: string;
    serverClockOffsetMs: number | null;
    pendingDownloadCount: number;
    pendingDownloadBytes: number;
    insufficientStorage: boolean;
    storageError: string | null;
    lastDownloadError: DisplayRelevantError | null;
    localImageCount: number;
    localVideoCount: number;
    localMediaBytes: number;
    products: {
      configuredRevision: string | null;
      activeRevision: string | null;
      storedListingCount: number;
      productCount: number;
      imageCount: number;
      imageBytes: number;
      pendingImageDownloads: number;
      pendingImageBytes: number;
      lastSuccessfulSyncAt: string | null;
      lastError: DisplayRelevantError | null;
    };
  };
  player: {
    state: "STARTING" | "PLAYING" | "IDLE_NO_SCHEDULE" | "IDLE_NO_VALID_MEDIA";
    current: {
      playlistId: string;
      playlistTitle: string;
      mediaId: string;
      mediaName: string;
      mediaType: "IMAGE" | "VIDEO";
      occurredAt: string;
    } | null;
    products: {
      listingId: string;
      listingDescription: string;
      page: number;
      totalPages: number;
      productIds: number[];
      highlightedProductId: number | null;
      occurredAt: string;
    } | null;
    lastSuccessfulItem: {
      playlistId: string;
      playlistTitle: string;
      mediaId: string;
      mediaName: string;
      mediaType: "IMAGE" | "VIDEO";
      occurredAt: string;
    } | null;
    lastError:
      | (DisplayRelevantError & {
          playlistId: string | null;
          mediaId: string | null;
        })
      | null;
  } | null;
  weather: {
    state: DisplayWeatherState["state"];
    lastSuccessfulAt: string | null;
    ageSeconds: number | null;
    location: string | null;
  };
  updater: {
    available: boolean;
    availableVersion: string | null;
    availableBuild: number | null;
    state: "IDLE" | "AVAILABLE" | "DOWNLOADING" | "READY" | "ERROR";
    lastError: string | null;
  };
};

export type PairingStatusResponse =
  | {
      deviceId: string;
      deviceIdentifier: string;
      status: "PENDING" | "EXPIRED";
      linked: false;
      expiresAt: string | null;
    }
  | {
      displayId: string;
      deviceId: string;
      deviceIdentifier: string;
      name: string | null;
      status: "LINKED";
      linked: true;
      linkedAt: string | null;
      deviceToken: string;
    };

export type DisplayConnectionState =
  | {
      kind: "starting";
      message: string;
    }
  | {
      kind: "connecting";
      message: string;
      offline: boolean;
    }
  | {
      kind: "pairing";
      session: PendingPairingSession;
      offline: boolean;
      message: string;
    }
  | {
      kind: "linked";
      credential: LinkedDisplayCredential;
      connection: "checking" | "online" | "offline";
      configuration: StoredDisplayConfiguration | null;
      configurationSync: "checking" | "synced" | "cached" | "unavailable";
    }
  | {
      kind: "attention";
      message: string;
    };
