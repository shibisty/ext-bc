import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockBrowser } from "../setup";

const POPUP_HTML = readFileSync(path.resolve(process.cwd(), "src/ui/popup.html"), "utf8");

async function mount() {
  document.body.innerHTML = POPUP_HTML.replace(/[\s\S]*<body>/, "").replace(/<\/body>[\s\S]*/, "");
  document.body.className = "";
  vi.resetModules();

  const tour = await import("../../src/popup/tour");
  const settings = await import("../../src/popup/settings");
  settings.registerSettingsHandlers();
  tour.registerTourHandlers();
  return tour;
}

const el = (id: string) => document.getElementById(id) as HTMLElement;
const overlay = () => el("tour");
const settingsOpen = () => document.body.classList.contains("settings-open");
const next = () => (el("tourNextBtn") as HTMLButtonElement).click();
const back = () => (el("tourBackBtn") as HTMLButtonElement).click();
const progress = () => el("tourProgress").textContent;

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = "";
  document.body.className = "";
  mockBrowser().__reset();
});

describe("the first-run tour", () => {
  it("runs on a fresh install and opens on the accessibility settings", async () => {
    const tour = await mount();

    await tour.startTourOnFirstRun();

    expect(overlay().hidden).toBe(false);
    // The first step is about text size and contrast, so the settings screen
    // has to be the thing on display.
    expect(settingsOpen()).toBe(true);
    expect(progress()).toBe("1/6");
  });

  it("does not run again once it has been seen", async () => {
    mockBrowser().__seed({ uiTourSeen: true });
    const tour = await mount();

    await tour.startTourOnFirstRun();

    expect(overlay().hidden).toBe(true);
  });

  it("leaves settings behind after the first step", async () => {
    const tour = await mount();
    await tour.startTourOnFirstRun();

    next();

    expect(settingsOpen()).toBe(false);
    expect(progress()).toBe("2/6");
  });

  it("goes back, and hides Back on the first step", async () => {
    const tour = await mount();
    await tour.startTourOnFirstRun();

    expect(el("tourBackBtn").hidden).toBe(true);
    next();
    expect(el("tourBackBtn").hidden).toBe(false);
    back();

    expect(progress()).toBe("1/6");
    expect(settingsOpen()).toBe(true);
  });

  it("remembers that it is done, and puts the window back", async () => {
    const tour = await mount();
    await tour.startTourOnFirstRun();

    for (let i = 0; i < 6; i += 1) next();

    expect(overlay().hidden).toBe(true);
    expect(settingsOpen()).toBe(false);
    await vi.waitFor(() => expect(mockBrowser().__store()["uiTourSeen"]).toBe(true));
  });

  it("counts Skip as seen — once declined, it stays declined", async () => {
    const tour = await mount();
    await tour.startTourOnFirstRun();

    (el("tourSkipBtn") as HTMLButtonElement).click();

    expect(overlay().hidden).toBe(true);
    await vi.waitFor(() => expect(mockBrowser().__store()["uiTourSeen"]).toBe(true));
  });

  it("closes on Escape", async () => {
    const tour = await mount();
    await tour.startTourOnFirstRun();

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(overlay().hidden).toBe(true);
  });

  it("can be replayed from the settings afterwards", async () => {
    mockBrowser().__seed({ uiTourSeen: true });
    const tour = await mount();
    await tour.startTourOnFirstRun();
    expect(overlay().hidden).toBe(true);

    (el("replayTourBtn") as HTMLButtonElement).click();

    expect(overlay().hidden).toBe(false);
    expect(progress()).toBe("1/6");
  });

  /** A browser that will not answer about storage must not block the popup. */
  it("treats an unreadable storage as already seen rather than nagging", async () => {
    mockBrowser().storage.local.get.mockRejectedValueOnce(new Error("no storage"));
    const tour = await mount();

    await tour.startTourOnFirstRun();

    expect(overlay().hidden).toBe(true);
  });
});
