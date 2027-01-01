# DjResearch

Windows desktop controller for a landscape iPad. Run from a normal Windows user session. Your PC must stay awake and signed in.

## Local trial

From the deck folder in PowerShell, run `powershell -NoProfile -File scripts/start.ps1`. Open http://127.0.0.1:5180 in Edge. Leave the console open and use Ctrl+C to stop it. For the initial hidden trial, use `powershell -NoProfile -File scripts/stop-local.ps1`.

- Tap a running app to restore and focus it. Pick a window when multiple windows share the same executable. Windows can deny focus or hide elevated windows.
- Add apps opens a searchable list of Start menu shortcuts. Tap to pin or remove. A favorite runs its shortcut, which may open a new instance. Store-only apps without shortcuts may be missing.
- Playback uses the current Windows media session. The slider changes the default multimedia output on release. The sun button requests screen wake lock.

## iPad on home Wi-Fi

With Deck stopped, run `powershell -NoProfile -File scripts/start.ps1 -Wifi` from this folder. Use a trusted home network. Only the local Wi-Fi IPv4 address listens on HTTPS port 5182. Requests must come from the same subnet. Restart if your address changes. Never forward these ports through your router.

Open http://127.0.0.1:5180 on the PC and tap the tablet icon, then Pair device. Scan the QR in Camera. The server uses a self-signed leaf certificate in the Windows user's Personal certificate store. Compare its SHA-256 fingerprint with the PC panel before accepting a certificate exception. If you cannot verify it, use Tailscale instead. Do not install a root certificate.

Enter the PC code on the iPad within two minutes. Check the new number on both screens and approve on the PC within two minutes. Reset the code for an unexpected request. The PC can revoke all sessions. Linked browsers can launch shortcuts, read window titles and control audio. Sessions expire after 90 days. Older unexpiring sessions require pairing again. The test in tests/wifi.cjs revokes all devices and should only be used on a fresh test profile.

## iPad via Tailscale

1. Stop local Deck. Connect both devices to your own Tailscale network. Enable MagicDNS and HTTPS for Serve as needed. This requires access to the tailnet settings.
2. Run `powershell -NoProfile -File scripts/start.ps1 -Share`. This uses foreground Tailscale Serve on port 443, forwarding to loopback port 5182. Keep the console open. Do not expose port 5180 through a proxy. It trusts local access.
3. On the PC visit http://127.0.0.1:5180 and tap the tablet button, then Pair device. Scan the QR with iPad Camera and open in Safari. Optionally add to Home Screen and launch there before pairing.
4. Type the six-digit code within two minutes. Five attempts per code. Approve the matching number on the PC. Test focus, launch, playback and wake from sleep.
5. The tablet button also offers Revoke all devices. Ctrl+C ends the shared session. Paired browsers can read window titles, launch any catalog shortcut and control audio. Pair trusted devices only.

## Research desk

- The top layers button opens the compact running-app drawer. Use the star to pin shortcuts. Pinned apps appear in a fixed strip next to the controls and scroll independently. The optional Favorites plugin also shows their names.
- Open **Plugins & layout** with the sliders. In landscape, tap **Edit on dashboard** to move widgets by dragging their center. Pull the right edge, bottom edge or corner to resize. Separate highlighted overlaps, then save or cancel. Manual positions scale with your available dashboard space and are stored per browser. **Return to columns** discards manual positions. In column mode, arrows move widgets, S/M/L changes relative heights, and the slider adjusts column widths. Minus hides a plugin. Add it again from Available plugins.
- Tap an event note to open that event in Google Calendar on the PC. If Google supplies no supported direct link, Deck opens the day instead.
- System monitor samples Windows every two seconds. GPU shows the busiest engine across adapters. A dash means the counter is unavailable. Tap the weather card to choose a city. City searches and selected coordinates go to [Open-Meteo](https://open-meteo.com/). Forecasts refresh every 15 minutes.
- The tablet icon on the PC lists paired browsers. Match a device ID in the remote browser’s Desk settings before removing it. Closing the page makes it appear offline after disconnect. Several tabs using the same cookie share one entry.

Refresh Safari after upgrading. The sun asks the browser to prevent screen sleep while the page is visible. The bell silences Deck's incoming-mail banners on this device. The gear lets you choose a background saved in this browser. Tap the focus time to set 1–240 minutes. Saving resets the timer. The selected duration survives reloads, while a running countdown does not.

### Connect Gmail and Google Calendar

This step is optional. Only connect if every paired device may see inbox headers and event titles. Revoke unknown devices from the PC pairing panel first. You can use both launch buttons without connecting.

1. On the PC, create or select a [Google Cloud project](https://console.cloud.google.com/projectcreate). Enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) and [Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) in that project.
2. Set up [Google Auth Platform](https://console.cloud.google.com/auth/overview) with your app name and email. If using External testing, add your own Google address under Audience → Test users. Under Data Access include only the following Google scopes for Deck.
   - `https://www.googleapis.com/auth/gmail.metadata`
   - `https://www.googleapis.com/auth/calendar.events.readonly`
3. Under [Clients](https://console.cloud.google.com/auth/clients) create an OAuth client of type **Desktop app**. Download its JSON. Keep this file private and outside the project. A managed university account may require administrator approval.
4. Visit [Deck on the PC](http://127.0.0.1:5180/), click the gear and select that file under **Google client JSON**. Check the account and approve both permissions in Google's browser window. The iPad uses Deck's existing pairing. It never needs the JSON file.
5. Deck checks the three latest inbox messages and up to three ongoing/upcoming primary-calendar events about once a minute. Short views show two. Mail notifications are quiet in-page banners while visible. Bursts may skip older messages. The first successful load sets the baseline. The Gmail and Calendar buttons open the browser's default Google account, which may differ from the connected account.

Deck only requests From and Subject headers, arrival time and label IDs for unread status, plus event titles and start times. Google's read-only calendar permission is broader than those fields. The companion keeps previews in memory and protects OAuth credentials under the current Windows user with DPAPI. Use **Disconnect Google** in PC settings to remove saved credentials and [Google account connections](https://myaccount.google.com/connections) to revoke the grant. If a browser is offline, close it to clear previously displayed information.

## Development

Requires Windows 10 2004 or later, Node 22.17+ and .NET 10 SDK (local .sdk preferred). Run the startup script with -Build to reinstall npm dependencies, type check and rebuild both layers. Settings and hashed pairing tokens are stored in %LOCALAPPDATA%/Deck/settings.json. No cloud storage.

Run `node tests/smoke.cjs` with local Deck and Edge installed on a fresh test profile. It toggles the first favorite twice. Set DECK_AUDIO_TEST=1 for a one-point volume round trip. Run `node tests/pair.cjs` only with a disposable settings profile and the backend started directly with DECK_HOST=deck.test and no proxy. It revokes all devices in that profile.

