using Google.Apis.Auth.OAuth2;
using Google.Apis.Auth.OAuth2.Flows;
using Google.Apis.Auth.OAuth2.Responses;
using Google.Apis.Util.Store;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.Json;

sealed class GoogleStore : IDataStore
{
    static readonly string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Deck");
    readonly string file = Path.Combine(root,"google.bin");
    public bool Exists => File.Exists(file);
    public Task ClearAsync(){ File.Delete(file); return Task.CompletedTask; }
    public Task DeleteAsync<T>(string key)=>ClearAsync();
    public async Task StoreAsync<T>(string key,T value){
        var json=Newtonsoft.Json.JsonConvert.SerializeObject(value);
        var bytes=ProtectedData.Protect(System.Text.Encoding.UTF8.GetBytes(json),null,DataProtectionScope.CurrentUser);
        await File.WriteAllBytesAsync(file+".tmp",bytes);
        File.Move(file+".tmp",file,true);
    }
    public async Task<T> GetAsync<T>(string key){
        if(!Exists)return default!;
        var bytes=ProtectedData.Unprotect(await File.ReadAllBytesAsync(file),null,DataProtectionScope.CurrentUser);
        return Newtonsoft.Json.JsonConvert.DeserializeObject<T>(System.Text.Encoding.UTF8.GetString(bytes))!;
    }
}

sealed class Research
{
    public record Client(string ClientId,string ClientSecret);
    public record Mail(string Sender,string Subject,long Time,bool Unread,string Id,[property:System.Text.Json.Serialization.JsonIgnore] string Link);
    public record Event(string Title,string Start,string Id,[property:System.Text.Json.Serialization.JsonIgnore] string Link);
    public string? OpenEvent(string id)=>Open(Current.Events.FirstOrDefault(e=>e.Id==id)?.Link,"This event has changed. Refresh the agenda.");
    public string? OpenMail(string id)=>Open(Current.Mail.FirstOrDefault(m=>m.Id==id)?.Link,"This message is no longer in the preview.");
    static string? Open(string? link,string missing){
        if(link is null)return missing;
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(link){UseShellExecute=true})?.Dispose();
        return null;
    }
    public record View(string Status,Mail[] Mail,Event[] Events,bool MailError=false,bool CalendarError=false);
    static readonly string[] scopes=["https://www.googleapis.com/auth/gmail.metadata","https://www.googleapis.com/auth/calendar.events.readonly"];
    static readonly HttpClient http=new(){Timeout=TimeSpan.FromSeconds(15)};
    readonly SemaphoreSlim mutex=new(1);
    readonly GoogleStore store=new();
    readonly string config=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Deck","google-client.bin");
    UserCredential? user;
    // Address of the linked account, so message links open there and not in the browser's default one.
    string? account;
    public volatile View Current=new("offline",[],[]);
    public bool Configured=>File.Exists(config);
    GoogleAuthorizationCodeFlow.Initializer Init(Client c)=>new(){
        ClientSecrets=new ClientSecrets{ClientId=c.ClientId,ClientSecret=c.ClientSecret},
        Scopes=scopes,DataStore=store
    };
    public async Task Connect(Client? client,CancellationToken cancel)
    {
        if(!await mutex.WaitAsync(0))throw new InvalidOperationException();
        try{
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(cancel);
            timeout.CancelAfter(TimeSpan.FromMinutes(3));
            if(client==null)client=ReadConfig();
            if(!client.ClientId.EndsWith(".apps.googleusercontent.com")||string.IsNullOrWhiteSpace(client.ClientSecret))throw new ArgumentException();
            await store.ClearAsync();
            user=null;account=null;
            Current=new("connecting",[],[]);
            File.WriteAllBytes(config,ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(client),null,DataProtectionScope.CurrentUser));
            user=await GoogleWebAuthorizationBroker.AuthorizeAsync(Init(client),scopes,"desk",true,timeout.Token,store);
            Current=new("loading",[],[]);
        } catch { Current=new("offline",[],[]);throw; }
        finally{mutex.Release();}
    }
    Client ReadConfig()=>JsonSerializer.Deserialize<Client>(ProtectedData.Unprotect(File.ReadAllBytes(config),null,DataProtectionScope.CurrentUser))!;
    public async Task Disconnect(){
        await mutex.WaitAsync();
        try{user=null;account=null;Current=new("offline",[],[]);await store.ClearAsync();File.Delete(config);}
        finally{mutex.Release();}
    }
    public async Task Run(CancellationToken stop){
        try {
            if(Configured && store.Exists){
                var token=await store.GetAsync<TokenResponse>("desk");
                user=new UserCredential(new GoogleAuthorizationCodeFlow(Init(ReadConfig())),"desk",token);
            }
        }catch{Current=new("offline",[],[]);}
        while(!stop.IsCancellationRequested){
            await mutex.WaitAsync(stop);
            try{
                if(user!=null){
                    var bearer=await user.GetAccessTokenForRequestAsync(cancellationToken:stop);
                    if(account is null)try{
                        account=(await Get("https://gmail.googleapis.com/gmail/v1/users/me/profile?fields=emailAddress",bearer,stop)).GetProperty("emailAddress").GetString();
                    }catch(Exception ex) when(ex is not OperationCanceledException || !stop.IsCancellationRequested){}
                    var mail=Inbox(bearer,account,stop);
                    var events=Agenda(bearer,stop);
                    try{await Task.WhenAll(mail,events);}catch{}
                    Current=new("linked",mail.IsCompletedSuccessfully?mail.Result:[],events.IsCompletedSuccessfully?events.Result:[],!mail.IsCompletedSuccessfully,!events.IsCompletedSuccessfully);
                }
            }catch{Current=new("error",[],[]);}
            finally{mutex.Release();}
            for(int i=0;i<60 && Current.Status!="loading";i++)await Task.Delay(1000,stop);
        }
    }
    static async Task<JsonElement> Get(string url,string token,CancellationToken ct){
        using var request=new HttpRequestMessage(HttpMethod.Get,url);
        request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
        using var response=await http.SendAsync(request,ct);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<JsonElement>(ct);
    }
    static async Task<Mail[]> Inbox(string token,string? account,CancellationToken ct){
        const string url="https://gmail.googleapis.com/gmail/v1/users/me/messages";
        var list=await Get(url+"?labelIds=INBOX&maxResults=8&fields=messages(id)",token,ct);
        if(!list.TryGetProperty("messages",out var items))return [];
        return await Task.WhenAll(items.EnumerateArray().Select(async item=>{
            var msg=await Get(url+"/"+item.GetProperty("id").GetString()+"?format=metadata&metadataHeaders=From&metadataHeaders=Subject&fields=id,threadId,internalDate,labelIds,payload(headers)",token,ct);
            return ParseMail(msg,account);
        }));
    }
    internal static Mail ParseMail(JsonElement msg,string? account=null){
        var id=msg.GetProperty("id").GetString()!;
        var thread=msg.TryGetProperty("threadId",out var t)?t.GetString()??id:id;
        var link="https://mail.google.com/mail/"+(account is null?"u/0/":"?authuser="+Uri.EscapeDataString(account))+"#inbox/"+Uri.EscapeDataString(thread);
        var headers=msg.GetProperty("payload").GetProperty("headers");
        string Header(string name)=>headers.EnumerateArray().Where(h=>string.Equals(h.GetProperty("name").GetString(),name,StringComparison.OrdinalIgnoreCase)).Select(h=>h.GetProperty("value").GetString()).FirstOrDefault()??"";
        var from=Header("From");
        var sender=from.Split('<')[0].Trim(' ','"');
        return new(sender.Length==0?from:sender,Header("Subject"),long.Parse(msg.GetProperty("internalDate").GetString()!),msg.GetProperty("labelIds").EnumerateArray().Any(l=>l.GetString()=="UNREAD"),id,link);
    }
    static async Task<Event[]> Agenda(string token,CancellationToken ct){
        var now=Uri.EscapeDataString(DateTime.UtcNow.ToString("O"));
        var result=await Get("https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=6&fields=items(id,htmlLink,summary,start)&timeMin="+now,token,ct);
        if(!result.TryGetProperty("items",out var items))return [];
        return items.EnumerateArray().Select(item=>{
            var start=item.GetProperty("start");
            var when=(start.TryGetProperty("dateTime",out var time)?time:start.GetProperty("date")).GetString()!;
            var link="https://calendar.google.com/calendar/u/0/r/day/"+when[..10].Replace('-','/');
            if(item.TryGetProperty("htmlLink",out var html) && Uri.TryCreate(html.GetString(),UriKind.Absolute,out var uri)
                && uri.Scheme=="https" && uri.IsDefaultPort && uri.UserInfo==""
                && uri.Host is "calendar.google.com" or "www.google.com"
                && uri.AbsolutePath=="/calendar/event")link=uri.AbsoluteUri;
            return new Event(item.TryGetProperty("summary",out var title)?title.GetString()??"Busy":"Busy",
                when,item.GetProperty("id").GetString()!,link);
        }).ToArray();
    }
}
