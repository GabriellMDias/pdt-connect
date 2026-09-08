export type DisplayMediaType = "IMAGE" | "VIDEO";

export type DisplayMedia = {
  id: string;
  originalName: string;
  type: DisplayMediaType;
  mimeType: string;
  sizeBytes: string;
  sha256: string;
  storageKey: string;
  widthPixels: number | null;
  heightPixels: number | null;
  durationSeconds: number | null;
  createdAt: string;
};

export type DisplayMediaPlaylistItem = {
  id: string;
  position: number;
  createdAt: string;
  media: DisplayMedia;
};

export type DisplayMediaPlaylist = {
  id: string;
  title: string;
  defaultDisplaySeconds: number;
  createdAt: string;
  updatedAt: string;
  items: DisplayMediaPlaylistItem[];
};

export type DisplayMediaPlaylistSummary = Omit<
  DisplayMediaPlaylist,
  "items"
> & {
  itemCount: number;
};

export type PaginatedResponse<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type PlaylistInput = {
  title: string;
  defaultDisplaySeconds: number;
};
