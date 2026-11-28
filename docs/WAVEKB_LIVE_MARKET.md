# WaveKB live market module

Derived from TradeX `f8532c31af5060ee4dbafcce11fef0ea8f984aeb`, using the Vela chart and real Binance USDⓈ-M public market feeds. It is intentionally not the TradeX desktop hub, sign-in app or MT5 bridge. No user keys are involved.

```sh
node --test hub/tests/wavekb-*.test.mjs
python scripts/build_web.py --wavekb --output /path/to/new/empty/preview
python -m http.server 8801 --bind 127.0.0.1 --directory /path/to/new/empty/preview
```

Open `/wavekb-market.html` in an isolated test browser. Confirm that the status says live only after real frames, that the forming candle updates in place and the next period appends, and that reconnect displays gap-fill status before returning to live.

Before release check provider connectivity/market-data permissions and build from a clean commit: add `--release --parent-origin https://wavekb.com`. Serve only that output on a separate origin, with the generated `frame-ancestors` restriction (translate `_headers` to the hosting platform if needed). Make `SOURCE.txt`, `SOURCE.zip`, `LICENSE`, `NOTICE` and the third-party notices readable. Never expose the Python desktop hub ports. Preview output is not a release artifact.
