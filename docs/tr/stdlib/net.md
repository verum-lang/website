---
sidebar_position: 1
title: net
description: "Verum ağ ve platform çalışma zamanı arayüzleri üzerinden TCP, UDP, HTTP, TLS ve DNS."
status: partial
locale: "tr"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/tr/docs/stdlib/net"
---

# `core.net` — Ağ İletişimi {#core-net-networking}

Ağ API'leri Verum'un sistem arayüzünü kullanır. Konak yorumlayıcı işleyicileri
Rust `std::net` ve libc kullanabilir; üretilen AOT ağ kodu ise katı
libc'siz hedef sınırına uymak zorundadır. Her iki yol da aynı API semantiğini
uygulamalıdır.
Bkz. [konak ve AOT bağımlılık gereksinimleri](/tr/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse`, bir URL'yi bileşenlerine ayrıştırır. `host()`
yöntemi, yetki (authority) bölümünden ana bilgisayar adını (host) döndürür.
`https://user@example.org:443/path` gibi bir URL için döndürülen ana bilgisayar
`example.org` olur. Yetki bölümü olmayan bir URL `None` döndürür. Genel URL
türü için `Url` türünü, HTTP istemcisinin URL türü için ise `HttpUrl` türünü
`core.net` üzerinden bağlayın (`mount`).

Ayrıştırılmış URL ayrıca `scheme()` üzerinden küçük harfli şemasını ve
`port()` üzerinden açık sayısal portunu sunar. URL portu belirtmediğinde
port değeri `None` olur.

`core.net.http.HttpClient` protokolünü uygulayan bir HTTP aktarım katmanı,
isteği `request.into_parts()` ile tüketebilir. Döndürülen demet (tuple);
yöntem, URL, HTTP sürümü, başlıklar ve isteğe bağlı sahipli gövdeyi içerir.
`None` ile açıkça sağlanan boş gövde birbirinden ayırt edilebilir kalır.

Bir `core.net.http.Cookie` değerini klonlamak, isteğe bağlı `SameSite`
ilkesini korur. İlkesi olmayan bir çerez, `to_set_cookie_header()` çıktısından
bu özniteliği çıkarır. Açık `SameSite.None` değeri `SameSite=None` üretir.
`SameSite.Lax` ve `SameSite.Strict` kendi karşılık gelen başlık değerlerini
korur.

## DNS kayıtları {#dns-records}

`core.net.dns.DnsRecord.record_type()`, `A`, `AAAA` veya `MX` gibi kaydın
kısa adını içeren sahipli bir `Text` döndürür. Bu etiket, kayıt kapsam
dışına çıktıktan sonra da kullanılabilir kalır.

## TCP bağlantı zaman aşımı {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)`, bir
`ToSocketAddrs` uç noktası ve milisaniye cinsinden pozitif bir zaman aşımı
kabul eder. Aday bağlantılar tek bir monoton bütçeyi paylaşır. Eşzamanlı
ad çözümlemesi de bu bütçeden tüketir ve süre dolduktan sonra dönebilir.
Başarılı bir çağrı, standart `Read` ve `Write` protokollerini destekleyen
engelleyici (blocking) bir akış döndürür.

Bir `SocketAddr`, `with_port(port)` çağrıldığında IP adresini, IPv6 akış
bilgisini ve arayüz kapsamını korur. Portlar 0 ile 65535 arasındadır.
Yeni bir soket bağlarken uygun bir port istemek için `address.with_port(0)`
kullanın.

## Soket zaman aşımları ve trafik sınıfı {#socket-timeouts-and-traffic-class}

TCP akışlarında ve UDP soketlerinde `set_read_timeout` ve `set_write_timeout`
her seferinde tek bir yönü etkiler. İlgili zaman aşımını temizlemek için
`Maybe.None` geçin. Windows'ta zaman aşımı işaretsiz 32 bitlik milisaniye
değerine sığmalıdır.

UDP için `set_ip_tos` ve `set_ipv6_tclass` giden trafik sınıfını talep eder.
Karşılık gelen `set_ip_recvtos` ve `set_ipv6_recvtclass` çağrıları ise gelen
datagramlar için yardımcı veri talep eder. Her sonucu denetleyin. Bir soket
sağlayıcısı bir seçeneği reddedebilir. Başarılı bir istek tek başına bir
eşin aldığı trafik sınıfını garanti etmez.

## Soket sahipliği {#socket-ownership}

Bir `TcpStream` veya `UdpSocket`, kendi soket tutamacına sahiptir. Linux ve
macOS'ta `try_clone()`, aynı uç noktaya ikinci bir tutamaç döndürür. Her
tutamaç bağımsız olarak kapanır; bu nedenle kopya, orijinal kapsam dışına
çıktıktan sonra da gönderim ve alım yapabilir. Windows'ta her iki yöntem de
`Unsupported` türünde bir G/Ç hatası döndürür.

`TcpListener` ve `UnixListener` afin (affine) türlerdir. Bir dinleyiciyi
taşımak sahipliği aktarır. Sahibini düşürmek (drop) tanımlayıcısını kapatır.
`as_raw_fd()` tarafından döndürülen değer ödünç alınmıştır. Başka bir
sahibe bağımsız olarak kapatılabilir bir tutamaç vermeden önce onu çoğaltın.

## Devralınan dinleyiciler {#inherited-listeners}

Linux ve macOS'ta, tanımlayıcıları yeniden kullanmadan veya iş parçacığı
başlatmadan önce başlangıçta `core.net.shutdown.listen_fds()` çağırın.
`LISTEN_PID` değerini geçerli süreçle karşılaştırır ve pozitif bir ondalık
`LISTEN_FDS` okur. Denetleyici `LISTEN_PIDFDID` sağlıyorsa, süreç Linux
pidfd kimliğini de doğrulayabilmelidir. Başarılı bir çağrı, 3'ten başlayarak
duyurulan her tanımlayıcıda close-on-exec bayrağını etkinleştirir. Daha
sonraki bir tanımlayıcıda oluşan bir hata, önceki tanımlayıcıları close-on-exec
olarak işaretlenmiş bırakabilir.

`listen_fd(index)` sıfır tabanlı bir konumu arar. Herhangi bir tanımlayıcıyı
kapatmadan önce tüm konumları alın. Ortam korunur ve yinelenen aramalar aynı
tanımlayıcı numarasını döndürür.

`core.net.shutdown.tcp_listener_from_raw_fd(fd)` veya
`core.net.shutdown.unix_listener_from_raw_fd(fd)` işlevlerini bir `unsafe`
bloğu içinde yalnızca tanımlayıcıya münhasıran sahipseniz ve eşzamanlı
kapatmayı veya değiştirmeyi önleyebiliyorsanız kullanın. İşlev soket
ailesini, akış türünü ve dinleme durumunu denetler ve close-on-exec'i
etkinleştirir. Başarı durumunda yalnızca döndürülen dinleyiciyi kullanın.
`Err(IoError)` durumunda tanımlayıcının sahibi hâlâ sizsinizdir. Unix
dinleyici adresleri UTF-8 olarak temsil edilebilir olmalıdır. Diğer
platformlarda bu işlevler desteklenmeyen işlem hatası döndürür.

## Unix alan akışları {#unix-domain-streams}

Linux ve macOS'ta `core.net.unix.UnixListener.bind(&path)`, yerel bir akış
dinleyicisi oluşturur. İstemci `UnixStream.connect(&path)` kullanır. Hem
`listener.accept()` hem de `listener.accept_async().await`, eş akışı ve
isteğe bağlı yol adını döndürür. Bu adı yeniden kullanmanız gerekirse,
dinleyiciyi kapattıktan sonra dosya sistemi soketinin yol adını kaldırın.

`UnixStream.read_async(&mut bytes).await`, okuma için yer ayrılmış bir
`List<Byte>` listesinin sonuna ekleme yapar. Sonuç, eklenen bayt sayısını
verir. Eş taraf `shutdown(ShutdownKind.Write)` çağırdıktan sonra, daha
önce gönderilen baytlar tüketildiğinde okuma sıfır döndürür.

Bağlı eş için çekirdeğe sorgu yapmak üzere `stream.peer_cred()` kullanın.
Başarılı bir sonuç; süreç kimliği (`pid: Int32`), etkin kullanıcı kimliği
(`uid: UInt32`) ve etkin grup kimliği (`gid: UInt32`) içeren bir `PeerCred`
kaydı döndürür. Negatif bir PID bilinmeyen bir süreci gösterir. Kimlik
denetimi yaparken sorgunun sonucunu kullanın. Uygulama kodu rastgele
sayılarla kayıtlar oluşturabilir.

### Dosya tanımlayıcılarını aktarma {#passing-file-descriptors}

`core/net/unix.vr` içindeki `SCM_RIGHTS` uygulaması little-endian 64 bit
Linux ve macOS'u hedefler. Her iki yöntem de `Result<Int, FdPassingError>`
döndürür. Tanımlayıcı türü için `core.sys.common.FileDesc` kullanın.
Sayı, aktarılan yük baytlarının sayısını verir. Boş olmayan bir bayt
dilimi sağlayın. Her çağrı en fazla 4096 bayt ve 253 tanımlayıcı işler.

- `stream.send_fds(buf, fds)`, bir `&[Byte]` ve bir `&[FileDesc]` ödünç alır.
  Gönderici sahipliği korur. Pozitif bir kısa yazmadan (short write) sonra,
  tanımlayıcıları tekrarlamadan kalan baytları gönderin.
- `stream.recv_fds(buf, fds)`, bir `&mut [Byte]` içine yazar ve yeni
  tanımlayıcıları bir `&mut List<FileDesc>` sonuna ekler. Çağıran her yeni
  tanımlayıcının sahibidir ve onu tam olarak bir kez kapatmalıdır. Eş
  yalnızca veri gönderirse liste değişmeden kalır. `Ok(0)` akışın sonunu
  gösterir.

Linux tanımlayıcıları kurarken close-on-exec ayarlar. macOS'ta ise
`recv_fds` bu bayrağı alımdan sonra ayarlar. Bir alt sürecin bu aralıkta
tanımlayıcıları devralmasını önlemek için çağrıyı `fork` ve `exec` ile
sıralayın.

Bir alım hatasında yöntem, kurtardığı tanımlayıcıları kapatır ve mevcut
girdilere dokunmaz. Soket, ilişkili baytları zaten tüketmiş olabilir.

| `FdPassingError` varyantı | Anlamı |
| --- | --- |
| `Os(code)` | Bir sistem çağrısı platformun `errno` değeriyle başarısız oldu. |
| `Malformed(message)` | Boş bir bayt dilimi veya çok fazla tanımlayıcı dahil olmak üzere geçersiz girdi veya denetim verisi. |
| `ControlBufferTooSmall { need, have }` | Genel alanlar bayt cinsinden gerekli ve kullanılabilir alanı verir. Kesilmede `need` bir alt sınır olabilir. |
| `NotImplemented(message)` | Derleme, bu hedef için tanımlayıcı aktarımından yoksun. |

Canlı soket denetimleri, paketlenmiş macOS yorumlayıcısı üzerinden tanımlayıcı
aktarımını kapsar. Linux yürütmesi ve yerel ikili dosyalar doğrulanmamış
durumdadır.

## TLS aktarımı {#tls-transport}

`core.net.tls`, harici bir C TLS kütüphanesi veya ayrı bir konak TLS
sağlayıcısı gerektirmeden [`core.net.tls13`](/tr/docs/stdlib/net/tls/)
(RFC 8446) üzerinde saf Verum ile TLS 1.3 aktarımı uygular.
`SystemCerts.load()`, güvenilen kök sertifikaları `SSL_CERT_FILE`
ortam değişkeninden (ayarlı ve okunabilir olduğunda) ve macOS, Linux,
Windows ile FreeBSD'deki işletim sisteminin kanonik PEM paketlerinden yükler.

`core.net.tls.TlsStream.connect`, bağlı bir TCP akışını, sunucu adını
(SNI) ve istemci `TlsConfig` yapılandırmasını tüketir. Sunucu ise akışını
ve kimlik içeren bir yapılandırmayı (`with_identity`) `TlsStream.accept`'e
iletir. `TlsConfig.is_server()` yapılandırılan rolü bildirir. Kurulmuş bir
akış `local_addr()` üzerinden yerel adresini sunar ve `set_read_timeout()`
aracılığıyla bir soket zaman aşımını kabul eder.

MySQL ve PostgreSQL bağdaştırıcıları şifreli G/Ç'ye yalnızca el sıkışma
başarılı olduktan sonra geçer. Weft'in `Server.serve_tls` yöntemi TCP
bağlantılarını kabul eder ve HTTP'yi çağırmadan önce her birini saf Verum
TLS 1.3 sunucu el sıkışmasından geçirir.

## Ayrıca bakınız {#see-also}

- **[`core.net.tls13`](/tr/docs/stdlib/net/tls/)** — saf Verum TLS 1.3 protokol
  motoru (RFC 8446).
- **[`core.net.quic`](/tr/docs/stdlib/net/quic/)** — saf Verum QUIC v1 aktarımı
  (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/tr/docs/stdlib/net/http3/)** — saf Verum
  HTTP/3 ve QPACK (RFC 9114 / 9204).
- **[`core.net.http2`](/tr/docs/stdlib/http2)** — saf Verum HTTP/2 çerçeveleme,
  HPACK ve akış kontrolü.
- **[io](/tr/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite` protokolleri.
- **[async](/tr/docs/stdlib/async)** — ağ G/Ç'sini süren yürütücü (executor).
- **[sys](/tr/docs/stdlib/sys)** — ağ yığınının altındaki V-LLSI sistem çağrıları.
- **[encoding](/tr/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/tr/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / parola özetleme / CSPRNG belirteçleri /
  HPKE / Merkle.
- **[Weft ters vekil sunucu](/tr/docs/stdlib/net/weft/overview)** —
  bağlantı havuzu, sağlık denetimi, yük dengeleyici, devre kesici,
  yeniden deneme ve hız sınırlayıcı ara katmanı.
