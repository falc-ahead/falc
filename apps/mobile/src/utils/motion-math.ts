/**
 * Pure motion math shared by Reanimated worklets and Node unit tests.
 *
 * This module intentionally has zero React Native / Reanimated imports. The
 * `"worklet";` directives are inert strings in Node and are compiled into
 * UI-thread worklets by the Reanimated Babel plugin inside the app bundle.
 */

/** Duration budget (ms) for each interaction category. */
export const MOTION_DURATIONS = {
  press: 120,
  chip: 160,
  tab: 220,
  progress: 240,
  enter: 240,
  exit: 190,
  sheetSpring: 300,
} as const;

/** Fast start, long settle — the default enter/exit curve. */
export const EASE_OUT_BEZIER = [0.23, 1, 0.32, 1] as const;

/** Symmetric acceleration/deceleration for reversible position changes. */
export const EASE_IN_OUT_BEZIER = [0.77, 0, 0.175, 1] as const;

/** Slight acceleration then a soft landing, tuned for sheets. */
export const EASE_SHEET_BEZIER = [0.32, 0.72, 0, 1] as const;

/**
 * iOS-style momentum projection (the distance a fling would travel at the
 * given velocity), expressed in the same units as `velocity` is per second.
 */
export function projectMomentum(
  velocity: number,
  decelerationRate = 0.998,
): number {
  "worklet";
  if (
    !Number.isFinite(velocity) ||
    !Number.isFinite(decelerationRate) ||
    decelerationRate <= 0 ||
    decelerationRate >= 1
  ) {
    return 0;
  }
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Progressive resistance past a boundary: the further you drag, the less the
 * content follows. The returned offset approaches `dimension` in magnitude
 * asymptotically as `|overshoot|` grows, so the content can never travel more
 * than one viewport dimension past the edge.
 */
export function rubberbandClamp(
  overshoot: number,
  dimension: number,
  constant = 0.55,
): number {
  "worklet";
  if (
    !Number.isFinite(overshoot) ||
    !Number.isFinite(dimension) ||
    !Number.isFinite(constant) ||
    dimension <= 0 ||
    constant <= 0
  ) {
    return 0;
  }
  return (
    (overshoot * dimension * constant) /
    (dimension + constant * Math.abs(overshoot))
  );
}
