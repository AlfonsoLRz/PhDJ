static class SafeFile
{
    /// Replace a file in one step. The data reaches the disk before the rename, so a power cut
    /// leaves the old or the new version and never a file full of zeros.
    public static void Write(string file, byte[] bytes)
    {
        var temporary = file + ".new";
        using (var stream = new FileStream(temporary, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            stream.Write(bytes);
            stream.Flush(flushToDisk: true);
        }
        File.Move(temporary, file, true);
    }
}
