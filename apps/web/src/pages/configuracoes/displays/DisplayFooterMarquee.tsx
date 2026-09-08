import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import {
  DISPLAY_FOOTER_MARQUEE_GAP_PX,
  DISPLAY_FOOTER_MARQUEE_INITIAL_DELAY_MS,
  displayFooterMarqueeDurationMs,
  shouldAnimateDisplayFooter,
} from "./display-footer-marquee";

type Measurement = {
  containerWidth: number;
  text: string;
  textWidth: number;
};

const textClassName =
  "whitespace-nowrap text-[clamp(0.42rem,1.25vw,0.92rem)] font-bold";

export default function DisplayFooterMarquee({ text }: { text: string }) {
  const displayText = useMemo(() => text.replace(/\s+/g, " ").trim(), [text]);
  const viewportRef = useRef<HTMLDivElement>(null);
  const measurementRef = useRef<HTMLSpanElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [measurement, setMeasurement] = useState<Measurement>({
    containerWidth: 0,
    text: "",
    textWidth: 0,
  });
  const measuredCurrentText = measurement.text === displayText;
  const animated =
    measuredCurrentText &&
    shouldAnimateDisplayFooter(
      measurement.textWidth,
      measurement.containerWidth,
    );

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const textElement = measurementRef.current;
    if (!viewport || !textElement) return;

    let frame = 0;
    const measure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const next: Measurement = {
          containerWidth: viewport.clientWidth,
          text: displayText,
          textWidth: textElement.getBoundingClientRect().width,
        };
        setMeasurement((current) =>
          current.containerWidth === next.containerWidth &&
          current.text === next.text &&
          current.textWidth === next.textWidth
            ? current
            : next,
        );
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(textElement);
    void document.fonts?.ready.then(measure);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [displayText]);

  useEffect(() => {
    const track = trackRef.current;
    if (!animated || !track) return;

    const distance = measurement.textWidth + DISPLAY_FOOTER_MARQUEE_GAP_PX;
    const animation = track.animate(
      [
        { transform: "translate3d(0, 0, 0)" },
        { transform: `translate3d(-${distance}px, 0, 0)` },
      ],
      {
        delay: DISPLAY_FOOTER_MARQUEE_INITIAL_DELAY_MS,
        duration: displayFooterMarqueeDurationMs(measurement.textWidth),
        easing: "linear",
        iterations: Number.POSITIVE_INFINITY,
      },
    );

    return () => animation.cancel();
  }, [animated, displayText, measurement.textWidth]);

  return (
    <div
      ref={viewportRef}
      className="relative h-[1.25em] min-w-0 flex-1 overflow-hidden"
      aria-label={displayText}
    >
      <span
        ref={measurementRef}
        aria-hidden="true"
        className={`pointer-events-none invisible absolute left-0 top-0 ${textClassName}`}
      >
        {displayText}
      </span>

      {animated ? (
        <div
          ref={trackRef}
          aria-hidden="true"
          className="absolute inset-y-0 left-0 flex w-max items-center will-change-transform"
        >
          <span className={textClassName}>{displayText}</span>
          <span
            className="block shrink-0"
            style={{ width: DISPLAY_FOOTER_MARQUEE_GAP_PX }}
          />
          <span className={textClassName}>{displayText}</span>
        </div>
      ) : (
        <span aria-hidden="true" className={`block ${textClassName}`}>
          {displayText}
        </span>
      )}
    </div>
  );
}
