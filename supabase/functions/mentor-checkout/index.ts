const corsHeaders = {
  "x-wavekb-mentor-checkout": "recovery-only-v1",
  "access-control-allow-origin": Deno.env.get("SITE_ORIGIN") || "https://wavekb.com",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS"
};

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {...corsHeaders, "content-type": "application/json;charset=utf-8"}
  });
}

function env(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`missing_${name.toLowerCase()}`);
  return value;
}

async function rest(path: string, init?: RequestInit) {
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  const response = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
      "content-type": "application/json",
      ...(init?.headers || {})
    }
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.message || payload?.error || "database_request_failed");
  }
  return payload;
}

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", {headers: corsHeaders});
  if (request.method !== "POST") return json({error: "method_not_allowed"}, 405);

  try {
    const authorization = request.headers.get("authorization") || "";
    if (!authorization.startsWith("Bearer ")) {
      return json({error: "authentication_required"}, 401);
    }
    const userResponse = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, {
      headers: {
        apikey: env("SUPABASE_ANON_KEY"),
        authorization
      }
    });
    const user = await userResponse.json().catch(() => null);
    if (!userResponse.ok || !user?.id) {
      return json({error: "authentication_required"}, 401);
    }
    const profiles = await rest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=account_status,public_uid&limit=1`);
    if (!user.email_confirmed_at || profiles?.[0]?.account_status !== "active" || profiles[0].public_uid == null) {
      return json({error: "account_ineligible"}, 403);
    }

    const body = await request.json();
    const orderId = String(body.orderId || "");
    const orders = await rest(
      `mentor_orders?id=eq.${encodeURIComponent(orderId)}&select=id,buyer_id,status,payment_provider,payment_method_id,provider_order_id`
    );
    const order = orders?.[0];
    if (!order || order.buyer_id !== user.id) {
      return json({error: "order_not_found"}, 404);
    }
    if (order.status === "paid") {
      return json({error: "order_already_paid"}, 409);
    }
    if (order.status !== "pending") {
      return json({error: "order_not_payable"}, 409);
    }
    if (order.payment_method_id != null || (order.payment_provider != null && order.payment_provider !== "stripe")) {
      return json({error: "order_payment_route_invalid"}, 409);
    }

    if (order.payment_provider !== "stripe" || !/^cs_[A-Za-z0-9_]+$/.test(order.provider_order_id ?? "")) {
      return json({error: "hosted_mentor_checkout_closed"}, 409);
    }
    const stripeResponse = await fetch(`https://api.stripe.com/v1/checkout/sessions/${order.provider_order_id}`, {
      method: "GET",
      headers: { authorization: `Bearer ${env("STRIPE_SECRET_KEY")}` },
    });
    const session = await stripeResponse.json().catch(() => null);
    if (!stripeResponse.ok || session?.id !== order.provider_order_id) throw new Error("stripe_checkout_unavailable");
    if (session.status !== "open" || session.payment_status !== "unpaid" || typeof session.url !== "string" || !session.url.startsWith("https://")) {
      return json({error: "order_not_payable"}, 409);
    }
    return json({checkoutUrl: session.url, orderId: order.id});
  } catch (error) {
    const code = String(error?.message || error);
    if (code === "account_ineligible") return json({error: code}, 403);
    if (["order_not_payable", "order_payment_route_invalid"].includes(code)) return json({error: code}, 409);
    return json({error: "checkout_unavailable"}, 500);
  }
});
