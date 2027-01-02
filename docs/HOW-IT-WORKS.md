# How PhDJ works

The iPad runs nothing special. It opens a web page served by your own PC, and that page keeps a live connection to a program that knows how to drive Windows.

```mermaid
flowchart LR
    subgraph iPad
        S["Safari<br/>React dashboard"]
    end
    subgraph PC["Your PC"]
        B["C# backend<br/>Deck.dll"]
        W["Windows<br/>windows, desktops, sound"]
        D[("%LOCALAPPDATA%\Deck<br/>settings and tasks")]
    end
    G["Gmail and Calendar"]
    M["Open-Meteo"]
    S <-- "encrypted connection<br/>port 5182" --> B
    B <--> W
    B <--> D
    B -- "read-only,<br/>once a minute" --> G
    S -- "chosen city" --> M
```

There are two halves:

- **The backend** (`backend/`) is a small web server that runs in your Windows session. It is the only part that touches the PC.
- **The dashboard** (`frontend/`) is what you see. It knows nothing about Windows. It draws what the backend tells it and sends orders back.

That is why an old iPad is enough: the PC does the work.

## What happens when you tap an icon

Say you tap VS Code on the iPad.

1. The dashboard checks whether VS Code has open windows. If it does, it asks to bring one to the front. If not, it asks to start the program.
2. It sends an order made of three things: what to do, to what, and a number. For example `focus`, the ID of the window, and `0`.
3. The backend checks that the iPad is paired and the PC is not locked.
4. It looks the ID up in its own list. The iPad never sends paths or commands, only IDs the backend gave it earlier. So it cannot ask for anything outside the Start menu.
5. It asks Windows to activate the window, waits a moment and checks that it is really in front. If Windows refuses, the iPad shows a message.

Windows makes it hard for a program to steal the focus. If the first try fails, the backend simulates a press of Alt, a well-known way to get Windows to allow it, and tries again.

## How the iPad finds out about changes

On a normal web page the browser asks and the server answers. Here it has to work the other way round: if you switch windows on the PC, the iPad should know without asking.

So one connection stays open, using a library called SignalR. While a device is connected, the backend puts together a short status list four times per second: window titles, active desktop, volume, sound output, song and tasks. If nothing changed since the last one, it sends nothing. If something did, it sends the whole list.

**This is text, not a screen capture.** PhDJ never reads the pixels of your screen and contains no code to do it.

Sending the full list, and not only the difference, is less elegant but more reliable. If the connection drops, the next list puts everything right.

The rest goes at its own pace:

| What | How often | With no device connected |
|---|---|---|
| Status list | 4 times per second | Stops |
| Current song | About once per second | Keeps going |
| CPU, GPU and memory use | Every 2 seconds | Keeps going |
| Mail and calendar | Once a minute | Keeps going |
| Weather | Every 15 minutes, from the iPad itself | Stops |

## Does it disturb my benchmarks?

No slowdown was measurable. The backend runs nothing on the GPU. The GPU percentage comes from counters Windows already keeps.

The table shows a CUDA kernel on an RTX 4060 Laptop with 24 CPU threads, alternating between PhDJ stopped, running with no device, and with one simulated device connected:

| | Stopped | Running, no device | Device connected |
|---|---|---|---|
| Short kernel, median GPU time | 1.004 ms | 1.008 ms | 1.005 ms |
| Short kernel, 99th percentile | 1.338 ms | 1.345 ms | 1.323 ms |
| Long kernel, median GPU time | 19.37 ms | 19.37 ms | 19.10 ms |
| CPU used by PhDJ | none | 1.7% of one core | 8.2% of one core |

The differences in GPU time are within the noise. The figures come from one machine and four short rounds, so other hardware may differ.

Two things can still matter:

- **CPU timings.** 8% of one core is little, but it can show up in very short measurements or when your code uses every core.
- **The dashboard open on the PC itself.** The browser draws it with the GPU. Close that window before measuring. The iPad draws its own copy, so it does not count. This case is not in the table.

For the numbers that go in a paper, close everything you do not need, PhDJ included. On the PC, tap the logo and choose **Stop PhDJ**. The PhDJ icon on the desktop starts it again.

## Where everything comes from

| What you see | Where it comes from |
|---|---|
| Apps to pin | The shortcuts in the Start menu |
| Open windows | Windows lists them. Hidden and helper windows are left out |
| The "open" dot | The program behind the shortcut is compared with the one behind each window |
| Desktops | The Windows registry says which ones exist and which is active |
| Switching desktops | It simulates Ctrl+Win+arrow, because Windows has no public function for it |
| Music | The same service Windows uses for its own media controls |
| Volume and sound output | The default device in Windows, which gives its name and whether it thinks it is headphones |
| CPU and memory | Two functions of the Windows kernel |
| GPU | Windows performance counters. The busiest engine is shown |
| Mail and calendar | Google's APIs, with read-only permissions |

## Tasks

They live on the PC, in a text file. Only the PC can add or delete them. The iPad can only tick and untick.

When you tick one, the backend does not delete it. It writes down the time. Each time it builds the status list, it drops the tasks that were ticked more than half an hour ago. If you untick one before that, the time is forgotten and the task carries on as if nothing had happened. Since it stores a time and not a countdown, it works even if you turn the PC off in between.

## The layout

The board is a grid of 12 × 8 cells, or 8 × 12 in portrait. Each widget is four numbers: column, row, width and height.

While you drag, a few functions in `board/grid.ts` work out what the layout would become. Drop a widget on another and they swap. Grow one against a neighbour and the neighbour moves away, then shrinks to its minimum. No operation can leave two widgets overlapping, and a test checks that with 4000 random gestures.

The layout is saved in each browser, so the iPad and the PC can have different ones.

## Security, layer by layer

The iPad can start programs and see your mail headers, so access is checked several times.

**1. Two doors.** The backend listens on two ports. Port 5180 only exists inside the PC: whoever comes in that way is already sitting at it, so they can manage things. Port 5182 is for other devices. It requires pairing and never allows managing.

**2. Pairing takes two steps.** The PC shows a six-digit code and you type it on the iPad. Then the iPad shows another number and you confirm on the PC that it matches. The first proves that whoever asks can see your screen. The second, that you are approving that device and not another one that slipped in at the same time.

**3. A key in a cookie.** Once approved, the iPad holds a long random key that Safari keeps for 90 days. The PC does not store the key, only its fingerprint (a hash), which cannot be turned back into the original. In a private tab Safari throws the cookie away when it closes, and that is why it asks to pair again.

**4. An encrypted connection.** Over Wi-Fi, the PC makes its own certificate. It encrypts as well as any other, but Safari does not know who signed it and warns you. That is why you compare the fingerprint. With Tailscale the certificate comes from a recognised authority and there is no warning.

**5. It locks with Windows.** Before every update and every order, the backend asks Windows whether the session is unlocked. If it is not, the iPad only receives `{"locked": true}`. This is not a curtain over the data: the data never leaves the PC, and the page drops what it had. An unclear answer from Windows counts as locked.

**6. Other websites cannot sneak in.** A malicious page open on your PC could try to call port 5180. The backend checks which site each request comes from and rejects the others.

What it does not cover: whoever holds the iPad while the PC is unlocked can use the dashboard.

## Google

Your PC talks to Google directly, with no server in between. When you connect, Google asks you in the browser and gives the PC a permission you can withdraw at any time. It is stored encrypted for your Windows user, so copying the file to another PC is useless.

From your mail it asks for sender, subject, time and whether it has been read. The chosen permission gives no access to the body of the messages. None of it is written to disk.

## Starting up

A shortcut in the Windows Startup folder launches `autostart.ps1`, which keeps watch without a window. Every eight seconds it checks two things:

- **Is the backend alive?** If not, it starts it again, and waits longer each time if it keeps failing.
- **Is this a trusted Wi-Fi?** If so, it opens port 5182 on that network. If not, only the PC itself can get in. That way a laptop exposes nothing in a café.

**Stop PhDJ** in the menu ends the backend with a special exit code. The watcher sees that it was on purpose and ends too, so nothing is left running. The desktop icon starts the watcher again if it is missing, waits for the backend and opens the dashboard.

## Saving settings

Settings and tasks are written to a separate file, forced onto the disk, and only then renamed over the old one. The rename is a single step, so a power cut leaves either the old version or the new one. See `backend/SafeFile.cs`.

## Where to start reading

1. `backend/Program.cs`: the doors, pairing and orders. This is the heart.
2. `frontend/src/Deck.tsx`: puts all the pieces of the screen together.
3. `frontend/src/board/grid.ts`: the logic for moving and resizing, with no interface in it.
4. `backend/Tasks.cs` and `frontend/src/widgets/Tasks.tsx`: one whole widget from end to end, and the best example for making your own.
