import BrokenImageIcon from "@mui/icons-material/BrokenImage";
import MovieIcon from "@mui/icons-material/Movie";
import { useEffect, useState } from "react";
import { useAuth } from "../../../hooks/useAuth";
import { displayMediaApi } from "./api";
import type { DisplayMedia } from "./types";

type Props = {
  media: DisplayMedia;
  className?: string;
};

export default function MediaThumbnail({ media, className = "" }: Props) {
  const { token } = useAuth();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (media.type !== "IMAGE") return;
    let active = true;
    let objectUrl: string | null = null;
    setFailed(false);
    setUrl(null);

    void displayMediaApi
      .loadPreviewUrl(media.id, token)
      .then((nextUrl) => {
        objectUrl = nextUrl;
        if (active) setUrl(nextUrl);
        else URL.revokeObjectURL(nextUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [media.id, media.type, token]);

  const baseClass = `flex items-center justify-center overflow-hidden rounded-xl bg-neutral-100 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-500 ${className}`;

  if (media.type === "VIDEO") {
    return (
      <div className={baseClass} title="Vídeo">
        <MovieIcon fontSize="large" />
      </div>
    );
  }

  if (!url || failed) {
    return (
      <div
        className={baseClass}
        title={failed ? "Preview indisponível" : "Carregando preview"}
      >
        <BrokenImageIcon fontSize="large" />
      </div>
    );
  }

  return (
    <img
      alt={`Preview de ${media.originalName}`}
      className={`object-cover ${className}`}
      loading="lazy"
      src={url}
    />
  );
}
