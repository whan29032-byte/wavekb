import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { MembershipWalletSummary } from "./membership-wallet";
import { membershipPreviewCatalog } from "./membership-commerce.fixtures";
import { walletPreviewMine } from "./membership-wallet.fixtures";

afterEach(cleanup);

function renderCheckout(pending = false) {
  render(
    <MembershipWalletSummary
      mine={walletPreviewMine(true)}
      plans={membershipPreviewCatalog(true).plans}
      pending={pending}
      onRefresh={() => {}}
      onRecover={() => {}}
      onCreate={() => {}}
      onSubmit={() => {}}
    />,
  );
}

it("offers only USDT TRC20 and BEP20 as one keyboard-operable radio group", () => {
  renderCheckout();
  const networks = within(screen.getByRole("group", { name: "支付网络" })).getAllByRole("radio");
  expect(networks.map((radio) => radio.getAttribute("value"))).toEqual(["tron-usdt", "bsc-usdt"]);
  expect(networks.map((radio) => radio.getAttribute("name"))).toEqual(["membership-network", "membership-network"]);
  expect(screen.getByRole("radio", { name: /TRON.*TRC20.*USDT/ })).toBeDefined();
  expect(screen.getByRole("radio", { name: /BNB Smart Chain.*BEP20.*USDT/ })).toBeDefined();
  expect(screen.queryByText(/ERC20|USDC|银行卡|支付宝/)).toBeNull();

  networks[0].focus();
  expect(document.activeElement).toBe(networks[0]);
  fireEvent.click(networks[1]);
  expect((networks[1] as HTMLInputElement).checked).toBe(true);
});

it("disables plan, network, acknowledgement and create controls while checkout is pending", () => {
  renderCheckout(true);
  expect(screen.getAllByRole("radio").every((radio) => (radio as HTMLInputElement).disabled)).toBe(true);
  expect((screen.getByRole("checkbox", { name: /我会核对同链同币/ }) as HTMLInputElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: "生成钱包付款订单" }) as HTMLButtonElement).disabled).toBe(true);
});
