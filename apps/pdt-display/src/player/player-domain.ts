import type {
  ContentMedia,
  ContentPlaylist,
  DisplayContentManifest,
} from "../content/content-manifest";
import { eligiblePlaylists } from "../content/schedule.ts";

export type PlaybackSequenceItem = {
  key: string;
  assignmentId: string;
  playlistId: string;
  playlistTitle: string;
  playlistOrder: number;
  itemId: string;
  itemOrder: number;
  displaySeconds: number;
  media: ContentMedia;
};

export type ActiveContentPlayerTransition =
  | "KEEP_CURRENT"
  | "RESET_TO_IDLE"
  | "RESET_AND_SELECT";

export function buildPlaybackSequence(
  manifest: DisplayContentManifest,
  dateTime: Date,
): PlaybackSequenceItem[] {
  return eligiblePlaylists(manifest, dateTime).flatMap((playlist) =>
    sortedPlaylistItems(playlist).map((item) => ({
      key: `${playlist.assignmentId}:${item.itemId}`,
      assignmentId: playlist.assignmentId,
      playlistId: playlist.playlistId,
      playlistTitle: playlist.title,
      playlistOrder: playlist.order,
      itemId: item.itemId,
      itemOrder: item.order,
      displaySeconds: playlist.defaultDisplaySeconds,
      media: item.media,
    })),
  );
}

export function playbackCandidatesAfter(
  sequence: PlaybackSequenceItem[],
  previousKey: string | null,
): PlaybackSequenceItem[] {
  if (sequence.length === 0) return [];
  const previousIndex = previousKey
    ? sequence.findIndex((item) => item.key === previousKey)
    : -1;
  const startIndex = previousIndex >= 0 ? previousIndex + 1 : 0;
  return [...sequence.slice(startIndex), ...sequence.slice(0, startIndex)];
}

export function isPlaybackItemInActiveManifest(
  manifest: DisplayContentManifest,
  item: PlaybackSequenceItem,
  dateTime: Date,
): boolean {
  return buildPlaybackSequence(manifest, dateTime).some(
    (candidate) =>
      candidate.key === item.key &&
      candidate.media.id === item.media.id &&
      candidate.media.sha256.toLowerCase() === item.media.sha256.toLowerCase(),
  );
}

export function playerTransitionForActiveManifest(
  manifest: DisplayContentManifest,
  current: PlaybackSequenceItem | null,
  dateTime: Date,
): ActiveContentPlayerTransition {
  if (current && isPlaybackItemInActiveManifest(manifest, current, dateTime)) {
    return "KEEP_CURRENT";
  }
  return buildPlaybackSequence(manifest, dateTime).length === 0
    ? "RESET_TO_IDLE"
    : "RESET_AND_SELECT";
}

export function playbackRenderKey(
  item: PlaybackSequenceItem,
  startedAt: string,
): string {
  return `${item.key}:${item.media.sha256.toLowerCase()}:${startedAt}`;
}

function sortedPlaylistItems(playlist: ContentPlaylist) {
  return [...playlist.items].sort((left, right) => left.order - right.order);
}
