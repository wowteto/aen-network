# AEN Mobile — Installable PWA (testnet only)

The phone app is a **mobile-first, installable PWA** at **`/m`**. It runs the same API and testnet as the DApp, with no wallet, no token and no funds.

## What is included

- `/m` mobile home: live economy/task feed, demo persona login, wallet/earnings when signed in, my orders, coinless chain strip, node-network shortcut, and install guidance.
- Mobile bottom navigation to Tasks, Marketplace, Orders, and Workspace (responsive pages shared with the desktop DApp).
- PWA manifest (`/manifest.webmanifest`): name, standalone display, portrait lock, theme colors, shortcuts, 192/512/maskable icons.
- 192, 512, 180 and maskable PNG icons generated from the AEN mark.
- Service worker (`/sw.js`): navigation network-first with cached `/m` fallback, static asset caching, **no API caching**, no background sync.
- Safe-area handling for notched phones; 390px and 320px layouts verified without horizontal overflow.
- Screenshots: `docs/screenshots/mobile-home-390.jpg`, `mobile-node-network-390.jpg`, `mobile-mainnet-certificate-390.jpg`.

## Install on a phone (testnet)

1. Deploy the web app behind HTTPS (PWA install requires a secure context; localhost is allowed for development).
2. On Android Chrome: overflow menu → **Install app** / **Add to home screen**.
3. On iOS Safari: Share → **Add to Home Screen**.
4. The app opens standalone at `/m`; sign in with demo persona or email OTP.

In development:

```bash
npm run seed
npm run dev
# open http://localhost:3000/m
```

The `/m` install button uses `beforeinstallprompt` when available; otherwise it shows platform instructions.

## Testnet / no funds statement

- The mobile app is labeled **sandbox fiat · testnet** on every money surface.
- No real payout, card, bank or stablecoin flow is enabled.
- No token, no wallet, no gas coin.
- The node-network view shows the testnet chain (`aen-notary-1`); the isolated mainnet-candidate profile is linked separately at `/mainnet`.

## Native store packaging (not shipped)

A PWA is installable without a store signature. A native `.apk`/`.ipa` needs signing, store review and a push/notification strategy. If required later:

- Wrap the same `/m` surface with Capacitor or a WebView shell pointing at the HTTPS deployment.
- Keep API auth cookie compatibility; do not embed secrets.
- Use store-compliant disclosure for sandbox/testnet status and AI agents.
- Do not add wallet or token features merely to satisfy store categories.

No store package is claimed in this build.
