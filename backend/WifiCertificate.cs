using System.Net;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

static class WifiCertificate
{
    public static X509Certificate2 Load(IPAddress ip)
    {
        using var store = new X509Store(StoreName.My, StoreLocation.CurrentUser);
        store.Open(OpenFlags.ReadWrite);
        var name = $"Deck LAN {ip}";
        foreach (var existing in store.Certificates)
            if (existing.FriendlyName == name && existing.HasPrivateKey &&
                existing.NotAfter > DateTime.Now.AddDays(1)) return existing;

        using var key = RSA.Create(2048);
        var request = new CertificateRequest($"CN={ip}", key, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        var names = new SubjectAlternativeNameBuilder();
        names.AddIpAddress(ip);
        request.CertificateExtensions.Add(names.Build());
        request.CertificateExtensions.Add(new X509BasicConstraintsExtension(false,false,0,true));
        request.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection { new Oid("1.3.6.1.5.5.7.3.1") }, false));
        using var generated = request.CreateSelfSigned(DateTimeOffset.UtcNow.AddMinutes(-5), DateTimeOffset.UtcNow.AddDays(180));
        var cert = X509CertificateLoader.LoadPkcs12(generated.Export(X509ContentType.Pfx), null,
            X509KeyStorageFlags.UserKeySet | X509KeyStorageFlags.PersistKeySet);
        cert.FriendlyName = name;
        store.Add(cert);
        return cert;
    }
}
