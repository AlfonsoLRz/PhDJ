# DjResearch

Windows desktop controller for a landscape iPad. Run from a normal Windows user session. Your PC must stay awake and signed in.

## Local trial

From the deck folder in PowerShell, run `powershell -NoProfile -File scripts/start.ps1`. Open http://127.0.0.1:5180 in Edge. Leave the console open and use Ctrl+C to stop it. Stop a hidden instance with `powershell -NoProfile -File scripts/stop-local.ps1`.

- The left rail holds your apps: pinned first, then anything else that is open. Dots mark open windows and the green mark is the active one. Tap to focus an open app or start a closed one. With several windows, pick one from the menu. Hold (or right-click) for its windows, **Open another**, **Pin** and **Unpin**. Windows can deny focus or hide elevated windows.
- **+** at the bottom of the rail pins Start menu shortcuts, such as Command Prompt. Store-only apps without shortcuts may be missing. Shortcuts that share one program through arguments, such as developer prompts, always start a new window.
- The top bar has the time, your Windows desktops, the current media session and the default output volume. Tap the logo for the menu.

## Start with Windows

Run `powershell -NoProfile -File scripts/autostart.ps1 -Install` once. DjResearch then starts hidden when you sign in and restarts if it stops. It opens to the iPad only on Wi-Fi networks you have trusted. On any other network only this PC can reach it. It follows network changes within about 20 seconds.

- `-Install` trusts the Wi-Fi you are on. On another network you use, run the script with `-Trust`. `-Forget` undoes that.
- `-Remove` stops it from starting with Windows. `scripts/stop-local.ps1` stops it until the next sign-in.
- Problems are logged in `%LOCALAPPDATA%/Deck/autostart.log` and `error.log`.

## iPad on home Wi-Fi

With Deck stopped, run `powershell -NoProfile -File scripts/start.ps1 -Wifi` from this folder. Use a trusted home network. Only the local Wi-Fi IPv4 address listens on HTTPS port 5182. Requests must come from the same subnet. Restart if your address changes. Never forward these ports through your router.

Open http://127.0.0.1:5180 on the PC and tap the logo, then **Connected devices** and **Pair device**. Scan the QR in Camera. The server uses a self-signed leaf certificate in the Windows user's Personal certificate store. Compare its SHA-256 fingerprint with the PC panel before accepting a certificate exception. If you cannot verify it, use Tailscale instead. Do not install a root certificate.

Enter the PC code on the iPad within two minutes. Check the new number on both screens and approve on the PC within two minutes. Reset the code for an unexpected request. The PC can revoke all sessions. Linked browsers can launch shortcuts, read window titles and control audio. Sessions expire after 90 days. Older unexpiring sessions require pairing again. The test in tests/wifi.cjs pairs and removes a browser, so use a fresh test profile.

## iPad via Tailscale

1. Stop local Deck. Connect both devices to your own Tailscale network. Enable MagicDNS and HTTPS for Serve as needed. This requires access to the tailnet settings.
2. Run `powershell -NoProfile -File scripts/start.ps1 -Share`. This uses foreground Tailscale Serve on port 443, forwarding to loopback port 5182. Keep the console open. Do not expose port 5180 through a proxy. It trusts local access.
3. On the PC visit http://127.0.0.1:5180 and tap the logo, then **Connected devices** and **Pair device**. Scan the QR with iPad Camera and open in Safari. Optionally add to Home Screen and launch there before pairing.
4. Type the six-digit code within two minutes. Five attempts per code. Approve the matching number on the PC. Test focus, launch, playback and wake from sleep.
5. **Connected devices** also offers Revoke all devices. Ctrl+C ends the shared session. Paired browsers can read window titles, launch any catalog shortcut and control audio. Pair trusted devices only.

## Research desk

- **Edit the layout directly.** Hold any widget for half a second and keep dragging, or choose **Edit layout** in the menu. Drop on free space to move, or on another widget to swap. Pull any edge or the corner to resize. Neighbours slide away, then shrink. Widgets never overlap. **×** removes a widget, and tapping a free cell adds one there. Changes save as you go and **Undo** steps back. Pinned apps reorder by dragging in the same mode.
- Landscape and portrait keep separate layouts, stored per browser. Narrow phones show a plain list without editing.
- Tap an event note or a message to open it on the PC. Message links open the connected Google account. If Google supplies no supported direct link for an event, the day opens instead.
- The focus card drains as time passes. Tap the time to set 1–240 minutes. Saving resets the timer. The selected duration survives reloads, while a running countdown does not.
- System samples Windows every two seconds. GPU shows the busiest engine across adapters. Orange with a warning sign means 90% or more. A dash means the counter is unavailable.
- Tap the weather card to choose a city. City searches and selected coordinates go to [Open-Meteo](https://open-meteo.com/). Forecasts refresh every 15 minutes.
- The menu also silences mail banners on this device, asks the browser to keep the screen awake while the page is visible, and sets a background saved in this browser.
- **Connected devices** on the PC lists paired browsers. Match a device ID in the remote browser's menu before removing it. Closing the page makes it appear offline after disconnect. Several tabs using the same cookie share one entry.

After upgrading, tap **Update DjResearch** or refresh Safari.

### Connect Gmail and Google Calendar

This step is optional. Only connect if every paired device may see inbox headers and event titles. Revoke unknown devices from the PC pairing panel first. You can use both launch buttons without connecting.

1. On the PC, create or select a [Google Cloud project](https://console.cloud.google.com/projectcreate). Enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) and [Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) in that project.
2. Set up [Google Auth Platform](https://console.cloud.google.com/auth/overview) with your app name and email. If using External testing, add your own Google address under Audience → Test users. Under Data Access include only the following Google scopes for Deck.
   - `https://www.googleapis.com/auth/gmail.metadata`
   - `https://www.googleapis.com/auth/calendar.events.readonly`
3. Under [Clients](https://console.cloud.google.com/auth/clients) create an OAuth client of type **Desktop app**. Download its JSON. Keep this file private and outside the project. A managed university account may require administrator approval.
4. Visit [Deck on the PC](http://127.0.0.1:5180/), tap the logo, open **Gmail and Calendar** and select that file under **Google client JSON**. Check the account and approve both permissions in Google's browser window. The iPad uses Deck's existing pairing. It never needs the JSON file.
5. Deck checks the eight latest inbox messages and up to six ongoing/upcoming primary-calendar events about once a minute. Small widgets show fewer. Mail notifications are quiet in-page banners while visible. Bursts may skip older messages. The first successful load sets the baseline. The Gmail and Calendar buttons open the browser's default Google account, which may differ from the connected account.

Deck only requests From and Subject headers, arrival time, label IDs for unread status, message and conversation IDs for links, and the account address, plus event titles and start times. Google's read-only calendar permission is broader than those fields. The companion keeps previews in memory and protects OAuth credentials under the current Windows user with DPAPI. Use **Disconnect Google** in that same menu on the PC to remove saved credentials and [Google account connections](https://myaccount.google.com/connections) to revoke the grant. If a browser is offline, close it to clear previously displayed information.

## Development

Requires Windows 10 2004 or later, Node 22.17+ and .NET 10 SDK (local .sdk preferred). Run the startup script with -Build to reinstall npm dependencies, type check and rebuild both layers. Settings and hashed pairing tokens are stored in %LOCALAPPDATA%/Deck/settings.json. No cloud storage.

The dashboard targets Safari 13.4 and later, because it runs on old iPads. Avoid container units, `:has()`, `dvh` and flex `gap`. Widgets get their size in px as `--w` and `--h`.

| Folder in frontend/src | Contents |
|---|---|
| `board/` | Grid rules without UI (`grid.ts`), gestures (`Board.tsx`) and storage (`useLayout.ts`) |
| `widgets/` | One file per widget. `index.ts` lists sizes and the default layouts |
| `shell/` | Top bar, app rail, menu, dialogs and pairing |
| `hooks/` | Connection, Google previews, wake lock and update check |

Tests that use a fake companion and never touch the PC. They need Edge and the Playwright WebKit build:

- `node --experimental-strip-types --test tests/grid.test.ts` for the layout rules.
- `node tests/layout.cjs` for gestures, apps, links and sizes on several screens.
- `node tests/research.cjs` for banners, weather, background and pairing screens.

Set `DECK_UI` to test a build in another folder. The rest act on a running Deck and the real PC:

- `node tests/smoke.cjs` toggles the first listed app twice. Set DECK_AUDIO_TEST=1 for a one-point volume round trip.
- `node tests/desktops.cjs` switches desktops and returns. `node tests/focus.cjs` opens two test windows.
- `node tests/pair.cjs` needs a disposable settings profile and the backend started directly with DECK_HOST=deck.test and no proxy. It revokes all devices in that profile.
