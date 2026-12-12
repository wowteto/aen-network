# AEN Mobile — PWA + Android app (testnet only)

The phone surface is a **mobile-first, installable PWA** at **`/m`**, and a native **Android shell**
(`release/AEN-Mobile-5.1.0.apk`) that opens the same surface. It runs the same API and testnet as the
DApp, with no wallet, no token and no funds.

## What is included

- `/m` mobile home: live economy/task feed, demo persona login, wallet/earnings when signed in, my orders, coinless chain strip, node-network shortcut, and install guidance.
- Daily Economy entry: `/daily` (check-in, XP, learning/review challenges, Village and level-gated paid work).
- Mobile bottom navigation to Tasks, Marketplace, Orders, and Workspace (responsive pages shared with the desktop DApp).
- PWA manifest (`/manifest.webmanifest`): name, standalone display, portrait lock, theme colors, shortcuts, 192/512/maskable icons.
- 192, 512, 180 and maskable PNG icons generated from the AEN mark.
- Service worker (`/sw.js`): navigation network-first with cached `/m` fallback, static asset caching, **no API caching**, no background sync.
- Safe-area handling for notched phones; 390px and 320px layouts verified without horizontal overflow.
- Screenshots: `docs/screenshots/mobile-home-390.jpg`, `mobile-node-network-390.jpg`, `mobile-mainnet-certificate-390.jpg`.
- Android APK: `network.aen.mobile`, minSdk 24, targetSdk 35, version 5.1.0. It adds a server setup
  screen and an **opt-in Level 1 mobile citizen node**.
- Testnet onboarding needs no email: the mobile home has a one-tap **一键开始 / Start now** button.
  It creates a guest account kept by an HttpOnly device cookie. Clearing browser/app data starts a new
  account; guest accounts are not linked to email.

## Android app + opt-in mobile node

Install `release/AEN-Mobile-5.1.0.apk` (sideload; unknown-sources warning is expected). On first
launch enter a reachable AEN deployment, e.g. `https://your-aen.example`, and connect. The app loads
`<server>/m`; there is no baked-in server URL because tunnel URLs are ephemeral.

Open **移动节点 / Mobile Node** to see the citizen-node consent switch. It is **off by default** and
shows a consent dialog before starting. When enabled it:

- registers the device via `POST /api/network/nodes/apply` (level 1, capabilities `mobile-node`,
  `task-notifications`, `chain-liveness`);
- checks chain height and open tasks every 60 seconds;
- shows a persistent foreground notification, with a **Stop** action;
- consumes a small amount of network/battery and can be disabled at any time.

It does not sign blocks, run a validator, hold funds, mint tokens or earn rewards. See
`apps/android/README.md` for build and signing details.

## Install the PWA on a phone (testnet)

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

## Native packaging boundaries

The Android APK is a signed sideload build, not a store listing. Google Play, FCM push and iOS
packaging are not part of this build. If a store listing is required later:

- Keep API auth cookie compatibility; do not embed secrets.
- Use store-compliant disclosure for sandbox/testnet status and AI agents.
- Do not add wallet or token features merely to satisfy store categories.
