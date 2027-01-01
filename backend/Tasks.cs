using System.Text.Json;

/// The to-do list. It is written on the PC and ticked off anywhere.
class Tasks
{
    record Item(string Id, string Text, DateTime? Done = null);
    /// A ticked task stays this long, in case it was a slip.
    static readonly TimeSpan Keep = TimeSpan.FromMinutes(30);
    readonly string file = Path.Combine(SafeFile.Folder, "tasks.json");
    readonly List<Item> items = [];

    public Tasks()
    {
        if (!File.Exists(file)) return;
        try { items = JsonSerializer.Deserialize<List<Item>>(File.ReadAllText(file)) ?? []; }
        catch (JsonException) { File.Move(file, Path.Combine(SafeFile.Folder, "tasks.damaged.json"), true); }
    }
    void Save() => SafeFile.Write(file, JsonSerializer.SerializeToUtf8Bytes(items));

    /// `left` is how many minutes a ticked task has before it goes, so a tablet with a wrong clock does not matter.
    public object Current
    {
        get
        {
            lock (items)
            {
                var now = DateTime.UtcNow;
                if (items.RemoveAll(i => i.Done + Keep <= now) > 0) Save();
                return items.Select(i => new { id = i.Id, text = i.Text, left = i.Done is { } done ? (int?)Math.Ceiling((done + Keep - now).TotalMinutes) : null }).ToArray();
            }
        }
    }
    public bool Add(string? text)
    {
        text = text?.Trim();
        if (string.IsNullOrEmpty(text) || text.Length > 200) return false;
        lock (items)
        {
            if (items.Count >= 100) return false;
            items.Add(new(Guid.NewGuid().ToString("N"), text));
            Save();
            return true;
        }
    }
    public bool Mark(string id, bool done)
    {
        lock (items)
        {
            var at = items.FindIndex(i => i.Id == id);
            if (at < 0) return false;
            if (done != items[at].Done.HasValue)
            {
                items[at] = items[at] with { Done = done ? DateTime.UtcNow : null };
                Save();
            }
            return true;
        }
    }
    public bool Remove(string id)
    {
        lock (items)
        {
            if (items.RemoveAll(i => i.Id == id) == 0) return false;
            Save();
            return true;
        }
    }
}
