# expo-go-server

Runs the app on an iPhone through [Expo Go](https://expo.dev/go), without a native build or a
Metro dev server. It serves an exported bundle over the
[Expo Updates protocol](https://docs.expo.dev/technical-specs/expo-updates-1/) on your LAN.

## Requirements

- Node.js and pnpm (to export the bundle), Go (to run the server)
- An Expo Go on the iPhone that supports the app's Expo SDK (see `sdkVersion` in
  `pnpm exec expo config`). The App Store version supports only the newest SDK.
- The iPhone and this machine on the same network

## Use

From the repository root:

```sh
pnpm export:expo-go   # writes the bundle to dist-expo-go/<time>/
pnpm serve:expo-go    # serves it on port 8095 and prints an exp:// URL and a QR code
```

Scan the QR code with the iPhone camera, or enter the `exp://` URL in Expo Go.
Allow the port through the OS firewall on private networks if the phone cannot connect.

To update the app, run `pnpm export:expo-go` again. The server picks up the new export without a
restart, and Expo Go downloads it the next time it opens the app on the same network.

## Notes

- Plain HTTP, meant for a home LAN. The bundle is built from this repository and holds no
  secrets; the app talks to the API over HTTPS as usual. Do not forward the port to the internet.
- The bundle is plain JavaScript (`--no-bytecode`): Expo Go loads Hermes bytecode only from
  EAS Update.
- A request from an Expo Go for another SDK gets a 404 rather than a bundle it cannot run.
- Gmail sign-in in Expo Go goes through `oauth-relay/gmail-relay.html`, which must be served at
  the URL in `GOOGLE_EXPO_GO_RELAY_URI` (`constants/googleConfig.ts`) and registered as a
  redirect URI of the web OAuth client.

Ported from Ree-local's `internal/expoupdates` (same author, BSD 2-Clause).
