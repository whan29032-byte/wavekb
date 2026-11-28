import Image from "next/image";
import { MENTOR_USDT_NETWORKS } from "@wavekb/domain";
import { walletRouteLabel, type WalletRoute, type WalletRouteId } from "@/lib/membership/wallet-types";

export function AcademyNetworkBadges({ label = "支持的 USDT 网络" }: { label?: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-3">
      {MENTOR_USDT_NETWORKS.map((network) => <li key={network} className="flex min-h-11 items-center gap-2 rounded-control border border-academy-border bg-academy-canvas/75 px-3 py-2 font-medium text-academy-text">
        <Image src={`/images/academy/usdt-${network.toLowerCase()}.svg`} alt="" width={27} height={27} />
        <span>USDT {network}</span>
      </li>)}
    </ul>
  );
}

export function AcademyPaymentRail({ routes, selectedRouteId, disabled = false, onChange }: {
  routes: WalletRoute[];
  selectedRouteId: string;
  disabled?: boolean;
  onChange: (routeId: WalletRouteId) => void;
}) {
  const choices = routes.filter((route) =>
    (route.id === "tron-usdt" || route.id === "bsc-usdt")
    && route.asset === "USDT"
    && route.enabled
    && route.recipient !== null,
  );

  return (
    <fieldset className="grid gap-3 border-t border-academy-border pt-4">
      <legend className="text-sm font-semibold text-academy-text">支付网络</legend>
      <div className="flex flex-wrap gap-3">
        {choices.map((route) => (
          <label key={route.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-academy-border bg-academy-canvas/55 px-4 py-2 text-sm text-academy-text transition-colors hover:border-academy-accent focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-academy-canvas has-[:checked]:border-academy-accent has-[:checked]:bg-primary-selected motion-reduce:transition-none has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
            <input
              type="radio"
              name="membership-network"
              value={route.id}
              checked={selectedRouteId === route.id}
              disabled={disabled}
              onChange={() => onChange(route.id)}
              className="size-4 accent-[var(--academy-accent)]"
            />
            <span>{walletRouteLabel(route)}</span>
          </label>
        ))}
      </div>
      {!choices.length ? <p role="status" className="text-sm text-academy-muted">TRC20 与 BEP20 收款网络尚未配置，不能生成付款订单。</p> : null}
    </fieldset>
  );
}
