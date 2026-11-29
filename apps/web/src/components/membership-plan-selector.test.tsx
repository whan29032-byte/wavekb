import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MembershipWalletSummary } from "./membership-wallet";
import { membershipPreviewCatalog } from "./membership-commerce.fixtures";
import { walletPreviewMine } from "./membership-wallet.fixtures";

afterEach(cleanup);

function renderCheckout(onCreate = vi.fn()) {
  render(
    <MembershipWalletSummary
      mine={walletPreviewMine(true)}
      plans={membershipPreviewCatalog(true).plans}
      onRefresh={() => {}}
      onRecover={() => {}}
      onCreate={onCreate}
      onSubmit={() => {}}
    />,
  );
  return onCreate;
}

it("offers the two published annual plans as image-backed native radios", () => {
  renderCheckout();

  const vip = screen.getByRole("radio", { name: /VIP 会员.*52 USDT \/ 年/ });
  const svip = screen.getByRole("radio", { name: /SVIP 会员.*188 USDT \/ 年/ });
  expect(vip.getAttribute("name")).toBe("membership-plan");
  expect(svip.getAttribute("name")).toBe("membership-plan");
  expect(vip.getAttribute("value")).toBe("00000000-0000-4000-8000-000000000003");
  expect(svip.getAttribute("value")).toBe("00000000-0000-4000-8000-000000000004");
  expect(screen.getByRole("img", { name: "VIP 会员方案插图" })).toBeDefined();
  expect(screen.getByRole("img", { name: "SVIP 会员方案插图" })).toBeDefined();
  expect(screen.getByText("AI 每日 50 次 · 导师服务 9 折")).toBeDefined();
  expect(screen.getByText("AI 每日 200 次 · 导师服务 8 折")).toBeDefined();
  expect(screen.queryByText(/月度/)).toBeNull();
  expect(screen.queryByRole("checkbox", { name: /自动续费/ })).toBeNull();
});

it("uses native radio focus and submits the selected server-derived plan and price", () => {
  const onCreate = renderCheckout();
  const svip = screen.getByRole("radio", { name: /SVIP 会员.*188 USDT \/ 年/ });
  svip.focus();
  expect(document.activeElement).toBe(svip);
  fireEvent.click(svip);
  fireEvent.click(screen.getByRole("radio", { name: /BNB Smart Chain.*BEP20/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: /我会核对同链同币/ }));
  fireEvent.click(screen.getByRole("button", { name: "生成钱包付款订单" }));

  const selected = membershipPreviewCatalog(true).plans[1];
  expect(onCreate).toHaveBeenCalledWith(selected, selected.prices[0], "bsc-usdt");
});
