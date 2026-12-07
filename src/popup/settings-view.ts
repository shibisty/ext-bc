import { dom } from "./dom";

/**
 * Opening and closing the settings screen, on its own so that anything which
 * needs to switch views — the gear, the first-run tour — can do it without
 * importing the whole settings module and creating a cycle.
 *
 * Settings take over the view: one body class hides everything belonging to the
 * list, including the tab bar, which used to stay on screen and inert.
 */
export function openSettings(): void {
  dom.settingsView.hidden = false;
  document.body.classList.add("settings-open");
}

export function closeSettings(): void {
  dom.settingsView.hidden = true;
  document.body.classList.remove("settings-open");
}

export function settingsOpen(): boolean {
  return !dom.settingsView.hidden;
}

/**
 * The gear is the way in and the way back out: pressing it again from inside
 * settings returns to the list, which is what pressing an already-active toggle
 * is expected to do.
 */
export function toggleSettings(): void {
  if (settingsOpen()) closeSettings();
  else openSettings();
}
