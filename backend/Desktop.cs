using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Win32;
using NAudio.CoreAudioApi;
using Windows.Media.Control;

record Tile(string Id, string Name, string Icon, string Title = "", bool Active = false, string? Target = null);
class Desktop
{
    delegate bool Callback(nint h, nint p);
    [DllImport("user32")] static extern bool EnumWindows(Callback cb, nint p);
    [DllImport("user32")] static extern bool IsWindowVisible(nint h);
    [DllImport("user32")] static extern nint GetForegroundWindow();
    [DllImport("user32")] static extern bool SetForegroundWindow(nint h);
    [DllImport("user32")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32")] static extern nint GetAncestor(nint h, uint flags);
    [DllImport("user32")] static extern uint SendInput(uint count, Input[] input, int size);
    // INPUT contains an aligned union large enough for MOUSEINPUT (32 bytes on x64).
    [StructLayout(LayoutKind.Sequential)]
    struct Input { public uint Type; public Keyboard Data; }
    [StructLayout(LayoutKind.Explicit, Size=32)]
    struct Keyboard {
        [FieldOffset(0)] public ushort Key;
        [FieldOffset(4)] public uint Flags;
        [FieldOffset(16)] public nuint Extra;
    }
    static bool RetryFocus(nint hwnd)
    {
        if (!Environment.Is64BitProcess || new[]{1,2,16,17,18,91,92}.Any(k=>GetAsyncKeyState(k)<0)) return false;
        Input alt = new(){Type=1,Data=new(){Key=18}};
        Input up = new(){Type=1,Data=new(){Key=18,Flags=2}};
        var sent=SendInput(2,[alt,up],Marshal.SizeOf<Input>());
        if(sent==1) SendInput(1,[up],Marshal.SizeOf<Input>());
        return sent==2 && SetForegroundWindow(hwnd);
    }
    static bool Focused(nint hwnd)
    {
        var fg=GetForegroundWindow();
        return !IsIconic(hwnd) && (fg==hwnd || (fg!=0 && GetAncestor(fg,3)==hwnd));
    }
    // Explorer stores its ordered desktop IDs as consecutive 16-byte GUIDs.
    static (int Current, int Count) Desktops()
    {
        try {
            using var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Explorer\VirtualDesktops");
            if (key?.GetValue("VirtualDesktopIDs") is byte[] ids && ids.Length % 16 == 0 &&
                key.GetValue("CurrentVirtualDesktop") is byte[] { Length: 16 } active)
                for (int i = 0; i < ids.Length; i += 16)
                    if (ids.AsSpan(i, 16).SequenceEqual(active)) return (i / 16 + 1, ids.Length / 16);
        } catch (Exception ex) when (ex is UnauthorizedAccessException or IOException or System.Security.SecurityException) { }
        return (0, 0);
    }

    static async Task<string?> SwitchDesktop(int target)
    {
        var (current, count) = Desktops();
        if (target < 1 || target > count || !Environment.Is64BitProcess)
            return "Desktop unavailable";
        static Input KeyEvent(ushort key, bool up = false) =>
            new() { Type = 1, Data = new() { Key = key, Flags = (up ? 2u : 0u) | (key == 17 ? 0u : 1u) } };
        while (target != current)
        {
            if (new[]{1,2,16,17,18,91,92,37,39}.Any(k => GetAsyncKeyState(k) < 0))
                return "Release held keys and try again";
            int step = Math.Sign(target - current);
            ushort arrow = (ushort)(step > 0 ? 39 : 37);
            Input[] keys = [KeyEvent(91), KeyEvent(17), KeyEvent(arrow), KeyEvent(arrow,true), KeyEvent(17,true), KeyEvent(91,true)];
            uint sent = SendInput(6, keys, Marshal.SizeOf<Input>());
            if (sent != 6)
            {
                if (sent > 0) SendInput(3, keys[3..], Marshal.SizeOf<Input>());
                return "Windows blocked the desktop shortcut";
            }
            for (int i=0; i<30 && Desktops().Current == current; i++) await Task.Delay(35);
            current += step;
            if (Desktops().Current != current) return "Desktop switch not confirmed";
            if (current != target) await Task.Delay(300);
        }
        return null;
    }
    [DllImport("user32")] static extern bool IsIconic(nint h);
    [DllImport("user32")] static extern bool ShowWindowAsync(nint h, int cmd);
    [DllImport("user32")] static extern int GetWindowLongW(nint h, int index);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(nint h, out int pid);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowText(nint h, StringBuilder s, int n);
    [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(nint h, int a, out int val, int size);
    static string Key(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)))[..24];
    // Shortcuts and processes can spell the same path with different casing.
    static string ExeKey(string path) => Key(path.ToLowerInvariant());
    readonly Dictionary<string, string> paths = new();
    readonly Dictionary<string, nint> handles = new();
    public readonly List<Tile> Apps = new();
    readonly Dictionary<string, byte[]> cache = new();
    readonly MMDeviceEnumerator devices = new();
    GlobalSystemMediaTransportControlsSessionManager? media;
    public async Task Init()
    {
        try { media = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync(); } catch { }
        var links = new List<(string Id, string Target, bool Plain)>();
        dynamic? shell = null;
        try { shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")!); } catch { }
        foreach (var folder in new[] { Environment.SpecialFolder.Programs, Environment.SpecialFolder.CommonPrograms })
            foreach (var file in Directory.EnumerateFiles(Environment.GetFolderPath(folder), "*.lnk", new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint }))
            {
                string name = Path.GetFileNameWithoutExtension(file);
                if (name.Contains("uninstall", StringComparison.OrdinalIgnoreCase)) continue;
                var id = Key(file);
                paths[id] = file;
                (string? target, bool plain) = ((string?, bool))Executable(shell, file);
                if (target != null) links.Add((id, target, plain));
                Apps.Add(new(id, name, id));
            }
        if (shell != null) Marshal.ReleaseComObject(shell);
        // Several developer prompts all run cmd.exe with arguments, so a window cannot tell them apart.
        // Link those only when no other shortcut uses the same program.
        var uses = links.GroupBy(l => l.Target).ToDictionary(g => g.Key, g => g.Count());
        var linked = links.Where(l => l.Plain || uses[l.Target] == 1).ToDictionary(l => l.Id, l => l.Target);
        for (int i = 0; i < Apps.Count; i++) Apps[i] = Apps[i] with { Target = linked.GetValueOrDefault(Apps[i].Id) };
        Apps.Sort((a, b) => a.Name.CompareTo(b.Name));
    }
    /// The program a shortcut starts, and whether it does so without arguments.
    static (string? Target, bool Plain) Executable(dynamic? shell, string file)
    {
        // Explorer's own shortcut has no target path. Its file name is the same in every language.
        if (Path.GetFileName(file) == "File Explorer.lnk")
            return (ExeKey(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe")), true);
        if (shell == null) return (null, false);
        try {
            dynamic shortcut = shell.CreateShortcut(file);
            try {
                string target = shortcut.TargetPath, arguments = shortcut.Arguments;
                return (target.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? ExeKey(target) : null, arguments.Length == 0);
            } finally { Marshal.ReleaseComObject(shortcut); }
        } catch { return (null, false); }
    }
    public byte[]? Image(string id)
    {
        if (!paths.TryGetValue(id, out var path)) return null;
        if (cache.TryGetValue(id, out var bytes)) return bytes;
        try
        {
            using var icon = LargeIcon(path) ?? Icon.ExtractAssociatedIcon(path);
            using var bitmap = icon!.ToBitmap();
            using var stream = new MemoryStream();
            bitmap.Save(stream, System.Drawing.Imaging.ImageFormat.Png);
            return cache[id] = stream.ToArray();
        }
        catch { return null; }
    }
    static Icon? LargeIcon(string path)
    {
        try {
            if (path.EndsWith(".lnk",StringComparison.OrdinalIgnoreCase)) {
                // Read the installed shortcut's icon resource without launching its target.
                dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")!)!;
                dynamic shortcut = shell.CreateShortcut(path);
                try {
                    string location = shortcut.IconLocation;
                    int comma = location.LastIndexOf(',');
                    if (comma > 0 && int.TryParse(location[(comma+1)..],out var index)) {
                        string resource = Environment.ExpandEnvironmentVariables(location[..comma].Trim('"'));
                        if (LocalIcon(resource) && Icon.ExtractIcon(resource,index,256) is {} custom) return custom;
                    }
                    path = shortcut.TargetPath;
                } finally {
                    Marshal.ReleaseComObject(shortcut);
                    Marshal.ReleaseComObject(shell);
                }
            }
            return LocalIcon(path) ? Icon.ExtractIcon(path,0,256) : null;
        } catch { return null; }
    }
    static bool LocalIcon(string path) => Path.IsPathFullyQualified(path) && path[1]==':' &&
        new DriveInfo(path[..1]).DriveType == DriveType.Fixed &&
        Path.GetExtension(path).ToLowerInvariant() is ".exe" or ".dll" or ".ico";
    public List<Tile> Windows()
    {
        var list = new List<Tile>();
        handles.Clear();
        var fg = GetForegroundWindow();
        EnumWindows((h, _) =>
        {
            if (!IsWindowVisible(h) || (GetWindowLongW(h, -20) & 128) != 0) return true;
            if (DwmGetWindowAttribute(h, 14, out var hidden, 4) == 0 && hidden != 0) return true;
            var title = new StringBuilder(512);
            if (GetWindowText(h, title, 512) == 0) return true;
            GetWindowThreadProcessId(h, out var pid);
            try
            {
                using var process = Process.GetProcessById(pid);
                var path = process.MainModule!.FileName;
                var icon = ExeKey(path);
                paths[icon] = path;
                var id = Key($"{h}/{pid}/{process.StartTime.Ticks}");
                handles[id] = h;
                list.Add(new(id, process.ProcessName, icon, title.ToString(), h == fg));
            }
            catch { }
            return true;
        }, 0);
        return list;
    }
    public async Task<string?> Act(string command, string id, int value)
    {
        switch (command)
        {
            case "desktop": return await SwitchDesktop(value);
            case "gmail":
            case "calendar":
                var url = command == "gmail" ? "https://mail.google.com/mail/u/0/#inbox" : "https://calendar.google.com/calendar/u/0/r";
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true })?.Dispose();
                return null;
            case "launch" when Apps.Any(a => a.Id == id):
                Process.Start(new ProcessStartInfo(paths[id]) { UseShellExecute = true })?.Dispose();
                return null;
            case "focus":
                Windows();
                if (!handles.TryGetValue(id, out var h)) return "Window closed";
                if (Focused(h)) return null;
                if (IsIconic(h)) {
                    ShowWindowAsync(h,9);
                    for(int i=0;i<20 && IsIconic(h);i++) await Task.Delay(15);
                }
                SetForegroundWindow(h);
                for(int i=0;i<4 && !Focused(h);i++) await Task.Delay(15);
                if (Focused(h)) return null;
                Windows();
                if (!handles.TryGetValue(id,out h)) return "Window closed";
                RetryFocus(h);
                for(int i=0;i<20 && !Focused(h);i++) await Task.Delay(20);
                return Focused(h) ? null : "Could not activate this window. Check for an open dialog or administrator privileges.";
            case "mute":
            case "volume" when value >= 0 && value <= 100:
                using (var device = devices.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia))
                {
                    var audio = device.AudioEndpointVolume;
                    if (command == "mute") audio.Mute = !audio.Mute;
                    else audio.MasterVolumeLevelScalar = value / 100f;
                }
                return null;
            case "play":
            case "next":
            case "prev":
                var session = media?.GetCurrentSession();
                if (session == null) return "No media session";
                var ok = command == "play" ? await session.TryTogglePlayPauseAsync() : command == "next" ? await session.TrySkipNextAsync() : await session.TrySkipPreviousAsync();
                return ok ? null : "Player declined command";
            default: return "Unknown action or target";
        }
    }
    public record Cover(string Id,byte[] Bytes);
    record Track(string Song,string Artist,bool Playing,Cover? Art=null);
    public Cover? Artwork => track.Art;
    static async Task<Cover?> ReadCover(Windows.Storage.Streams.IRandomAccessStreamReference? reference)
    {
        if(reference is null) return null;
        try {
            using var source = await reference.OpenReadAsync();
            if(source.Size is 0 or > 8388608) return null;
            using var input=source.AsStreamForRead();
            using var image=System.Drawing.Image.FromStream(input);
            if(image.Width>4096 || image.Height>4096)return null;
            using var bitmap=new Bitmap(256,256);
            using(var g=Graphics.FromImage(bitmap)){
                g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                int size=Math.Min(image.Width,image.Height);
                g.DrawImage(image,new Rectangle(0,0,256,256),(image.Width-size)/2,(image.Height-size)/2,size,size,GraphicsUnit.Pixel);
            }
            using var output=new MemoryStream();
            bitmap.Save(output,System.Drawing.Imaging.ImageFormat.Jpeg);
            var bytes=output.ToArray();
            return new(Convert.ToHexString(SHA256.HashData(bytes))[..20],bytes);
        } catch {return null;}
    }
    volatile Track track=new("","",false);
    public async Task PollMedia(CancellationToken stop)
    {
        string? last=null;
        DateTime retry=DateTime.MinValue;
        while(!stop.IsCancellationRequested){
            try{
                if(media?.GetCurrentSession() is {} session){
                    var info=await session.TryGetMediaPropertiesAsync();
                    var key=string.Join("\n",session.SourceAppUserModelId,info.Title,info.Artist,info.AlbumTitle);
                    var art=track.Art;
                    if(key!=last || (art==null && DateTime.UtcNow>=retry)){
                        art=await ReadCover(info.Thumbnail);
                        last=key;
                        retry=DateTime.UtcNow.AddSeconds(5);
                    }
                    track=new(info.Title,info.Artist,session.GetPlaybackInfo().PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing,art);
                }else {track=new("","",false);last=null;}
            }catch{}
            await Task.Delay(800,stop);
        }
    }
    static readonly PropertyKey formFactor = new(new Guid("1da5d803-d492-4edd-8c23-e0c0ffee7f0e"), 0);
    (string Id, string Name, bool Headphones) output = ("", "", false);
    /// Where sound comes out now. Windows sometimes mistakes a Bluetooth speaker for headphones, so the name matters more than the flag.
    void ReadOutput(MMDevice device)
    {
        if (device.ID == output.Id) return;
        string maker = device.DeviceFriendlyName, endpoint = device.FriendlyName;
        int form = device.Properties.Contains(formFactor) ? Convert.ToInt32(device.Properties[formFactor].Value) : 0;
        bool headphones = form is 3 or 5;
        // A sound chip has no name worth showing, and a screen goes by the name of its endpoint.
        bool chip = new[] { "Realtek", "High Definition Audio", "Conexant", "Synaptics", "Cirrus" }.Any(n => maker.Contains(n, StringComparison.OrdinalIgnoreCase));
        string name = form == 9 ? endpoint.Split(" (")[0]
            : chip ? headphones ? "Headphones" : form == 1 ? "PC speakers" : endpoint.Split(" (")[0]
            : maker.Replace(" Hands-Free", "").Replace(" Stereo", "");
        output = (device.ID, name, headphones);
    }
    public Task<object> State(string[] favorites, object tasks)
    {
        int volume = -1;
        bool muted = false;
        try
        {
            using var device = devices.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
            volume = (int)Math.Round(device.AudioEndpointVolume.MasterVolumeLevelScalar * 100);
            muted = device.AudioEndpointVolume.Mute;
            ReadOutput(device);
        }
        catch { output = ("", "", false); }
        var t=track;
        var desktops = Desktops();
        return Task.FromResult<object>(new { windows = Windows(), favorites, tasks, volume, muted, output = output.Name, headphones = output.Headphones, t.Playing, t.Song, t.Artist,
            artwork = t.Art?.Id, desktop = desktops.Current, desktopCount = desktops.Count });
    }
}
