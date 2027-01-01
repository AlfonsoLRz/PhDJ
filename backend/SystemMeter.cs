using System.Runtime.InteropServices;

sealed class SystemMeter
{
    [DllImport("kernel32")] static extern bool GetSystemTimes(out ulong idle,out ulong kernel,out ulong user);
    [StructLayout(LayoutKind.Sequential)]
    struct Memory {
        public uint Size,Load;
        public ulong Total,Available,PageTotal,PageFree,VirtualTotal,VirtualFree,Extended;
    }
    [DllImport("kernel32")] static extern bool GlobalMemoryStatusEx(ref Memory memory);
    [DllImport("pdh.dll")] static extern uint PdhOpenQueryW(nint data,nuint context,out nint query);
    [DllImport("pdh.dll",CharSet=CharSet.Unicode)] static extern uint PdhAddEnglishCounterW(nint query,string path,nuint context,out nint counter);
    [DllImport("pdh.dll")] static extern uint PdhCollectQueryData(nint query);
    [DllImport("pdh.dll")] static extern uint PdhCloseQuery(nint query);
    [DllImport("pdh.dll")] static extern uint PdhGetFormattedCounterArrayW(nint counter,uint format,ref uint bytes,out uint count,nint data);
    [StructLayout(LayoutKind.Sequential)]
    struct Item {public nint Name; public uint Status; public double Value;}
    // Aggregate different processes sharing an engine. Independent engines can run in parallel.
    static int? Gpu(nint counter){
        if(counter==0)return null;
        uint bytes=0;
        const uint asDouble=0x200;
        PdhGetFormattedCounterArrayW(counter,asDouble,ref bytes,out _,0);
        if(bytes==0||bytes>16*1024*1024)return null;
        nint buffer=Marshal.AllocHGlobal((int)bytes);
        try{
            if(PdhGetFormattedCounterArrayW(counter,asDouble,ref bytes,out uint count,buffer)!=0)return null;
            var engines=new Dictionary<string,double>();
            for(int i=0;i<count;i++){
                var item=Marshal.PtrToStructure<Item>(buffer+i*Marshal.SizeOf<Item>());
                if(item.Status>1||!double.IsFinite(item.Value))continue;
                string name=Marshal.PtrToStringUni(item.Name)??"";
                var start=name.IndexOf("luid_",StringComparison.OrdinalIgnoreCase);
                if(start<0)continue;
                var engine=name[start..].Split('#')[0];
                engines[engine]=engines.GetValueOrDefault(engine)+item.Value;
            }
            return engines.Count==0?null:(int)Math.Clamp(Math.Round(engines.Values.Max()),0,100);
        }finally{Marshal.FreeHGlobal(buffer);}
    }
    public record Sample(int? Cpu,int? Gpu,int? Memory,double? Used,double? Total);
    public volatile Sample Current=new(null,null,null,null,null);
    public async Task Run(CancellationToken stop){
        nint query=0,counter=0;
        try{
            if(PdhOpenQueryW(0,0,out query)==0 && PdhAddEnglishCounterW(query,@"\GPU Engine(*)\Utilization Percentage",0,out counter)==0)
                PdhCollectQueryData(query);
            GetSystemTimes(out var idle,out var kernel,out var user);
            while(!stop.IsCancellationRequested){
                await Task.Delay(2000,stop);
                int? cpu=null;
                if(GetSystemTimes(out var i,out var k,out var u)){
                    double total=k+u-kernel-user;
                    if(total>0)cpu=(int)Math.Clamp(Math.Round(100*(1-(i-idle)/total)),0,100);
                    (idle,kernel,user)=(i,k,u);
                }
                var mem=new Memory{Size=(uint)Marshal.SizeOf<Memory>()};
                var ok=GlobalMemoryStatusEx(ref mem);
                int? gpu=counter!=0&&PdhCollectQueryData(query)==0?Gpu(counter):null;
                Current=new(cpu,gpu,ok?(int)mem.Load:null,
                    ok?Math.Round((mem.Total-mem.Available)/1073741824d,1):null,
                    ok?Math.Round(mem.Total/1073741824d,1):null);
            }
        }finally{if(query!=0)PdhCloseQuery(query);}
    }
}
