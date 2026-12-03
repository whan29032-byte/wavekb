import { afterEach, expect, it, vi } from "vitest";
import { APPEARANCE_BOOTSTRAP } from "./appearance-bootstrap";
import { applyAppearance, DEFAULT_APPEARANCE, normalizeAppearance } from "./appearance";
import { installBrowserStorage } from "@/test/browser-storage";
afterEach(() => { vi.unstubAllGlobals(); document.documentElement.removeAttribute("style"); });
it.each([null, "{", '{"theme":"constructor","mode":"invalid"}'])("paints light before hydration for missing or invalid saved appearance (%j)", (raw) => {
  installBrowserStorage();
  if (raw !== null) localStorage.setItem("wavekb:appearance:v1", raw);
  Function(APPEARANCE_BOOTSTRAP)();
  expect(document.documentElement.dataset).toMatchObject({ wavekbMode: "light", wavekbTheme: DEFAULT_APPEARANCE.theme });
});
it("paints light before hydration when storage access throws", () => {
  vi.stubGlobal("localStorage", { getItem() { throw new Error("Blocked"); } });
  Function(APPEARANCE_BOOTSTRAP)();
  expect(document.documentElement.dataset.wavekbMode).toBe("light");
});
it.each(["light", "dark", "system"] as const)("preserves %s before hydration", (mode) => {
  installBrowserStorage();
  localStorage.setItem("wavekb:appearance:v1", JSON.stringify({ theme: "sakura", mode }));
  Function(APPEARANCE_BOOTSTRAP)();
  expect(document.documentElement.dataset).toMatchObject({ wavekbMode: mode, wavekbTheme: "sakura" });
});
it.each(["#000000", "#ffffff", "#557fb8", "#ff0000", "#ffff00"])("first paint matches hydrated colors for %s", (color) => {
  installBrowserStorage();
  const settings = normalizeAppearance({ theme: "custom", mode: "dark", customColor: color, reduceMotion: true });
  localStorage.setItem("wavekb:appearance:v1", JSON.stringify(settings));
  applyAppearance(settings);
  const expected = document.documentElement.getAttribute("style");
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-wavekb-reduce-motion");
  Function(APPEARANCE_BOOTSTRAP)();
  expect(document.documentElement.getAttribute("style")).toBe(expected);
  expect(document.documentElement.dataset.wavekbReduceMotion).toBe("true");
});
