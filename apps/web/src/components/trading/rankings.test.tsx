import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { publicRows } from "./desk.fixtures";
import { TradingRankings } from "./rankings";
import { compareAmounts, publicAmount } from "./amounts";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
afterEach(() => { cleanup(); refresh.mockClear(); });

describe("TradingRankings", () => {
  it("sorts without changing ranks and filters by public UID or name", () => {
    render(<TradingRankings rows={publicRows} viewerUid={28015} />);
    const table = within(screen.getByRole("table", { name: "公开收益排名" }));
    const first = () => table.getAllByRole("rowheader")[0].closest("tr")!;
    expect(first().dataset.self).toBe("true");
    fireEvent.click(table.getByRole("button", { name: "当前权益" }));
    expect(first().textContent).toContain("03");
    expect(first().querySelector("a")?.getAttribute("href")).toBe("/member/30893");
    fireEvent.click(table.getByRole("button", { name: "当前权益" }));
    expect(first().textContent).toContain("纸上波浪");
    const input = screen.getByRole("searchbox");
    fireEvent.change(input, { target: { value: " 听潮 " } });
    expect(table.getAllByRole("rowheader")).toHaveLength(1);
    expect(first().textContent).toContain("听潮手记");
    fireEvent.change(input, { target: { value: "28015" } });
    expect(first().textContent).toContain("林舟");
    fireEvent.click(screen.getByLabelText("清空搜索"));
    expect(document.activeElement).toBe(input);
    expect(table.getAllByRole("rowheader")).toHaveLength(publicRows.length);
  });

  it("compares only against a manual refresh, including previously hidden rows", () => {
    const { rerender } = render(<TradingRankings rows={publicRows.slice(0, 3)} />);
    expect(screen.queryByText(/与刷新前对比/)).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "听潮" } });
    fireEvent.click(screen.getByRole("button", { name: "刷新榜单" }));
    expect(refresh).toHaveBeenCalledOnce();
    rerender(<TradingRankings rows={[{ ...publicRows[1], rank_no: 1 }, { ...publicRows[0], rank_no: 2 }, { ...publicRows[4], rank_no: 3 }]} />);
    expect(screen.getByLabelText("较刷新前上升1名")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("清空搜索"));
    expect(screen.getByLabelText("较刷新前下降1名")).toBeTruthy();
    expect(screen.getByLabelText("上次未上榜")).toBeTruthy();
  });

  it("distinguishes unavailable, empty and missing amounts, sorting missing values last both ways", () => {
    const { rerender } = render(<TradingRankings rows={null} />);
    expect(screen.getByRole("alert").textContent).toContain("无法读取榜单");
    rerender(<TradingRankings rows={[]} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(/暂时没有已公开/)).toBeTruthy();
    rerender(<TradingRankings rows={[{ ...publicRows[0], current_equity_usdt: "" }, publicRows[1]]} />);
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByRole("button", { name: "当前权益" }));
      expect(screen.getAllByRole("rowheader")[1].textContent).toContain("林舟");
    }
    expect(publicAmount("")).toBe("—");
    expect(publicAmount("9007199254740993.995")).toBe("9,007,199,254,740,994.00 USDT");
    expect(publicAmount("-0.00001")).toBe("-<0.01 USDT");
    expect(compareAmounts("-9007199254740993.02", "-9007199254740993.011")).toBe(-1);
  });
});
