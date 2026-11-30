# Approved Market Release Implementation Plan

> Use the existing production deployment protections; verify the candidate and live chart before calling the release complete.

**Goal:** Publish the approved public catalog without requiring a linked exchange account.

**Architecture:** Ship only the dedicated chart origin. The WaveKB V1 host protocol stays compatible; the current web app, API, account permissions, and database stay untouched.

**Spec:** The approved first rollout keeps Binance USD-M and adds Deriv indices, FX and metals plus Biquote DXY. No unapproved new venue is visible or contacted. Broker data remains labeled indicative.

## Release gates

- [ ] Prove the public bundle excludes unapproved catalog rows and network origins. Keep the wider local-only preview intact.
- [ ] Build from a clean commit with matching AGPL source and verify market search, trade-review lock and attachment, and no-account chart browsing.
- [ ] Use pinned SSH via the existing main-only production environment. Stage an immutable chart directory and back up the precise existing Nginx site configuration. Require the known current chart version before activation.
- [ ] Verify the deployed marker and iframe policy; roll back the chart root on failure. Check the live widget and that the main deployment did not change.
