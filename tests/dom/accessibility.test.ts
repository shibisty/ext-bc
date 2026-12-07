import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const POPUP_HTML = readFileSync(path.resolve(process.cwd(), "src/ui/popup.html"), "utf8");
const POPUP_CSS = readFileSync(path.resolve(process.cwd(), "src/ui/popup.css"), "utf8");

async function mount() {
  document.body.innerHTML = POPUP_HTML.replace(/[\s\S]*<body>/, "").replace(/<\/body>[\s\S]*/, "");
  document.body.className = "";
  vi.resetModules();

  const settings = await import("../../src/popup/settings");
  settings.registerSettingsHandlers();
  settings.applyPreferences();
  return settings;
}

const select = (id: string) => document.getElementById(id) as HTMLSelectElement;

function choose(id: string, value: string): void {
  const el = select(id);
  el.value = value;
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = "";
  document.body.className = "";
});

describe("accessibility settings", () => {
  it("starts at the plain defaults", async () => {
    await mount();

    expect(document.body.className).not.toContain("a11y-");
    expect(select("textScaleSelect").value).toBe("normal");
    expect(select("motionSelect").value).toBe("system");
  });

  it("scales the text through one variable the whole stylesheet multiplies by", async () => {
    await mount();
    choose("textScaleSelect", "large");

    expect(document.body.classList.contains("a11y-text-large")).toBe(true);
    expect(POPUP_CSS).toMatch(/body\.a11y-text-large \{[^}]*--text-scale: 1\.15/);
    // Not one or two sizes: every font-size in the file goes through it.
    expect(POPUP_CSS).not.toMatch(/font-size:\s*\d/);
  });

  it("swaps the palette for the high-contrast one, in both themes", async () => {
    await mount();
    choose("contrastSelect", "high");

    expect(document.body.classList.contains("a11y-contrast")).toBe(true);
    expect(POPUP_CSS).toMatch(/body\.a11y-contrast \{/);
    expect(POPUP_CSS).toMatch(/body\.a11y-contrast\.theme-light \{/);
  });

  it("can switch motion off, and follows the system without being asked", async () => {
    await mount();
    choose("motionSelect", "reduced");

    expect(document.body.classList.contains("a11y-reduced-motion")).toBe(true);
    expect(POPUP_CSS).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(POPUP_CSS).toMatch(/body\.a11y-reduced-motion \*[^{]*\{[^}]*animation: none/);
  });

  it("can draw the focus outline for the mouse as well", async () => {
    await mount();
    choose("focusRingsSelect", "always");

    expect(document.body.classList.contains("a11y-focus-always")).toBe(true);
    expect(POPUP_CSS).toMatch(/body\.a11y-focus-always :focus \{/);
    // Keyboard focus is visible whatever the setting says.
    expect(POPUP_CSS).toMatch(/:focus-visible \{/);
  });

  it("remembers each choice", async () => {
    await mount();
    choose("textScaleSelect", "largest");
    choose("contrastSelect", "high");

    await mount();

    expect(select("textScaleSelect").value).toBe("largest");
    expect(document.body.classList.contains("a11y-text-largest")).toBe(true);
    expect(document.body.classList.contains("a11y-contrast")).toBe(true);
  });

  it("puts accessibility at the top of the settings, where it is found first", () => {
    const settings = POPUP_HTML.slice(POPUP_HTML.indexOf('id="settingsView"'));
    const a11y = settings.indexOf("settingsAccessibility");
    const general = settings.indexOf("settingsGeneral");
    const language = settings.indexOf("settingLanguage");

    expect(a11y).toBeGreaterThan(-1);
    expect(a11y).toBeLessThan(general);
    expect(general).toBeLessThan(language);
  });
});
