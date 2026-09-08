import ImageNotSupportedIcon from "@mui/icons-material/ImageNotSupported";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../../hooks/useAuth";
import { displayProductListingsApi } from "./api";

type Props = {
  listingId: string;
  productId: number;
  productName: string;
  onAvailabilityChange?: (available: boolean | null) => void;
};

type ImageState = "waiting" | "loading" | "available" | "unavailable";

export default function ProductImageThumbnail({
  listingId,
  productId,
  productName,
  onAvailabilityChange,
}: Props) {
  const { token } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [state, setState] = useState<ImageState>("waiting");
  const availabilityCallback = useRef(onAvailabilityChange);

  useEffect(() => {
    availabilityCallback.current = onAvailabilityChange;
  }, [onAvailabilityChange]);

  useEffect(() => {
    setShouldLoad(false);
    setState("waiting");
    setImageUrl(null);
    availabilityCallback.current?.(null);
    const element = containerRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setShouldLoad(true);
        observer.disconnect();
      },
      { rootMargin: "240px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [listingId, productId]);

  useEffect(() => {
    if (!shouldLoad) return;
    const controller = new AbortController();
    let active = true;
    let objectUrl: string | null = null;
    setState("loading");
    setImageUrl(null);

    void displayProductListingsApi
      .loadProductImageUrl(listingId, productId, token, controller.signal)
      .then((nextUrl) => {
        objectUrl = nextUrl;
        if (active) {
          setImageUrl(nextUrl);
          setState("available");
          availabilityCallback.current?.(true);
        } else {
          URL.revokeObjectURL(nextUrl);
        }
      })
      .catch((error: unknown) => {
        if (
          active &&
          (!(error instanceof DOMException) || error.name !== "AbortError")
        ) {
          setState("unavailable");
          availabilityCallback.current?.(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [listingId, productId, shouldLoad, token]);

  const unavailable = state === "unavailable";
  const title = unavailable
    ? "Sem imagem"
    : state === "available"
      ? `Imagem de ${productName}`
      : "Carregando imagem";

  function handleImageError() {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(null);
    setState("unavailable");
    availabilityCallback.current?.(false);
  }

  return (
    <div
      ref={containerRef}
      className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-400 dark:border-neutral-700 dark:bg-neutral-900/50 dark:text-neutral-500"
      title={title}
    >
      {imageUrl && state === "available" ? (
        <img
          src={imageUrl}
          alt={`Produto ${productName}`}
          className="h-full w-full object-contain"
          loading="lazy"
          onError={handleImageError}
        />
      ) : unavailable ? (
        <div className="flex flex-col items-center gap-0.5 px-1 text-center">
          <ImageNotSupportedIcon sx={{ fontSize: 20 }} />
          <span className="text-[10px] leading-tight">Sem imagem</span>
        </div>
      ) : (
        <div
          className="h-8 w-8 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-700"
          aria-label="Carregando imagem"
        />
      )}
    </div>
  );
}
