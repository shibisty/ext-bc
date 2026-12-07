import { api } from "../shared/api";
import { t } from "../shared/i18n";
import { dom } from "./dom";
import { closeSettings, openSettings } from "./settings-view";

/**
 * A short walk around the window, shown once after the extension is installed.
 *
 * It opens on the accessibility settings deliberately: whoever needs a larger
 * text size or more contrast needs it before reading anything else, not after
 * hunting for it. From there it steps through the parts of the list that are
 * not self-evident — the tabs, the search box, the status badge, the grip.
 */
const SEEN_KEY = "uiTourSeen";

/** Where a step wants the window to be, and what it points at. */
interface Step {
  /** CSS selector for the element to spotlight; null centres the box. */
  target: string | null;
  titleKey: string;
  textKey: string;
  /** Steps about settings need the settings screen open; the rest need it shut. */
  view: "settings" | "list";
}

const STEPS: readonly Step[] = [
  { target: "#textScaleSelect", titleKey: "tourA11yTitle", textKey: "tourA11yText", view: "settings" },
  { target: "#tabs", titleKey: "tourTabsTitle", textKey: "tourTabsText", view: "list" },
  { target: "#searchbarWrap", titleKey: "tourSearchTitle", textKey: "tourSearchText", view: "list" },
  { target: ".row .badge", titleKey: "tourStatusTitle", textKey: "tourStatusText", view: "list" },
  { target: ".row .row-btn", titleKey: "tourRowTitle", textKey: "tourRowText", view: "list" },
  { target: "#settingsBtn", titleKey: "tourSettingsTitle", textKey: "tourSettingsText", view: "list" },
];

let index = 0;
let active = false;
/** What had focus before the tour took over, so it can be handed back. */
let previouslyFocused: HTMLElement | null = null;

/** Whether the tour has already been shown. Errors count as "yes": never nag. */
export async function tourSeen(): Promise<boolean> {
  try {
    const stored = await api.storage.local.get([SEEN_KEY]);
    return Boolean((stored as Record<string, unknown>)[SEEN_KEY]);
  } catch {
    return true;
  }
}

async function markSeen(): Promise<void> {
  try {
    await api.storage.local.set({ [SEEN_KEY]: true });
  } catch {
    // Worst case it is offered once more. Not worth failing over.
  }
}

/** Puts the spotlight over an element, or hides it when there is nothing to point at. */
function placeSpotlight(target: Element | null): DOMRect | null {
  const spotlight = dom.tourSpotlight;
  if (!spotlight) return null;

  if (!target) {
    spotlight.hidden = true;
    return null;
  }

  const rect = target.getBoundingClientRect();
  // Rounded outward by 4px so the outline sits beside the element, not on it.
  spotlight.hidden = false;
  spotlight.style.left = `${rect.left - 4}px`;
  spotlight.style.top = `${rect.top - 4}px`;
  spotlight.style.width = `${rect.width + 8}px`;
  spotlight.style.height = `${rect.height + 8}px`;
  return rect;
}

const BOX_GAP = 12;
const BOX_MARGIN = 8;

/**
 * Puts the text below what it describes, or above it when there is no room —
 * the popup is short, and a box hanging off the bottom edge is unreachable.
 */
function placeBox(rect: DOMRect | null): void {
  const box = dom.tourBox;
  if (!box) return;

  box.style.left = "";
  box.style.top = "";

  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const height = box.offsetHeight;
  const width = box.offsetWidth;

  if (!rect) {
    box.style.left = `${Math.max(BOX_MARGIN, (viewportWidth - width) / 2)}px`;
    box.style.top = `${Math.max(BOX_MARGIN, (viewportHeight - height) / 2)}px`;
    return;
  }

  const below = rect.bottom + BOX_GAP;
  const above = rect.top - BOX_GAP - height;
  const top = below + height <= viewportHeight - BOX_MARGIN ? below : Math.max(BOX_MARGIN, above);

  const left = Math.min(
    Math.max(BOX_MARGIN, rect.left),
    Math.max(BOX_MARGIN, viewportWidth - width - BOX_MARGIN),
  );

  box.style.left = `${left}px`;
  box.style.top = `${top}px`;
}

function render(): void {
  const step = STEPS[index];
  if (!step) return;

  if (step.view === "settings") openSettings();
  else closeSettings();

  if (dom.tourTitle) dom.tourTitle.textContent = t(step.titleKey);
  if (dom.tourText) dom.tourText.textContent = t(step.textKey);
  if (dom.tourProgress) {
    dom.tourProgress.textContent = `${index + 1}/${STEPS.length}`;
  }
  if (dom.tourBackBtn) dom.tourBackBtn.hidden = index === 0;
  if (dom.tourNextBtn) {
    dom.tourNextBtn.textContent = index === STEPS.length - 1 ? t("tourDone") : t("tourNext");
  }

  // A step whose element is not on screen — no bookmarks yet, so no row to
  // point at — still shows its text, centred, rather than being skipped: the
  // explanation is useful before there is anything to look at.
  const target = step.target ? document.querySelector(step.target) : null;
  // Guarded rather than called outright: the settings list scrolls, so a target
  // inside it has to be brought into view, but not every environment that runs
  // this document implements it.
  if (typeof target?.scrollIntoView === "function") target.scrollIntoView({ block: "nearest" });
  placeBox(placeSpotlight(target));
}

function finish(): void {
  active = false;
  if (dom.tour) dom.tour.hidden = true;
  closeSettings();
  void markSeen();
  previouslyFocused?.focus();
  previouslyFocused = null;
}

function step(delta: number): void {
  const next = index + delta;
  if (next < 0) return;
  if (next >= STEPS.length) {
    finish();
    return;
  }
  index = next;
  render();
}

/** Starts the walk from the beginning. Safe to call when there is no overlay. */
export function startTour(): void {
  if (!dom.tour || active) return;

  previouslyFocused = document.activeElement as HTMLElement | null;
  active = true;
  index = 0;
  dom.tour.hidden = false;
  render();
  dom.tourNextBtn?.focus();
}

export function registerTourHandlers(): void {
  if (!dom.tour) return;

  dom.tourNextBtn?.addEventListener("click", () => step(1));
  dom.tourBackBtn?.addEventListener("click", () => step(-1));
  dom.tourSkipBtn?.addEventListener("click", finish);
  dom.replayTourBtn?.addEventListener("click", startTour);

  document.addEventListener("keydown", (e) => {
    if (!active) return;
    if (e.key === "Escape") {
      e.preventDefault();
      finish();
    } else if (e.key === "ArrowRight") {
      step(1);
    } else if (e.key === "ArrowLeft") {
      step(-1);
    }
  });

  // The window can be resized mid-tour, and the side panel is resized by the
  // user at will; a spotlight left behind points at nothing.
  window.addEventListener("resize", () => {
    if (active) render();
  });
}

/** Shows the tour the first time the extension is opened, and only then. */
export async function startTourOnFirstRun(): Promise<void> {
  if (!dom.tour) return;
  if (await tourSeen()) return;
  startTour();
}
