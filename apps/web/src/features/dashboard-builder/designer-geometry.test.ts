import assert from "node:assert/strict";
import { test } from "node:test";
import type { Component } from "./api";
import {
  canvasHeight,
  canvasPointFromClient,
  clampGeometry,
  geometryFromPixels,
  geometryToPixels,
} from "./designer-geometry";

test("responsive rendering preserves the 12-column layout through drag and resize", () => {
  const geometry = { x: 3, y: 170, width: 7, height: 340 };
  for (const canvasWidth of [643, 1282, 1847]) {
    const pixels = geometryToPixels(geometry, canvasWidth);
    assert.equal(pixels.x, canvasWidth / 4);
    assert.equal(pixels.y, 170);
    assert.equal(pixels.height, 340);
    assert.deepEqual(
      geometryFromPixels(
        pixels.x,
        pixels.y,
        pixels.width,
        pixels.height,
        canvasWidth,
      ),
      geometry,
    );
  }
});

test("drop coordinates account for zoom and the scrolled canvas origin", () => {
  for (const scale of [0.5, 0.75, 1, 1.25, 1.5]) {
    const rect = { left: -120, top: -75 };
    assert.deepEqual(
      canvasPointFromClient(
        rect.left + 320 * scale,
        rect.top + 470 * scale,
        rect,
        scale,
      ),
      { x: 320, y: 470 },
    );
  }
});

test("numeric geometry stays integral and within the persisted component bounds", () => {
  assert.deepEqual(clampGeometry({ x: 11, y: -1, width: 4.6, height: 9000 }), {
    x: 7,
    y: 0,
    width: 5,
    height: 4000,
  });
  assert.deepEqual(clampGeometry({ x: 8, y: 10001, width: 12, height: 12 }), {
    x: 0,
    y: 10000,
    width: 12,
    height: 80,
  });
  assert.deepEqual(clampGeometry({ x: NaN, y: NaN, width: NaN, height: NaN }), {
    x: 0,
    y: 0,
    width: 1,
    height: 80,
  });
});

test("canvas uses the available height and expands for persisted content", () => {
  assert.equal(canvasHeight([], 520), 520);
  assert.equal(canvasHeight([], 960), 960);
  assert.equal(
    canvasHeight([{ x: 0, y: 900, width: 12, height: 320 } as Component], 520),
    1260,
  );
});
