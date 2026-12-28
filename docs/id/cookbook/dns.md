---
title: Pencarian DNS
description: Resolusi nama host — A, AAAA, MX, TXT, SRV, CNAME, PTR — dengan pencarian async dan resolver kustom.
locale: "id"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/id/docs/cookbook/dns"
---

# Pencarian DNS {#dns-lookup}

Verum menyediakan klien DNS murni-Verum (RFC 1035 melalui UDP dengan fallback TCP)
yang implementasi protokolnya tidak memerlukan `getaddrinfo` milik libc.
Jalur soket interpreter host di bawahnya dapat menggunakan libc; transpor AOT
yang dihasilkan harus mematuhi [batas target yang ketat](/id/docs/architecture/no-libc-architecture).
Fungsi bebas async berpartisipasi dalam runtime async serta menghormati
batas waktu dan konkurensi terstruktur.

## Mulai cepat {#quick-start}

Konfigurasikan `Resolver` murni-Verum kustom dan periksa nilai `DnsRecord` bertipe
secara luring tanpa ketergantungan jaringan eksternal:

```verum
mount core.net.addr.{Ipv4Addr};
mount core.net.dns.{DnsRecord, Resolver};

fn main() {
    let _resolver = Resolver.new()
        .nameserver(&"1.1.1.1")
        .timeout_ms(2500)
        .retries(2);

    let rec = DnsRecord.A(Ipv4Addr.new(127, 0, 0, 1));
    assert_eq(rec.record_type(), "A");
    assert_eq(rec.value_string(), "127.0.0.1");
    print(f"dns ok: {rec.record_type()} -> {rec.value_string()}");
}
```

## Resolusi maju {#forward-resolution}

```verum
mount core.net.*;

async fn print_ips(host: &Text) {
    match lookup_host_async(host).await {
        Result.Ok(addrs) => {
            for a in &addrs { print(f"{host} -> {a}"); }
        }
        Result.Err(e) => eprint(f"dns: {e:?}"),
    }
}
```

Keluaran:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` mengembalikan rekaman A sekaligus AAAA sebagai
`List<IpAddr>`. Fungsi khusus-keluarga bersifat sinkron — tidak ada
`lookup_host_v4_async` atau `lookup_host_v6_async`:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

Permukaan async dari `core.net.dns` terdiri atas tiga fungsi bebas —
`lookup_host_async`, `lookup_addr_async`, dan `resolve_async`. Setiap
fungsi lain dalam modul tersebut, termasuk setiap metode `Resolver`, bersifat
sinkron.

## Resolusi balik (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Keluaran: 1.1.1.1 -> one.one.one.one
```

Pencarian PTR dibatasi lajunya oleh sebagian besar resolver publik. Lakukan percobaan ulang dengan
backoff jika Anda membutuhkan resolusi balik massal — lihat
[Resilience](/id/docs/cookbook/resilience).

## Resolusi untuk `connect()` {#resolve-for-connect}

```verum
mount core.net.{SocketAddr, TcpStream, resolve_async};

async fn connect_first() -> Result<TcpStream, Text> {
    let addrs: List<SocketAddr> = resolve_async(&"example.com", 443)
        .await
        .map_err(|e| f"{e}")?;

    TcpStream.connect_async(addrs[0])
        .await
        .map_err(|e| f"{e}")
}
```

`TcpStream.connect_async` bersifat generik atas target `ToSocketAddrs` mana pun,
sehingga pada sebagian besar kode Anda tidak perlu memanggil `resolve_async` secara langsung:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Resolusi DNS implisit + hubungkan:
    TcpStream.connect_async("example.com:443").await
}
```

Di balik layar, `ToSocketAddrs` meresolusi nama host, mencoba setiap
alamat hasil secara berurutan, dan mengembalikan soket pertama yang berhasil.

### Koneksi happy-eyeballs {#happy-eyeballs-connect}

:::caution{title="Tidak tersedia"}
Happy-eyeballs (RFC 8305 — memperlombakan IPv4 dan IPv6 dengan keunggulan awal bagi
IPv6) belum diimplementasikan. Baik `TcpStream.connect_happy_eyeballs_async`
maupun `HappyEyeballsOptions` tidak ada di `core.net`.

`TcpStream.connect` dan `TcpStream.connect_async` meresolusi melalui
`ToSocketAddrs` dan mencoba alamat yang dikembalikan secara berurutan:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Karena penelusurannya berurutan, alamat yang tidak terjangkau menanggung penuh
batas waktu koneksinya sebelum alamat berikutnya dicoba. Jika Anda memerlukan
perlombaan alamat secara paralel, perlombakan koneksi kandidat secara eksplisit dengan
`select`.
:::

## Resolver kustom {#custom-resolver}

Gunakan `Resolver` ketika Anda membutuhkan:

- Sekumpulan nameserver tertentu.
- Batas waktu atau anggaran percobaan ulang selain bawaan.
- Tipe rekaman selain A dan AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // UDP terlebih dahulu, fallback TCP saat terpotong
        .search_domain("corp.internal")
        .ndots(1)
}
```

Permukaan pembangun (builder) pada `Resolver` adalah `new`, `system`, `nameserver`,
`nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots`,
dan `use_tcp`. Validasi DNSSEC dan caching per resolver tidak
disertakan.

### Tipe rekaman {#record-types}

Semua metode kueri pada `Resolver` bersifat **sinkron**. Tidak satu pun dari ketiga
fungsi bebas async (`lookup_host_async`, `lookup_addr_async`,
`resolve_async`) menerima `Resolver`. Panggil metode-metode ini secara langsung atau
alihkan dari eksekutor async dengan `spawn_blocking`:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA sekaligus
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (prioritas, exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — nama layanan lengkap yang dirangkai; mengembalikan (prioritas, bobot, port, target)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — pencarian balik
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME dan SOA tidak memiliki metode bantu khusus; minta keduanya melalui
metode umum `query`.

### Tipe kueri sembarang {#arbitrary-query-type}

```verum
mount core.net.{DnsError, DnsRecord, DnsRecordEntry, DnsRecordType, Resolver};

fn dump_records(resolver: &Resolver) -> Result<(), DnsError> {
    let entries: List<DnsRecordEntry> = resolver.query(&"example.com", DnsRecordType.A)?;

    for entry in &entries {
        print(f"ttl={entry.ttl}");
        match &entry.record {
            DnsRecord.A(addr)                    => print(f"A {addr}"),
            DnsRecord.AAAA(addr)                 => print(f"AAAA {addr}"),
            DnsRecord.CNAME(name)                => print(f"CNAME {name}"),
            DnsRecord.MX { priority, exchange }  => print(f"MX {priority} {exchange}"),
            DnsRecord.TXT(text)                  => print(f"TXT {text}"),
            DnsRecord.NS(host)                   => print(f"NS {host}"),
            DnsRecord.PTR(name)                  => print(f"PTR {name}"),
            DnsRecord.SRV { priority, weight, port, target } => {
                print(f"SRV {priority} {weight} {target}:{port}");
            }
            DnsRecord.SOA { mname, serial, .. }  => print(f"SOA {mname} {serial}"),
        }
    }
    Result.Ok(())
}
```

`DnsRecordType` memiliki sepuluh varian: `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA`, dan `ANY`. Setiap `DnsRecordEntry` memasangkan
`record: DnsRecord` dengan `ttl: Int`-nya dalam detik.

## Caching {#caching}

:::caution{title="Tidak ada cache DNS bawaan"}
`core.net.dns` tidak memelihara cache respons internal. Setiap panggilan
ke `lookup`, `query`, atau fungsi pencarian bebas menanyakan nameserver
secara langsung.

Jika aplikasi Anda membutuhkan caching DNS, simpan hasilnya di cache Anda sendiri
(misalnya, dikunci oleh `(hostname, DnsRecordType)` dan kedaluwarsa menggunakan bidang
`ttl` yang dikembalikan pada setiap `DnsRecordEntry`).
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Tidak tersedia"}
`core.net.dns` tidak menyertakan transpor DNS-over-HTTPS (DoH).
`Resolver` berkomunikasi melalui UDP biasa dengan fallback TCP (atau TCP secara langsung
melalui `.use_tcp(true)`). Jika Anda memerlukan DoH, enkode pesan wire dan kirimkan
permintaan HTTPS menggunakan [`Http1Client`](/id/docs/cookbook/http-client) ke
titik akhir DoH pilihan Anda.
:::

## Pembantu validasi {#validation-helpers}

`core.net.dns` mengekspor `is_ip_address(&Text) -> Bool` dan
`is_valid_domain(&Text) -> Bool` sehingga Anda dapat menghindari pengiriman kueri DNS
untuk literal IP atau nama host yang cacat:

```verum
mount core.net.{
    DnsError, IpAddr, Ipv4Addr, Ipv6Addr,
    is_ip_address, is_valid_domain, lookup_host_async,
};

fn parse_ip_literal(input: &Text) -> Maybe<IpAddr> {
    if let Result.Ok(v4) = Ipv4Addr.parse(input) {
        return Maybe.Some(IpAddr.V4(v4));
    }
    if let Result.Ok(v6) = Ipv6Addr.parse(input) {
        return Maybe.Some(IpAddr.V6(v6));
    }
    Maybe.None
}

fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) && is_valid_domain(input) && input.len() <= 253
}

async fn resolve_or_parse(host: &Text) -> Result<List<IpAddr>, DnsError> {
    if should_resolve(host) {
        lookup_host_async(host).await
    } else if let Maybe.Some(ip) = parse_ip_literal(host) {
        Result.Ok([ip])
    } else {
        Result.Err(DnsError.InvalidName)
    }
}
```

## Resolusi massal dengan tekanan balik {#bulk-resolution-with-backpressure}

Untuk meresolusi banyak nama host secara konkuren tanpa membebani
nameserver secara berlebihan, batasi konkurensi dengan `core.async.semaphore.AsyncSemaphore`
di dalam `nursery` dan lindungi map keluaran bersama dengan `Mutex`:

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.net.{IpAddr, lookup_host_async};
mount core.sync.Mutex;

async fn resolve_many(hosts: &List<Text>, concurrency: Int) -> Map<Text, List<IpAddr>> {
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out: Shared<Mutex<Map<Text, List<IpAddr>>>> = Shared.new(Mutex.new(Map.new()));

    nursery(on_error: wait_all) {
        for host in hosts {
            let sem_ref = sem.clone();
            let out_ref = out.clone();
            let host_owned = host.clone();
            spawn {
                if let Result.Ok(_permit) = sem_ref.acquire().await {
                    let ips = match lookup_host_async(&host_owned).await {
                        Result.Ok(found) => found,
                        Result.Err(_) => List.new(),
                    };
                    let mut guard = out_ref.lock().unwrap();
                    guard.insert(host_owned, ips);
                }
            };
        }
    }

    let guard = out.lock().unwrap();
    guard.clone()
}
```

## Galat DNS {#dns-errors}

`core.net.dns.DnsError` mendefinisikan 13 varian:

| Varian `DnsError` | Arti |
|---|---|
| `NotFound` | Domain tidak ada (`NXDOMAIN`). |
| `HostNotFound` | Host tidak dapat ditemukan. |
| `TryAgain` | Kegagalan pencarian sementara; aman untuk dicoba ulang. |
| `NoRecovery` | Galat resolver yang tidak dapat dipulihkan. |
| `NoData` | Nama domain valid, tetapi tidak ada rekaman untuk tipe yang diminta. |
| `Timeout` | Tidak ada respons yang diterima dalam batas waktu yang dikonfigurasi. |
| `ServerError` | Galat nameserver (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Nama domain tidak valid secara sintaksis. |
| `InvalidResponse` | Respons DNS cacat (`FORMERR` atau kegagalan dekode). |
| `NetworkError(Text)` | Kegagalan soket atau jaringan yang mendasarinya. |
| `Truncated` | Respons UDP terpotong (bendera `TC`) dan memerlukan TCP. |
| `Refused` | Nameserver menolak kueri (`REFUSED`). |
| `Other(Text)` | Kegagalan DNS lainnya dengan pesan deskriptif. |

## Pengujian {#testing}

:::caution{title="Tidak ada konteks tiruan bawaan"}
`core.net.dns` tidak menyediakan `MockResolver`, dan `Resolver` adalah nilai
biasa, bukan `context` injeksi dependensi.
:::

Arahkan `Resolver` ke nameserver tiruan pada loopback untuk pengujian
luring:

```verum
mount core.net.{Ipv4Addr, Resolver};

fn test_loopback_resolver() {
    let resolver = Resolver.new()
        .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
        .timeout_ms(200)
        .retries(0)
        .use_tcp(false);

    match resolver.lookup(&"example.com") {
        Result.Ok(ips) => assert(ips.len() > 0),
        // Terhadap port loopback yang tidak terikat, OS dapat mengembalikan galat
        // jaringan alih-alih `Timeout`; tangani varian galat yang sebenarnya.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Fungsi bebas (`lookup_host`, `lookup_addr`, `resolve`, dan padanan
`_async`-nya) membaca konfigurasi resolver sistem dan tidak dapat
dialihkan ke nameserver tiruan; gunakan `Resolver` yang terkonfigurasi ketika
pengujian harus tetap berada di luar jaringan publik.

## Lihat juga {#see-also}

- **[`stdlib/net`](/id/docs/stdlib/net)** — API resolver lengkap dan tipe
  rekaman.
- **[Server gema TCP](/id/docs/cookbook/tcp)** — menggunakan resolusi
  `ToSocketAddrs`.
- **[Klien HTTP](/id/docs/cookbook/http-client)** — menggunakan resolusi DNS
  di balik layar.
- **[Resilience](/id/docs/cookbook/resilience)** — pola percobaan ulang dan pemutus
  sirkuit di sekitar panggilan jaringan.
