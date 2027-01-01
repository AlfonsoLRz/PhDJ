using System.Runtime.InteropServices;

/// Whether someone is signed in at the PC with the screen unlocked. Paired devices follow it.
static class SessionLock
{
    [DllImport("wtsapi32", SetLastError = true)] static extern bool WTSQuerySessionInformationW(nint server, int session, int info, out nint buffer, out int bytes);
    [DllImport("wtsapi32")] static extern void WTSFreeMemory(nint buffer);
    const int CurrentSession = -1, SessionInfoEx = 25, Active = 0, Unlocked = 1;
    // Tests can simulate a locked PC with a file. It only adds a lock and never lifts one.
    static readonly string? simulated = Environment.GetEnvironmentVariable("DECK_TEST_LOCK");

    /// Asks Windows every time, so no lock event can be missed. Anything unclear counts as locked.
    public static bool Locked
    {
        get
        {
            if (simulated != null && File.Exists(simulated)) return true;
            if (!WTSQuerySessionInformationW(0, CurrentSession, SessionInfoEx, out var buffer, out var bytes)) return true;
            try
            {
                // WTSINFOEXW: level, padding, session id, connection state, lock flag.
                return bytes < 20 || Marshal.ReadInt32(buffer) != 1
                    || Marshal.ReadInt32(buffer, 12) != Active || Marshal.ReadInt32(buffer, 16) != Unlocked;
            }
            finally { WTSFreeMemory(buffer); }
        }
    }
}
