using Microsoft.AspNetCore.SignalR;
using System.Security.Cryptography;
using System.Text.Json;
using System.Security.Cryptography.X509Certificates;
using System.Net;

var builder = WebApplication.CreateBuilder(args);
var remote = Environment.GetEnvironmentVariable("DECK_HOST");
string? fingerprint = null;
System.Net.IPNetwork? subnet = null;
if (Environment.GetEnvironmentVariable("DECK_WIFI") is string wifi)
{
    var ip = IPAddress.Parse(wifi);
    subnet = System.Net.IPNetwork.Parse(Environment.GetEnvironmentVariable("DECK_SUBNET")!);
    if (!subnet.Value.Contains(ip)) throw new ArgumentException("Wrong Wi-Fi subnet");
    remote = wifi + ":5182";
    var cert = WifiCertificate.Load(ip);
    fingerprint = cert.GetCertHashString(HashAlgorithmName.SHA256);
    builder.WebHost.ConfigureKestrel(k => {
        k.Listen(IPAddress.Loopback, 5180);
        k.Listen(ip, 5182, l => l.UseHttps(cert));
    });
}
else builder.WebHost.UseUrls("http://127.0.0.1:5180", "http://127.0.0.1:5182");
builder.Logging.SetMinimumLevel(LogLevel.Warning);
builder.Services.AddSignalR();
builder.Services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(3));
var deck = new Controller();
await deck.Desktop.Init();
builder.Services.AddSingleton(deck);
builder.Services.AddSingleton<Research>();
var app = builder.Build();
var meter=new SystemMeter();
_ = Task.Run(()=>meter.Run(app.Lifetime.ApplicationStopping));
app.MapGet("/api/system",()=>meter.Current);
var research=app.Services.GetRequiredService<Research>();
_ = research.Run(app.Lifetime.ApplicationStopping);
_ = deck.Desktop.PollMedia(app.Lifetime.ApplicationStopping);
app.Use(async (ctx, next) =>
{
    var req = ctx.Request;
    bool local = ctx.Connection.LocalPort == 5180;
    var origin = local ? "http://127.0.0.1:5180" : "https://" + remote;
    if ((!local && (string.IsNullOrEmpty(remote) || (subnet is {} lan && !lan.Contains(ctx.Connection.RemoteIpAddress!)))) || req.Host.Value != (local ? "127.0.0.1:5180" : remote)
        || (req.Headers.Origin.Count > 0 && req.Headers.Origin != origin)
        || ((req.Method != "GET" || req.Headers.Upgrade == "websocket") && req.Headers.Origin != origin))
    {
        ctx.Response.StatusCode = 403; return;
    }
    ctx.Response.Headers["Content-Security-Policy"] = "frame-ancestors 'none'; default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com " + origin.Replace("http", "ws");
    ctx.Response.Headers.CacheControl = "no-store";
    if (!local && (req.Path.StartsWithSegments("/admin") ||
        ((req.Path.StartsWithSegments("/api") || req.Path.StartsWithSegments("/hub")) &&
        req.Path != "/api/pair" && !deck.Allowed(ctx))))
    {
        ctx.Response.StatusCode = 401; return;
    }
    // Nothing about the PC leaves it while its screen is locked. The hub stays open to announce the unlock.
    if (req.Path.StartsWithSegments("/api") && req.Path != "/api/pair" && req.Path != "/api/device" && deck.Blocked(ctx))
    {
        ctx.Response.StatusCode = 423; return;
    }
    await next();
});
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapPost("/admin/code", () => Results.Ok(new { remote, fingerprint, code = deck.Code() }));
app.MapGet("/admin/pending", () => Results.Ok(new { number = deck.Pending() }));
app.MapGet("/admin/devices", () => deck.ListDevices());
app.MapDelete("/admin/devices/{id}", (string id) => deck.RemoveDevice(id) ? Results.Ok() : Results.NotFound());
// Only the PC writes the list. Paired devices tick tasks through the hub.
app.MapPost("/admin/tasks", (NewTask input) => deck.Tasks.Add(input.Text) ? Results.Ok() : Results.BadRequest());
app.MapDelete("/admin/tasks/{id}", (string id) => deck.Tasks.Remove(id) ? Results.Ok() : Results.NotFound());
app.MapGet("/api/device", (HttpContext ctx) => new { id=deck.DeviceId(ctx) });
app.MapPost("/admin/approve", (Pair input) => deck.Approve(input.Code) ? Results.Ok() : Results.BadRequest());
app.MapPost("/admin/revoke", () => { deck.Revoke(); return Results.Ok(); });
// The exit code tells autostart.ps1 that this was on purpose, so it does not start it again.
app.MapPost("/admin/stop", () => { Environment.ExitCode = 86; app.Lifetime.StopApplication(); return Results.Ok(); });
app.MapGet("/api/research",()=>research.Current);
app.MapGet("/admin/google",()=>new {configured=research.Configured});
app.MapPost("/admin/google/connect",async (Research.Client? client,CancellationToken cancel)=>{
    try {await research.Connect(client,cancel);return Results.Ok();}
    catch {return Results.BadRequest();}
});
app.MapPost("/admin/google/disconnect",async ()=>{await research.Disconnect();return Results.Ok();});
app.MapPost("/api/pair", (HttpContext c, Pair input) =>
{
    if (c.Connection.LocalPort != 5182 || deck.Pair(input.Code, c.Response) is not string number) return Results.Unauthorized();
    return Results.Ok(new { number });
});
app.MapGet("/api/apps", () => deck.Desktop.Apps);
app.MapGet("/api/icons/{id}", async (string id) => await deck.Locked(() => Task.FromResult(
    deck.Desktop.Image(id) is { } bytes ? Results.File(bytes, "image/png") : Results.NotFound())));
app.MapGet("/api/state", async () => await deck.Snapshot());
app.MapGet("/api/artwork/{id}", (string id) =>
    deck.Desktop.Artwork is {} cover && cover.Id == id
        ? Results.File(cover.Bytes,"image/jpeg") : Results.NotFound());
app.MapPut("/api/favorites", async (string[] ids) => await deck.Locked(() =>
{
    if (ids.Length > 20 || ids.Any(id => !deck.Desktop.Apps.Any(a => a.Id == id))) return Task.FromResult(Results.BadRequest());
    deck.Favorites = ids.Distinct().ToArray();
    deck.Save();
    return Task.FromResult(Results.Ok());
}));
app.MapHub<Channel>("/hub/deck");
await app.RunAsync();

record Pair(string Code);
record NewTask(string? Text);
class Controller
{
    public Desktop Desktop = new();
    readonly SemaphoreSlim gate = new(1);
    public async Task<T> Locked<T>(Func<Task<T>> work)
    {
        await gate.WaitAsync();
        try { return await work(); } finally { gate.Release(); }
    }
    static readonly string dir = SafeFile.Folder;
    public readonly Tasks Tasks = new();
    readonly string file = Path.Combine(dir, "settings.json");
    record Details(string Name,DateTime? LastSeen);
    record Settings(string[] Favorites, string[] Devices, Dictionary<string, DateTime>? Expiry = null, Dictionary<string,Details>? Profiles=null);
    readonly Dictionary<string,Details> profiles=new();
    readonly Dictionary<string,int> sessions=new();
    static string ShortId(string key)=>Hash("Deck display ID "+key)[..10];
    static string Key(HttpContext ctx)=>Hash(ctx.Request.Cookies["__Host-deck"] ?? "");
    public string? DeviceId(HttpContext ctx)=>ctx.Connection.LocalPort==5180?null:ShortId(Key(ctx));
    static string Browser(HttpContext ctx){
        var agent=ctx.Request.Headers.UserAgent.ToString();
        if(agent.Contains("iPad") || agent.Contains("Macintosh") && agent.Contains("Mobile/")){
            // The version tells which browser features the dashboard can rely on.
            var version=System.Text.RegularExpressions.Regex.Match(agent,@"Version/(\d{1,2}(\.\d{1,2})?)");
            return version.Success?"iPad · Safari "+version.Groups[1].Value:"iPad";
        }
        if(agent.Contains("iPhone"))return "iPhone";
        if(agent.Contains("Android"))return "Android";
        if(agent.Contains("Windows"))return "Windows browser";
        if(agent.Contains("Macintosh"))return "Mac or iPad";
        return "Web browser";
    }
    public string? Enter(HttpContext ctx){
        if(ctx.Connection.LocalPort==5180)return null;
        lock(devices){
            var key=Key(ctx);
            if(!Allowed(ctx))return null;
            sessions[key]=sessions.GetValueOrDefault(key)+1;
            profiles[key]=new(Browser(ctx),DateTime.UtcNow);
            Save();
            return key;
        }
    }
    public void Leave(string? key){
        if(key==null)return;
        lock(devices){
            if(!sessions.TryGetValue(key,out var count))return;
            if(count>1){sessions[key]=count-1;return;}
            sessions.Remove(key);
            profiles[key]=profiles[key] with {LastSeen=DateTime.UtcNow};
            Save();
        }
    }
    public object ListDevices(){
        lock(devices)return devices.Where(d=>d.Value>DateTime.UtcNow).Select(d=>{
            var profile=profiles.GetValueOrDefault(d.Key);
            return new {id=ShortId(d.Key),name=profile?.Name??"Paired browser",
                online=sessions.ContainsKey(d.Key),lastSeen=profile?.LastSeen,
                paired=d.Value.AddDays(-90),expires=d.Value};
        }).OrderByDescending(d=>d.online).ThenByDescending(d=>d.paired).ToArray();
    }
    public bool RemoveDevice(string id){
        lock(devices){
            var key=devices.Keys.SingleOrDefault(k=>ShortId(k)==id);
            if(key==null)return false;
            devices.Remove(key);profiles.Remove(key);sessions.Remove(key);Save();
            return true;
        }
    }
    public string[] Favorites = [];
    readonly Dictionary<string,DateTime> devices = new();
    string? pending, number;
    string code = "";
    int tries;
    DateTime expires;
    public Controller()
    {
        if (Load() is { } s)
        {
            Favorites = s.Favorites;
            if (s.Expiry != null) foreach (var item in s.Expiry)
                if (item.Value > DateTime.UtcNow) devices[item.Key] = item.Value;
            if(s.Profiles!=null)foreach(var entry in s.Profiles)
                if(devices.ContainsKey(entry.Key))profiles[entry.Key]=entry.Value;
        }
    }
    Settings? Load()
    {
        if (!File.Exists(file)) return null;
        try { return JsonSerializer.Deserialize<Settings>(File.ReadAllText(file)); }
        catch (JsonException)
        {
            // Start clean and keep the unreadable file. Devices have to pair again.
            var aside = Path.Combine(dir, "settings.damaged.json");
            File.Move(file, aside, true);
            Console.WriteLine("Settings were damaged, so pinned apps and paired devices start empty. Old file: " + aside);
            return null;
        }
    }
    public void Save()
    {
        lock (devices)
        {
            SafeFile.Write(file, JsonSerializer.SerializeToUtf8Bytes(new Settings(Favorites, [], devices, profiles)));
        }
    }
    public string Code()
    {
        lock (devices)
        {
            tries = 5; expires = DateTime.UtcNow.AddMinutes(2);
            pending = number = null;
            return code = RandomNumberGenerator.GetInt32(1000000).ToString("D6");
        }
    }
    static string Hash(string s) => Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(s)));
    public string? Pair(string input, HttpResponse response)
    {
        lock (devices)
        {
            if (DateTime.UtcNow >= expires || tries <= 0) return null;
            tries--;
            if (input != code) return null;
            tries = 0;
            var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
            pending = Hash(token);
            expires = DateTime.UtcNow.AddMinutes(2);
            response.Cookies.Append("__Host-deck", token, new CookieOptions { Path = "/", Secure = true, HttpOnly = true, SameSite = SameSiteMode.Strict, MaxAge = TimeSpan.FromDays(90) });
            return number = RandomNumberGenerator.GetInt32(1000000).ToString("D6");
        }
    }
    public string? Pending() { lock(devices) return DateTime.UtcNow < expires ? number : null; }
    public bool Approve(string input) {
        lock(devices) {
            if(pending == null || number == null || input != Pending()) return false;
            devices[pending] = DateTime.UtcNow.AddDays(90);
            number = pending = null;
            Save();
            return true;
        }
    }
    public bool Allowed(HttpContext ctx)
    {
        lock (devices) return ctx.Connection.LocalPort == 5180 || devices.GetValueOrDefault(Hash(ctx.Request.Cookies["__Host-deck"] ?? "")) > DateTime.UtcNow;
    }
    /// Paired devices are shut out while Windows is locked. The PC itself is behind its own lock screen.
    public bool Blocked(HttpContext ctx) => ctx.Connection.LocalPort != 5180 && SessionLock.Locked;
    public void Revoke() { lock (devices) { devices.Clear(); profiles.Clear(); sessions.Clear(); pending = number = null; tries = 0; Save(); } }
    public Task<object> Snapshot() => Locked(() => Desktop.State(Favorites, Tasks.Current));
}
class Channel(Controller deck, IHubContext<Channel> hub, Research research) : Hub
{
    public override Task OnConnectedAsync()
    {
        _ = Watch(Context, Context.GetHttpContext()!); return Task.CompletedTask;
    }
    async Task Watch(HubCallerContext client, HttpContext ctx)
    {

        string last = "";
        var key=deck.Enter(ctx);
        bool onPc=ctx.Connection.LocalPort==5180;
        int beat=0;
        try
        {
            while (!client.ConnectionAborted.IsCancellationRequested && deck.Allowed(ctx))
            {
                object state = deck.Blocked(ctx) ? new { locked = true } : await deck.Snapshot();
                var current = JsonSerializer.Serialize(state);
                if (last != current) await hub.Clients.Client(client.ConnectionId).SendAsync("state", state);
                last = current;
                // Cosmetic, so a failure must not end the connection.
                if (onPc && beat++ % 4 == 0) try { Taskbar.Dress(); } catch { }
                await Task.Delay(250, client.ConnectionAborted);
            }
        }
        catch (OperationCanceledException) { }
        finally { client.Abort(); deck.Leave(key); }
    }
    public async Task<string?> Act(string command, string id, int value)
    {
        if (!deck.Allowed(Context.GetHttpContext()!)) throw new HubException("Pair again");
        if (deck.Blocked(Context.GetHttpContext()!)) return "Your PC is locked";
        try {
            if(command=="event")return research.OpenEvent(id);
            if(command=="mail")return research.OpenMail(id);
            if(command=="task"){
                if(!deck.Tasks.Mark(id,value==1))return "That task is gone";
                await Clients.Caller.SendAsync("state",await deck.Snapshot());
                return null;
            }
            var result=await deck.Locked(() => deck.Desktop.Act(command,id,value));
            if(result==null && command is "focus" or "volume" or "mute" or "desktop")
                await Clients.Caller.SendAsync("state",await deck.Snapshot());
            return result;
        }
        catch { return "Action unavailable"; }
    }
}

