const usd = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "USD", signDisplay: "exceptZero" });
const equity = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "USD" });

export function dollars(value: string | null, signed = true) {
  const number = value?.trim() ? Number(value) : NaN;
  if (!Number.isFinite(number)) return "—";
  if (number !== 0 && Math.abs(number) < .01) return `${number < 0 ? "−" : "+"}<US$0.01`;
  return (signed ? usd : equity).format(number);
}

export function tone(value: string | number | null | undefined) {
  const number = Number(value);
  if (!Number.isFinite(number) || !number) return undefined;
  return number > 0 ? "up" : "down";
}

// Keep the RPC's decimal strings intact even above Number.MAX_SAFE_INTEGER.
export function publicAmount(value: string) {
  const match = value.trim().match(/^(-?)(\d+)(?:\.(\d*))?$/);
  if (!match) return "—";
  const integer = (match[2] || "0").replace(/^0+(?=\d)/, "");
  const fraction = (match[3] || "").padEnd(3, "0");
  const centsPerUnit = BigInt(100);
  const zero = BigInt(0);
  let cents = BigInt(integer) * centsPerUnit + BigInt(fraction.slice(0, 2));
  if (fraction[2] >= "5") cents += BigInt(1);
  if (cents === zero && /[1-9]/.test(fraction)) return `${match[1] || "+"}<0.01 USDT`;
  const units = (cents / centsPerUnit).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimals = (cents % centsPerUnit).toString().padStart(2, "0");
  const sign = match[1] && cents !== zero ? "-" : "";
  return `${sign}${units}.${decimals} USDT`;
}

export function compareAmounts(left: string, right: string) {
  const scale = Math.max(left.split(".")[1]?.length ?? 0, right.split(".")[1]?.length ?? 0);
  const asInt = (value: string) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(scale, "0"));
  };
  const difference = asInt(left) - asInt(right);
  return difference > 0 ? 1 : difference < 0 ? -1 : 0;
}
