import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AppearanceSettings } from "./appearance-settings";
import { installBrowserStorage } from "@/test/browser-storage";
import { APPEARANCE_STORAGE_KEY } from "@/lib/appearance";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("reopens a mounted menu with the preference saved by another shell", () => {
  installBrowserStorage();
  render(<AppearanceSettings />);
  const opener = screen.getByRole("button", { name: "网站外观" });
  fireEvent.click(opener);
  fireEvent.click(within(screen.getByRole("region", { name: "网站外观设置" })).getByRole("button", { name: "深色" }));
  fireEvent.keyDown(document, { key: "Escape" });
  localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify({ mode: "light", theme: "wave" }));
  fireEvent.click(opener);
  expect(within(screen.getByRole("region", { name: "网站外观设置" })).getByRole("button", { name: "明亮" }).getAttribute("aria-pressed")).toBe("true");
});
