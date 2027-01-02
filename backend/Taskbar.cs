using System.Runtime.InteropServices;

/// Gives the dashboard window on the PC a sharp icon. Chrome and Edge stretch the 16 px one to fill the taskbar.
static class Taskbar
{
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern nint FindWindowExW(nint parent, nint after, string type, string title);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern nint LoadImageW(nint module, string file, uint type, int w, int h, uint flags);
    [DllImport("user32")] static extern nint SendMessageTimeoutW(nint h, uint message, nint w, nint l, uint flags, uint ms, out nint result);
    [DllImport("user32")] static extern uint GetDpiForWindow(nint h);
    [DllImport("shell32")] static extern int SHGetPropertyStoreForWindow(nint h, in Guid id, [MarshalAs(UnmanagedType.Interface)] out IPropertyStore store);
    [StructLayout(LayoutKind.Sequential)] struct Key { public Guid Format; public uint Id; }
    [StructLayout(LayoutKind.Sequential)] struct Value { public ushort Type, A, B, C; public nint Text, Rest; }
    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore
    {
        [PreserveSig] int GetCount(out uint count);
        [PreserveSig] int GetAt(uint index, out Key key);
        [PreserveSig] int GetValue(in Key key, out Value value);
        [PreserveSig] int SetValue(in Key key, in Value value);
        [PreserveSig] int Commit();
    }
    static readonly string scripts = Path.GetFullPath("../scripts");
    static readonly string file = Path.Combine(scripts, "phdj-desk.ico");
    static readonly Dictionary<int, nint> icons = [];
    static readonly HashSet<nint> pinnable = [];

    /// The browser puts its own icon back when the page reloads, so this runs again now and then.
    public static void Dress()
    {
        lock (icons)
            // A normal browser window adds the browser's name to the title, so only the window without tabs matches.
            for (nint h = 0; (h = FindWindowExW(0, h, "Chrome_WidgetWin_1", "PhDJ")) != 0;)
            {
                int dpi = (int)GetDpiForWindow(h);
                SetIcon(h, 1, 32 * dpi / 96);
                SetIcon(h, 0, 16 * dpi / 96);
                if (pinnable.Add(h)) SetPin(h);
            }
    }
    static void SetIcon(nint h, nint kind, int size)
    {
        if (!icons.TryGetValue(size, out var icon)) icons[size] = icon = LoadImageW(0, file, 1, size, size, 0x10);
        const uint get = 0x7F, set = 0x80, skipIfHung = 2;
        if (icon == 0 || SendMessageTimeoutW(h, get, kind, 0, skipIfHung, 200, out var now) == 0 || now == icon) return;
        SendMessageTimeoutW(h, set, kind, icon, skipIfHung, 200, out _);
    }
    /// What Windows keeps when the taskbar button is pinned: the desktop icon's action, which also starts PhDJ.
    static void SetPin(nint h)
    {
        if (SHGetPropertyStoreForWindow(h, typeof(IPropertyStore).GUID, out var store) != 0) return;
        var powershell = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe");
        Set(store, 2, $"\"{powershell}\" -NoProfile -WindowStyle Hidden -File \"{Path.Combine(scripts, "open.ps1")}\"");
        Set(store, 4, "PhDJ");
        Set(store, 3, file + ",0");
        store.Commit();
        Marshal.ReleaseComObject(store);
    }
    static void Set(IPropertyStore store, uint id, string text)
    {
        var value = new Value { Type = 31, Text = Marshal.StringToCoTaskMemUni(text) };
        store.SetValue(new Key { Format = new("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), Id = id }, value);
        Marshal.FreeCoTaskMem(value.Text);
    }
}
