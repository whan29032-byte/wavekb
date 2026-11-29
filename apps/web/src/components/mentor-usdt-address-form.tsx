"use client";

import { useId, useState, type FormEvent } from "react";
import { MENTOR_USDT_NETWORKS, isActiveMentorUsdtMethod, type MentorPaymentMethod, type MentorUsdtAddressInput, type MentorUsdtNetwork, type MentorUsdtPaymentMethod } from "@wavekb/domain";
import { Button, Field, FieldMessage, Input, Label } from "@wavekb/ui";

type SaveAddress = (input: MentorUsdtAddressInput) => Promise<MentorUsdtPaymentMethod | null>;

export function MentorUsdtAddressForms({ mentorId, methods, saveAddress }: {
  mentorId: string;
  methods: MentorPaymentMethod[];
  saveAddress: SaveAddress;
}) {
  const activeMethods = methods.filter(isActiveMentorUsdtMethod);
  return MENTOR_USDT_NETWORKS.map((network) => (
    <MentorUsdtAddressForm key={network} mentorId={mentorId} network={network}
      initialMethod={activeMethods.find((method) => method.network === network)} saveAddress={saveAddress} />
  ));
}

function MentorUsdtAddressForm({ mentorId, network, initialMethod, saveAddress }: {
  mentorId: string;
  network: MentorUsdtNetwork;
  initialMethod?: MentorUsdtPaymentMethod;
  saveAddress: SaveAddress;
}) {
  const inputId = useId();
  const [method, setMethod] = useState(initialMethod ?? null);
  const [address, setAddress] = useState(initialMethod?.account_value ?? "");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function save(nextAddress: string | null) {
    if (pending) return;
    setPending(true);
    setStatus("");
    setError("");
    try {
      const updated = await saveAddress({ mentorId, network, address: nextAddress, expectedMethodId: method?.id ?? null });
      setMethod(updated);
      setAddress(updated?.account_value ?? "");
      setStatus(updated ? `${network} 地址已保存。` : `${network} 收款已停用。`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "无法确认收款地址，请刷新后核对。");
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(address);
  }

  return (
    <form onSubmit={submit} className="grid min-w-0 gap-3 rounded-xl border bg-surface p-4">
      <Field>
        <Label htmlFor={inputId}>USDT {network} 收款地址</Label>
        <Input id={inputId} value={address} onChange={(event) => setAddress(event.target.value)} required disabled={pending}
          autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={Boolean(error)}
          aria-describedby={`${inputId}-help${error ? ` ${inputId}-error` : ""}`} />
        <p id={`${inputId}-help`} className="text-xs leading-5 text-muted-foreground">
          {network === "TRC20" ? "TRON 网络，使用 T 开头的地址。" : "BNB Smart Chain 网络，使用 0x 开头的地址。"}
        </p>
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="small" className="min-h-11" disabled={pending || !address.trim() || address === method?.account_value}>
          {pending ? "正在保存…" : `保存 ${network} 地址`}
        </Button>
        {method ? <Button type="button" size="small" variant="secondary" className="min-h-11" disabled={pending}
          onClick={() => void save(null)}>停用 {network} 收款</Button> : null}
      </div>
      {error ? <FieldMessage id={`${inputId}-error`} role="alert">{error}</FieldMessage> : null}
      {status ? <p role="status" className="text-sm text-muted-foreground">{status}</p> : null}
    </form>
  );
}
