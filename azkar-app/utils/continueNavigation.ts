// Geometry and scheduling for the contextual "continue" control.
// Kept free of React Native so the exact 48dp boundary can be tested in Node.

export const CONTINUE_VISIBLE_TEXT_THRESHOLD_DP = 48;
export const CONTINUE_SCROLL_SETTLE_DELAY_MS = 140;
export const CONTINUE_MEASUREMENT_RETRY_DELAY_MS = 120;
export const CONTINUE_MAX_MEASUREMENT_RETRIES = 8;
// Android/iOS do not guarantee momentum-end at every list edge. This is only a
// fallback; a real momentum-end still resolves the pending scroll immediately.
export const CONTINUE_MOMENTUM_FALLBACK_MS = 750;
export const CONTINUE_ACTION_FONT_SIZE_DP = 16;
export const CONTINUE_ACTION_LINE_HEIGHT_DP = CONTINUE_ACTION_FONT_SIZE_DP * 1.4;
export const CONTINUE_ACTION_VERTICAL_PADDING_DP = 8;
export const CONTINUE_ACTION_MARGIN_BOTTOM_DP = 8;
export const CONTINUE_COMPLETION_BORDER_DP = 1;

/**
 * The initial reservation scales in both directions with the system font.
 * Native text layout supplies the actual height; the margin is part of the
 * reservation so switching between the button and completion banner cannot
 * move the top of the list. Neither value depends on scroll or count state.
 */
export const getContinueSlotHeight = (fontScale: number): number =>
  getReservedContinueHeight(0, 0, fontScale);

export const getReservedContinueHeight = (
  measuredButtonHeight: number,
  measuredCompletedHeight: number,
  fontScale: number,
): number => {
  const safeScale = Number.isFinite(fontScale) && fontScale > 0 ? Math.max(0.1, fontScale) : 1;
  const safeButtonHeight = Number.isFinite(measuredButtonHeight)
    ? Math.max(0, measuredButtonHeight)
    : 0;
  const safeCompletedHeight = Number.isFinite(measuredCompletedHeight)
    ? Math.max(0, measuredCompletedHeight)
    : 0;
  // Keep the initial reservation aligned with the existing three-line worst
  // case. Both interactive states and the banner are measured natively, so their
  // actual maximum replaces this estimate and no state transition changes it.
  const estimatedButtonHeight = 2 * CONTINUE_ACTION_VERTICAL_PADDING_DP +
    3 * CONTINUE_ACTION_LINE_HEIGHT_DP * safeScale;
  const estimatedCompletedHeight = 2 * CONTINUE_ACTION_VERTICAL_PADDING_DP +
    3 * CONTINUE_ACTION_LINE_HEIGHT_DP * safeScale + 2 * CONTINUE_COMPLETION_BORDER_DP;
  return Math.ceil(Math.max(
    48,
    safeButtonHeight,
    safeCompletedHeight,
    estimatedButtonHeight,
    estimatedCompletedHeight,
  ) + CONTINUE_ACTION_MARGIN_BOTTOM_DP);
};

/** A measured native handle and its identity at the start of an async measurement. */
export interface ContinueMeasurementTarget<Handle> {
  id: string;
  handle: Handle;
}

export interface ContinueMeasurementInput<Handle> {
  textRect: Rect | null;
  listRect: Rect | null;
  bottomBarRect: Rect | null;
  target: ContinueMeasurementTarget<Handle>;
  generation: number;
}

export interface ContinueMeasurementResult<Handle> {
  visibleTextHeight: number | null;
  totalTextHeight: number | null;
  target: ContinueMeasurementTarget<Handle>;
  generation: number;
  shouldRetry: boolean;
}

/**
 * All native geometry is classified in one pure, testable step. The original
 * handle is retained so the screen can reject a cell recycled during `await`.
 * No result from a failed measurement is allowed to move accessibility focus.
 */
export const resolveContinueMeasurement = <Handle>({
  textRect,
  listRect,
  bottomBarRect,
  target,
  generation,
}: ContinueMeasurementInput<Handle>): ContinueMeasurementResult<Handle> => {
  const visibleRect = getVisibleTextRect(textRect, listRect, bottomBarRect?.y ?? Number.NaN);
  return {
    visibleTextHeight: visibleRect?.height ?? null,
    totalTextHeight: textRect?.height ?? null,
    target,
    generation,
    shouldRetry: visibleRect === null,
  };
};

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const isValidRect = (rect: Rect | null): rect is Rect => rect !== null &&
  Object.values(rect).every(Number.isFinite) && rect.width > 0 && rect.height > 0;

/**
 * Returns the visible text height, or null when a measurement is unavailable.
 * The viewport ends above the bottom bar, so covered text is not counted.
 * Any failed/invalid measurement deliberately falls back to an enabled action.
 */
export const getVisibleTextHeight = (
  textRect: Rect | null,
  listRect: Rect | null,
  viewportBottom: number,
): number | null => {
  const visibleRect = getVisibleTextRect(textRect, listRect, viewportBottom);
  return visibleRect?.height ?? null;
};

/**
 * Intersect in the same window coordinate system. Empty intersection preserves
 * the text's total height and reports a zero-sized rect, distinct from a
 * failed native measurement (null).
 */
export const getVisibleTextRect = (
  textRect: Rect | null,
  listRect: Rect | null,
  viewportBottom: number,
): Rect | null => {
  if (!isValidRect(textRect) || !isValidRect(listRect) || !Number.isFinite(viewportBottom)) {
    return null;
  }
  const left = Math.max(textRect.x, listRect.x);
  const top = Math.max(textRect.y, listRect.y);
  const right = Math.min(textRect.x + textRect.width, listRect.x + listRect.width);
  const bottom = Math.min(textRect.y + textRect.height, listRect.y + listRect.height, viewportBottom);
  if (Math.min(listRect.y + listRect.height, viewportBottom) <= listRect.y) return null;
  return {
    x: left,
    y: top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
};

/**
 * Keep an existing rect identity during native recycling. It prevents an async
 * callback from accepting a rectangle measured for a different zekr.
 */
export class ContinueCardRegistry<Handle extends { zekrId: string }> {
  private readonly handles = new Map<string, Handle>();
  private readonly callbacks = new Map<string, (handle: Handle | null) => void>();

  private readonly onTargetRegistration: (id: string) => void;

  constructor(onTargetRegistration: (id: string) => void) {
    this.onTargetRegistration = onTargetRegistration;
  }

  set = (id: string, handle: Handle | null): void => {
    if (handle) this.handles.set(id, handle);
    else this.handles.delete(id);
    this.onTargetRegistration(id);
  };

  get = (id: string): Handle | undefined => this.handles.get(id);

  getRef = (id: string): ((handle: Handle | null) => void) => {
    let callback = this.callbacks.get(id);
    if (!callback) {
      callback = (handle: Handle | null) => this.set(id, handle);
      this.callbacks.set(id, callback);
    }
    return callback;
  };

  isCurrent = (id: string, handle: Handle | undefined): handle is Handle =>
    handle !== undefined && this.handles.get(id) === handle && handle.zekrId === id;
}

/**
 * Offer navigation only when the unread target is far enough away. A complete
 * short text is therefore near even when its whole height is below 48dp.
 * Missing total height fails open just like a missing visible rectangle.
 */
export const shouldOfferContinue = (
  visibleTextHeight: number | null,
  totalTextHeight: number | null,
): boolean => visibleTextHeight === null || totalTextHeight === null ||
  !Number.isFinite(visibleTextHeight) || visibleTextHeight < 0 ||
  !Number.isFinite(totalTextHeight) || totalTextHeight <= 0 ||
  visibleTextHeight < Math.min(CONTINUE_VISIBLE_TEXT_THRESHOLD_DP, totalTextHeight);

export const isContinueTargetReadable = (
  visibleTextHeight: number | null,
  totalTextHeight: number | null,
): boolean => visibleTextHeight !== null && totalTextHeight !== null &&
  totalTextHeight > 0 &&
  visibleTextHeight >= Math.min(CONTINUE_VISIBLE_TEXT_THRESHOLD_DP, totalTextHeight);

export interface ContinueSlotContentArgs {
  completedCount: number;
  totalCount: number;
  firstIncompleteId: string | undefined;
}

export type ContinueSlotContent = 'none' | 'continue' | 'completed';

/** Both interactive and completed states occupy the same measured reservation. */
export const getContinueSlotContent = ({
  completedCount,
  totalCount,
  firstIncompleteId,
}: ContinueSlotContentArgs): ContinueSlotContent => {
  if (completedCount > 0 && completedCount === totalCount && totalCount > 0) {
    return 'completed';
  }
  if (completedCount > 0 && firstIncompleteId !== undefined) return 'continue';
  return 'none';
};

/** The only gate allowed to schedule native measurement or resolve a decision. */
export class ContinueScrollSettler {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private momentumFallback: ReturnType<typeof setTimeout> | undefined;
  private dragging = false;
  private awaitingMomentum = false;
  private disposed = false;
  private readonly settle: () => void;
  private readonly onMotionChange?: (moving: boolean) => void;

  constructor(settle: () => void, onMotionChange?: (moving: boolean) => void) {
    this.settle = settle;
    this.onMotionChange = onMotionChange;
  }

  private updateMotion = (): void => {
    this.onMotionChange?.(this.dragging || this.awaitingMomentum);
  };

  isMoving = (): boolean => this.dragging || this.awaitingMomentum;

  private clearTimer = (): void => {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  };

  private clearMomentumFallback = (): void => {
    if (this.momentumFallback !== undefined) clearTimeout(this.momentumFallback);
    this.momentumFallback = undefined;
  };

  invalidate = (): void => {
    this.clearTimer();
  };

  beginDrag = (): void => {
    this.dragging = true;
    this.awaitingMomentum = false;
    this.invalidate();
    this.updateMotion();
  };

  endDrag = (hasMomentum: boolean): void => {
    this.dragging = false;
    this.updateMotion();
    if (hasMomentum) {
      this.beginMomentum();
    } else {
      this.awaitingMomentum = false;
      this.clearMomentumFallback();
      this.schedule();
    }
  };

  beginMomentum = (): void => {
    this.awaitingMomentum = true;
    this.invalidate();
    this.updateMotion();
    this.observeMomentumOffset();
  };

  /**
   * Re-arm from the latest native scroll event, not from gesture release. At a
   * list edge the timeout substitutes for a missing momentum-end; during a long
   * fling, continuing offsets keep postponing it.
   */
  observeMomentumOffset = (): void => {
    this.clearMomentumFallback();
    if (!this.awaitingMomentum || this.disposed) return;
    this.momentumFallback = setTimeout(() => {
      this.momentumFallback = undefined;
      if (this.dragging || !this.awaitingMomentum || this.disposed) return;
      this.awaitingMomentum = false;
      this.updateMotion();
      this.schedule();
    }, CONTINUE_MOMENTUM_FALLBACK_MS);
  };

  endMomentum = (): void => {
    this.awaitingMomentum = false;
    this.clearMomentumFallback();
    this.updateMotion();
    this.schedule();
  };

  interrupt = (): void => {
    this.dragging = false;
    this.awaitingMomentum = false;
    this.clearMomentumFallback();
    this.invalidate();
    this.updateMotion();
  };

  retry = (delayMs = CONTINUE_MEASUREMENT_RETRY_DELAY_MS): void => {
    this.clearTimer();
    if (this.dragging || this.awaitingMomentum || this.disposed) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.dragging && !this.awaitingMomentum && !this.disposed) this.settle();
    }, delayMs);
  };

  schedule = (): void => {
    this.retry(CONTINUE_SCROLL_SETTLE_DELAY_MS);
  };

  cancel = (): void => {
    this.disposed = true;
    this.clearMomentumFallback();
    this.clearTimer();
  };
}
