<p align="center"><img src="docs/logo.svg" width="120" alt=""></p>
<h1 align="center">PhDJ</h1>
<p align="center"><b>Your research mixing desk 😎</b></p>
<p align="center">Apps, desktops, music, mail and tasks of your Windows PC, all on that old iPad you had in a drawer.</p>

![The dashboard on an iPad](docs/dashboard.png)

It is a web page served by your own PC. The iPad needs no app, and there is no account or cloud service behind it. It works from Safari 13.4, so tablets that no longer get updates are welcome.

- 🚀 **Apps.** Pin what you use. Tap to bring an open app to the front or to start a closed one. *Overleaf is always one tap away, and so is the regret.*
- 🎚️ **Desktops, music and volume** in the top bar. *Drop the bass, not the baseline.* It also shows whether the sound comes out of your headphones or your speakers, *before the whole lab finds out what you listen to.*
- 📬 **Gmail**, read-only. Tap a message to open it on the PC. *See "We regret to inform you" in real time, from the comfort of your own desk.*
- 📌 **Google Calendar**, read-only, as sticky notes. *Every meeting that could have been an email, now in three colours.*
- ✅ **Tasks.** Write them on the PC and tick them off on the iPad. A ticked task goes away after half an hour, unless you untick it. *That is how long it takes to remember that "final version" was not the final version.*
- 🍅 **Focus timer.** 25 minutes of deep work, or 240 if the deadline is tonight. It can be paused. *The deadline cannot.*
- 🌦️ **Weather.** *Finally know whether it will pour when you leave after your 12-hour day. Windows in the lab are for people with tenure.*
- 📈 **CPU, GPU and memory use.** Check that your experiment is still running, or that it never was. *At least somebody here is working at 100%.*
- 🕐 **Clock.** For telling the time, *and for wondering where your thirties went.*
- 🧩 **Your layout.** Hold a widget and drag it. Pull an edge to resize. *The only layout you will change today without breaking the references.*
- 🔒 **Locks with Windows.** While the PC is locked, the iPad gets no data and its buttons do nothing. *Your secrets are safe, including how many browser tabs you have open.*

| Edit by hand | Locked with the PC |
|---|---|
| ![Dragging a widget](docs/edit.png) | ![The lock screen](docs/lock.png) |

Curious about the inside? Read [Cómo funciona](docs/COMO-FUNCIONA.md) (in Spanish).

<a id="set-up-a-pc"></a>

## 🔥 Setup: abandon all hope, ye who clone here

Dante went through nine circles of hell. He did not have to touch PowerShell, so you get away with seven. Bring Windows 10 version 2004 or later, water, and something to hold on to.

<sub>Between us: it takes about ten minutes, and the worst circle is optional. Do not tell anyone.</sub>

1. **Limbo: install the tools.** Here wander the souls who clicked Next without reading. You need [Git](https://git-scm.com/download/win), the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) and [Node.js](https://nodejs.org/) 22.17 or later. Open a new PowerShell window afterwards.

2. **The Gatekeeper: allow local scripts.** Windows does not trust you. Frankly, it has a point. Skip this if you have done it before. It only affects your user:

   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```

3. **Gluttony: get the code and start it.** `npm` will now devour a small part of the internet. The first start builds everything and takes a few minutes. Do not look it in the eye.

   ```powershell
   git clone https://github.com/AlfonsoLRz/PhDJ.git
   cd PhDJ
   powershell -NoProfile -File scripts/start.ps1
   ```

4. **False Hope: open http://127.0.0.1:5180** on the PC. It works, and for a moment you believe it is over. You should see the dashboard with your own apps. Press Ctrl+C in PowerShell to stop it.

5. **Heresy: choose how the iPad connects.** Two roads, and each believes the other is wrong.

   | | Use it when |
   |---|---|
   | [Wi-Fi](#connect-over-wi-fi) | The PC and the iPad share a Wi-Fi network you trust, such as the one at home |
   | [Tailscale](#connect-over-tailscale) | The PC uses a cable, or the network is shared with other people, such as a university or an office |

6. **The Ritual: pair the iPad.** Two devices, two numbers, two minutes. No goats required. See [Pair a device](#pair-a-device).

7. **The Abyss** (optional): [start with Windows](#start-with-windows), [add a desktop icon](#desktop-icon) and, for those who feel nothing any more, [enter the Google Cloud console](#connect-gmail-and-google-calendar).

You made it. The sky looks different now, and there is a tablet under it that changes your music.

Each PC keeps its own pairings, pinned apps and tasks. Nothing is copied from one to another, so repeat these steps on every PC. The iPad also keeps a separate layout for each one.

### Connect over Wi-Fi

```powershell
powershell -NoProfile -File scripts/start.ps1 -Wifi
```

- If Windows Firewall asks, allow access. On a managed PC this may need an administrator.
- The dashboard listens on the Wi-Fi address of the PC, on port 5182, and only answers devices of the same network. Never forward that port in your router.
- The certificate is made by your own PC, so Safari warns about it the first time. Compare the SHA-256 fingerprint with the one the PC shows while pairing before you accept. Do not install a root certificate.
- The address changes if the router gives the PC another IP. The iPad then needs the new address and a new pairing. Reserving the address in the router avoids this.

### Connect over Tailscale

[Tailscale](https://tailscale.com/download) creates a private network between your own devices, wherever they are, with a certificate Safari already trusts. Check that your workplace allows it.

1. Install it on the PC and on the iPad, and sign in to the same account on both.
2. In its admin console, turn on **MagicDNS** and **HTTPS Certificates**.
3. With PhDJ stopped, run this and keep the window open:

   ```powershell
   powershell -NoProfile -File scripts/start.ps1 -Share
   ```

This mode is started by hand. [Start with Windows](#start-with-windows) only covers Wi-Fi.

### Pair a device

1. On the PC, open http://127.0.0.1:5180, tap the logo, then **Connected devices** and **Pair device**.
2. Scan the QR code with the iPad camera and open it in Safari.
3. Type the six digits on the iPad within two minutes.
4. The iPad shows another number. If the PC shows the same one, approve it.

A pairing lasts 90 days. Remove a device at any time from **Connected devices**.

> **The iPad asks to pair every time?** It is probably in a private tab, which forgets everything when it closes. Open the page in a normal tab and pair once more. A page added to the Home Screen counts as a separate browser, so it needs its own pairing.

### Keep the iPad awake

No app needed. In the iPad settings open **Display & Brightness**, then **Auto-Lock**, and choose **Never**. Leave it plugged in and lower the brightness. If the option is greyed out, turn off Low Power Mode.

The dashboard menu also has **Keep screen awake**, which needs Safari 16.4 or later.

To keep the iPad on this page only, use **Guided Access**, under **Accessibility** in its settings.

### Start with Windows

```powershell
powershell -NoProfile -File scripts/autostart.ps1 -Install
```

PhDJ then starts hidden when you sign in, and again if it ever stops. This also trusts the Wi-Fi you are on. On any other network only the PC itself can open the dashboard, until you trust it too.

| Command | What it does |
|---|---|
| `scripts/autostart.ps1 -Trust` | Trust the current Wi-Fi |
| `scripts/autostart.ps1 -Forget` | Stop trusting it |
| `scripts/autostart.ps1 -Remove` | Do not start with Windows |
| `scripts/stop-local.ps1` | Stop until the next sign-in |

Run them with `powershell -NoProfile -File`, as above. Problems are logged in `%LOCALAPPDATA%\Deck\autostart.log` and in `error.log` in this folder.

### Desktop icon

```powershell
powershell -NoProfile -File scripts/shortcut.ps1
```

This puts an icon on the Windows desktop that opens the dashboard in a window of its own, without tabs. Close it whenever you like, the iPad does not depend on it. To keep it at hand, right-click its taskbar button and pin it. `-Remove` deletes the icon.

### Connect Gmail and Google Calendar

The bottom of hell is not fire. It is the Google Cloud console. Google asks everyone to register their own application, which is free and takes a few minutes. Every paired device will see senders, subjects and event titles.

1. Create a [Google Cloud project](https://console.cloud.google.com/projectcreate). In it, enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) and the [Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com).
2. Set up the [Google Auth Platform](https://console.cloud.google.com/auth/overview) with a name and your email. Under **Data Access** add only these scopes:
   - `https://www.googleapis.com/auth/gmail.metadata`
   - `https://www.googleapis.com/auth/calendar.events.readonly`
3. Under **Audience**, choose **Internal** if your organisation offers it. Otherwise choose **External** and add your address as a test user. Google ends the access of external apps in testing [after seven days](https://developers.google.com/identity/protocols/oauth2#expiration), and then you have to connect again.
4. Under [Clients](https://console.cloud.google.com/auth/clients) create one of type **Desktop app** and download its JSON file. Keep it private and out of this folder. You can use the same file on another PC.
5. On the PC, tap the logo, open **Gmail and Calendar**, choose the file and accept in the browser window that opens.

A university or company account may need approval from its administrator. To undo it, use **Disconnect Google** in the same menu and remove the app from [your Google account](https://myaccount.google.com/connections).

## Everyday use

- **Apps.** Dots mark open windows, and the green mark is the active one. With several windows you choose from a list. Hold an app, or right-click it, to see its windows, open another, pin or unpin. **+** pins anything from the Start menu. Store apps without a shortcut may be missing.
- **Sound.** Tap or drag anywhere on the volume bar. Under it is the device the sound comes out of now, in green for headphones and in yellow for anything else. Windows takes some Bluetooth speakers for headphones, so trust the name over the colour.
- **Layout.** Hold any widget for half a second and keep dragging, or choose **Edit layout** in the menu. Drop it on free space to move it, or on another widget to swap them. Tap a free cell to add a widget. Changes save themselves and **Undo** goes back. Landscape and portrait have separate layouts.
- **Focus.** Tap the time to choose from 1 to 240 minutes. Pause and resume with the round button. A countdown does not survive reloading the page.
- **Weather.** Tap the card to choose a city. The search and the coordinates go to [Open-Meteo](https://open-meteo.com/).
- **System.** Orange means 90% or more. A dash means Windows gives no reading.
- **Menu.** Tap the logo for mail banners, background, Google and devices.
- After an upgrade, tap **Update PhDJ** when it appears.

## Security

A paired device can see window titles, mail headers, events and tasks. It can also start any program in your Start menu. Pair only devices you control.

- A new device needs the code and your approval on the PC. Codes last two minutes and allow five attempts.
- Devices are only obeyed while someone is signed in at the PC with the screen unlocked. Press Win+L when you leave.
- Only the PC can pair devices, connect Google and write tasks.
- Mail and events are kept in memory and never written to disk. Google credentials are encrypted for your Windows user. The pairing list holds only hashes.
- Your settings live in `%LOCALAPPDATA%\Deck`, outside this folder. Tasks are stored there as plain text.

## Development

`scripts/start.ps1 -Build` reinstalls the dependencies, checks the types and rebuilds both halves. The backend is C# (ASP.NET Core and SignalR), and the dashboard is React and TypeScript.

| Folder | Contents |
|---|---|
| `backend/` | Server, pairing, Windows control, Google and tasks |
| `frontend/src/board/` | Grid rules (`grid.ts`), gestures and storage |
| `frontend/src/widgets/` | One file per widget. `index.ts` lists sizes and default layouts |
| `frontend/src/shell/` | Top bar, app rail, menu, pairing and lock screen |
| `frontend/src/hooks/` | Connection, Google previews, wake lock and update check |
| `scripts/` | Start, stop, autostart and desktop icon |

The dashboard has to work in Safari 13.4. Avoid container units, `:has()`, `dvh` and flex `gap`. Each widget gets its size in px as `--w` and `--h`.

**Tests with a fake companion.** They never touch the PC. They need Edge and WebKit (`npx playwright install webkit` in `frontend/`). `DECK_UI` points them to another build.

| Command | Checks |
|---|---|
| `node --experimental-strip-types --test tests/grid.test.ts` | Layout rules |
| `node tests/layout.cjs` | Gestures, apps, timer and sizes on several screens |
| `node tests/research.cjs` | Mail banners, weather, background and pairing screens |
| `node tests/tasks.cjs` | Task list |
| `node tests/lock.cjs` | Lock screen |

**Tests with the real backend.**

| Command | Checks |
|---|---|
| `node tests/companion.cjs` | Pairing, Windows lock and tasks, on a throwaway data folder. Stop PhDJ first |
| `node tests/wifi.cjs` | Pairing over Wi-Fi. Adds a test device and removes it |
| `node tests/focus.cjs`, `tests/desktops.cjs`, `tests/smoke.cjs` | Windows, desktops and launching, on your real session |
| `node tests/pair.cjs` | Pairing limits. **Removes every paired device**, so start the backend with `DECK_DATA` set to an empty folder and `DECK_HOST=deck.test` |

## Credits

Inspired by [Dockit](https://github.com/santi-molar/dockit) by [santi-molar](https://github.com/santi-molar), which turns an old tablet or phone into a panel for your Windows PC. Go and see it, especially if your old device runs Android.

## License

[MIT](LICENSE)
