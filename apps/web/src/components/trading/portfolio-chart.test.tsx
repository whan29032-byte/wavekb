import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PortfolioChart } from "./portfolio-chart";

afterEach(cleanup);
const snapshots = ["0", null, "5"].map((profit, i) => ({
  at: `2026-12-1${i}T20:00:00Z`, equity_usd: "1000", cumulative_profit_usd: profit,
}));

describe("PortfolioChart", () => {
  it("orders by time, leaves a break for missing valuations and supports keyboard inspection", async () => {
    render(<PortfolioChart series={[...snapshots].reverse()} timezone="Asia/Shanghai" />);
    const slider = screen.getByRole("slider", { name: "累计净盈利快照" });
    expect(slider.querySelectorAll("svg g")).toHaveLength(2);
    expect(slider.getAttribute("aria-valuenow")).toBe("2");
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(slider.getAttribute("aria-valuetext")).toMatch(/12.12.*04:00.*缺少估值/);
    fireEvent.keyDown(slider, { key: "Home" });
    expect(slider.getAttribute("aria-valuenow")).toBe("0");
    expect(slider.getAttribute("aria-valuetext")).toContain("0.00");
    fireEvent.click(screen.getByRole("button", { name: "回到最新" }));
    expect(slider.getAttribute("aria-valuenow")).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: "合并权益" }));
    expect(slider.getAttribute("aria-valuetext")).toContain("1,000.00");
    expect(slider.querySelectorAll("svg g")).toHaveLength(1);
    expect(slider.innerHTML).not.toMatch(/NaN|Infinity/);
    fireEvent.click(screen.getByText("快照明细"));
    const rows = within(await screen.findByRole("region", { name: "按时间查看快照" })).getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(rows[2].textContent).toContain("—");
  });

  it("keeps a single timestamp, a missing metric and a truly empty series distinct", () => {
    const { rerender } = render(<PortfolioChart series={[]} timezone="UTC" />);
    expect(screen.getByText(/暂无权益快照/)).toBeTruthy();
    rerender(<PortfolioChart series={[snapshots[1], { ...snapshots[2], at: "invalid" }]} timezone="UTC" />);
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.getByText(/没有可用估值/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "合并权益" }));
    expect(screen.getByRole("slider").getAttribute("aria-valuemax")).toBe("0");
    expect(screen.getByRole("slider").innerHTML).not.toMatch(/NaN|Infinity/);
  });
});
