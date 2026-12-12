import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Nameplate } from "./nameplate";

describe("Nameplate", () => {
  it("shows the exact UID in profile and compact views and never derives a premium tier from digits", () => {
    const { container, rerender, unmount } = render(<Nameplate uid={88888} style="unknown" featured />);
    const plate = container.querySelector("[data-featured]")!;
    expect(plate.getAttribute("data-nameplate")).toBe("classic");
    expect(plate.textContent).toBe("UID 88888");
    rerender(<Nameplate uid={123456} style="blackgold" compact />);
    expect(container.querySelector("[data-compact]")?.textContent).toBe("UID 123456");
    expect(container.querySelector(".identity-insignia")).toBeNull();
    unmount();
  });

  it("keeps premium styling without rendering the decorative liang glyph", () => {
    const { container } = render(<Nameplate uid={33333} style="purplegold" />);

    expect(screen.getByLabelText("UID 33333")).toBeDefined();
    expect(screen.getByText("UID 33333")).toBeDefined();
    expect(container.querySelector(".identity-liang")).toBeNull();
    expect(container.querySelector('[data-nameplate="purplegold"]')).toBeTruthy();
  });
});
