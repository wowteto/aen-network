# AEN Mobile (Android, testnet/candidate)

Native Android shell for the AEN mobile surface plus an **opt-in Level 1 mobile citizen node**.
It contains no wallet, no token, no gas coin and no custody. It is a testnet/candidate client, not a
store-published production app.

Artifact: `release/AEN-Mobile-5.1.0.apk` (also attached to the GitHub release).
Package: `network.aen.mobile` · minSdk 24 (Android 7) · targetSdk 35 · version 5.1.0.

## What is in the app

- WebView shell that opens `<server>/m` (the mobile PWA surface) with back navigation.
- Server setup screen: the operator enters any reachable AEN deployment, e.g.
  `https://your-aen.example`. There is no baked-in server URL, because tunnel URLs are ephemeral.
- Menu: **移动节点 / Mobile Node**, **更改服务器**, **刷新**.
- A **Level 1 Citizen Node** foreground service, disabled by default.

## Mobile citizen node (user consent required)

Open the **移动节点** screen, check/enter the server, then turn the switch on. An explicit consent
dialog explains what will happen before anything starts. The node:

1. registers the device once via `POST /api/network/nodes/apply` (level 1, capabilities
   `mobile-node`, `task-notifications`, `chain-liveness`);
2. polls `/api/chain/stats` and the open-task count every 60 seconds;
3. shows a persistent, low-priority notification with height and open tasks;
4. can be stopped from the switch or the notification action.

It does **not** sign blocks, run a validator, hold funds, mint tokens or earn rewards. It uses a
small amount of network and battery. The pairing of consent + a visible foreground notification is
deliberate: Android does not allow a silent background node.

Server requirements: the deployment must expose the AEN API at the same origin as the web app
(`/api/...`), and `POST /api/network/nodes/apply` must be reachable. On the public tunnel profile the
demo `ops` admin persona is blocked.

## Install (sideload)

1. Copy `AEN-Mobile-5.1.0.apk` to the phone.
2. Allow installs from the file manager/browser used to open it (Android will show a warning because
   the app is not distributed through Play).
3. Open **AEN**, enter the deployment URL, tap **连接**.
4. Optional: open **移动节点**, read the consent dialog, then **同意并开启**.

The release APK is signed with the project's AEN Mobile key (certificate SHA-256
`33f046de9c567f5e1f7927fbf0ffe531f823591ef853ac523593d588974f74a2`). The signing keystore is not
committed to the repository.

## Build from source

Requirements: JDK 17 and Android SDK platform 35 + build-tools 35.0.0. Set `ANDROID_HOME` or create
`apps/android/local.properties` with `sdk.dir=...`.

```bash
cd apps/android
./gradlew :app:assembleRelease
# app/build/outputs/apk/release/app-release.apk
```

Optional default server at build time:

```bash
./gradlew :app:assembleRelease -PAEN_DEFAULT_URL=https://your-aen.example
```

For a signed release, create `apps/android/keystore.properties` (gitignored):

```properties
storeFile=../../release/aen-release.keystore
storePassword=...
keyAlias=aen
keyPassword=...
```

Without that file the release build falls back to the Android debug key, which is fine for local QA
but not for distributing updates.

## Boundaries

- Testnet/candidate only: every money surface is sandbox fiat; no production settlement.
- No token, no mining, no staking reward, no guaranteed income.
- The mobile node is level 1 (registration, liveness, task notifications), not consensus.
- Google Play, push notifications through FCM, and iOS packaging are not part of this build.
