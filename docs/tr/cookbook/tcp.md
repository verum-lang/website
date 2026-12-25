---
title: TCP yankı sunucusu
description: Eksiksiz bir engelleyici yankı sunucusu ve istemcisi, bayt akışı çerçeveleme, kısmi G/Ç ve soket hataları.
locale: "tr"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/tr/docs/cookbook/tcp"
---

# TCP yankı sunucusu {#tcp-echo-server}

TCP sıralı bir bayt akışı taşır. Tek bir yazma işlemi birkaç okumada
gelebilir ve birkaç yazma işlemi tek bir okumada gelebilir. Bir uygulama
protokolü kendi mesaj sınırlarını belirtmelidir.

Aşağıdaki programlar engelleyici (blocking) soketler kullanır ve tek bir
bağlantıyı işler. Taşıma davranışını anlamak için bir başlangıç noktasıdırlar.
Eşzamanlı kabul, istek zaman aşımları, iptal ve boşaltma (draining) ek
sunucu mantığı gerektirir; bkz. [Weft dinleyicisi](/tr/docs/stdlib/net/weft/listener).

Eşzamansız bir dinleyici için `accept_async().await` tek bir bağlantıyı
bekler. Bir yürütücünün veya `select` kolunun kabulü açıkça yoklaması
gerektiğinde `accept_future()` kullanın. Boş bir dinleyici `Pending` döndürür.
Bekleyen future'ı düşürmek dinleyiciyi açık ve kuyruktaki bağlantıları
sonraki kabuller için kullanılabilir bırakır. `Ready` sonrasında bir
sonraki bağlantı için yeni bir future oluşturun — tamamlanmış bir
`TcpAcceptFut`'u yeniden yoklamak paniğe yol açar. İptale duyarlı kabuller
için `accept_cancellable(&token)` kullanın.

## Sunucu {#server}

Bu eksiksiz programı bir cog'un `src/main.vr` dosyasına kaydedin ve
`verum run --tier interpret` komutunu çalıştırın. Geri döngü (loopback)
arayüzüne bağlanır, bir istemci kabul eder, alınan her parçayı yankılar
ve istemci yazma tarafını kapattığında çıkar.

```verum
mount core.net.tcp.{TcpListener, TcpStream};
mount core.io.protocols.{Read, Write, StreamError};

fn echo_once() -> Result<(), StreamError> {
    let listener = TcpListener.bind("127.0.0.1:7777")?;
    print("listening on 127.0.0.1:7777");
    let (accepted, _) = listener.accept()?;
    let mut stream: TcpStream = accepted;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;

    let mut buffer: List<Byte> = List.with_capacity(4096);
    while buffer.len() < 4096 { buffer.push(0); }
    loop {
        let count = stream.read(buffer.as_mut_slice())?;
        if count == 0 { break; }
        stream.write_all(&buffer.as_slice()[..count])?;
    }
    Result.Ok(())
}

fn main() {
    echo_once().unwrap();
}
```

`read` yalnızca ilk `count` baytı ilklendirir. Sunucu arabelleğin
kullanılmayan kalan kısmını değil, bu ön eki yazar. Bellek gereksinimi
bağlantı sırasında gönderilen bayt sayısıyla büyümez.

## İstemci {#client}

Sunucu beklerken bu ikinci eksiksiz programı başka bir cog'dan çalıştırın:

```verum
mount core.net.tcp.{TcpStream, Shutdown};
mount core.io.protocols.{Read, Write, StreamError};

fn ping() -> Result<(), StreamError> {
    let mut stream = TcpStream.connect("127.0.0.1:7777")?;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;
    stream.write_all("ping\n".as_bytes())?;
    stream.shutdown(Shutdown.Write)?;

    let mut reply: [Byte; 5] = [0; 5];
    stream.read_exact(&mut reply[..])?;
    assert_eq(Text.from_utf8(&reply[..]).unwrap(), "ping\n");
    Result.Ok(())
}

fn main() {
    ping().unwrap();
    print("echo received");
}
```

İstemci yanıt uzunluğunu bildiği için `read_exact` kullanır. Yazma yarısını
kapatmak sunucuya girdi sonunu bildirirken okuma yarısını yanıtı için
açık bırakır. Bağlantıları açık tutan bir protokolün bunun yerine uzunluk
ön eki veya sınırlayıcı gibi başka bir sınıra ihtiyacı vardır.

## Kısmi işlemler ve boş arabellekler {#partial-operations-and-empty-buffers}

`write`, taşıma katmanı tarafından kabul edilen bayt sayısını döndürür.
Bu sayı sağlanan dilimden daha küçük olabilir (tek bir engelleyici çağrı,
sistem çağrısı başına en fazla 4096 bayt hazırlar). `Write.write_all` tüm
baytlar yazılana veya bir hata oluşana kadar işlemi yineler; sıfır ilerlemeli
bir yazma `WriteZero` döndürür. Başarılı yazma, uzak uygulamanın veriyi
işlediği veya kalıcı hale getirdiği anlamına değil, yerel taşıma katmanının
veriyi kabul ettiği anlamına gelir.

`read` istenenden daha az bayt döndürebilir. Boş olmayan bir hedefte `Ok(0)`,
eşin yazma tarafını kapattığı anlamına gelir. Boş bir hedef de sıfır
döndürür ve bu nedenle bağlantının kesildiğini saptamak için kullanılamaz.
`Read.read_exact` hedefin tamamını doldurur veya beklenmeyen girdi sonu
durumunda `UnexpectedEof` dahil olmak üzere bir hata raporlar.

Eşzamanlı işlemler, `List<Byte>` içindeki dilimler ve sabit diziler dahil
olmak üzere bayt dilimlerini kabul eder. Gözlemlenebilir birimleri,
kapsayıcının iç temsilinden bağımsız olarak bayttır. Sıfır baytlar dahil
olmak üzere ikili veriler metin üzerinden dönüştürülmemelidir.

## Zaman aşımları ve hata işleme {#timeouts-and-error-handling}

`set_read_timeout` ve `set_write_timeout` `Maybe.Some(milliseconds)`
kabul eder; `Maybe.None` karşılık gelen soket zaman aşımını devre dışı
bırakır. Bunlar tekil engelleyici işlemler üzerindeki soket düzeyinde
sınırlardır. Tüm bir istek üzerinde son tarih (deadline) dayatmazlar. İlk
bağlantı el sıkışmasının kendisini sınırlamak için, çözümlenen uç noktalar
arasında tek bir milisaniye bütçesi uygulayan (eşzamanlı adres çözümleme
bütçeye dahildir) ve engelleyici bir `TcpStream` döndüren
`TcpStream.connect_timeout(address, timeout_ms)` kullanın.

Hatalar `StreamError` değerleridir (`core.io` içinde `IoError` olarak
yeniden dışa aktarılır). Bir `IoErrorKind` elde etmek için `error.kind()`
metodunu inceleyin; hayali `IoError.Timeout` veya `IoError.Cancelled`
varyantları üzerinde örüntü eşleme yapmayın. Soket zaman aşımları işletim
sistemine bağlı olarak `WouldBlock` veya `TimedOut` olarak ortaya çıkabilir.

| Hata türü | Anlamı ve yanıt |
|---|---|
| `WouldBlock`, `TimedOut` | Soketin çalışma kısıtları içinde ilerleme yok. Uygulamanın yeniden deneme veya son tarih politikasını uygulayın. |
| `ConnectionReset`, `BrokenPipe` | Bağlantı denenmiş işlem için artık kullanılabilir değil. O oturumu sonlandırın. |
| `ConnectionRefused` | Hedef bağlantıyı reddetti. Yeniden denemeleri ve geri çekilmeyi (backoff) sınırlayın. |
| `AddrInUse` | Bağlanma adresi dolu. Uygun bir adres seçin veya dinleyici paylaşımını kasıtlı olarak yapılandırın. |
| `Interrupted` | Bir sistem çağrısı kesintiye uğradı. Yalnızca uygulama işleme hala izin veriyorken yeniden deneyin. |
| `UnexpectedEof` | Eş, `read_exact` tamamlanmadan önce akışı sonlandırdı. Mesajı kesilmiş (truncated) olarak ele alın. |

## Soket seçenekleri ve eşzamanlı servisler {#socket-options-and-concurrent-services}

`set_nodelay(true)` Nagle algoritmasını devre dışı bırakır. Bunu protokolün
gecikme ve paket boyutu gereksinimlerine göre seçin. `set_keepalive(true)`
TCP keepalive'ı etkinleştirir; uygulama son tarihlerinin yerini almaz.

`TcpListener` ve `TcpStream`, bağlı soketlerinin sahibi olan `affine`
kaynak türleridir. Her iki tutamacı da değer olarak geçirmek sahipliği
aktarır; bağlantıları kabul etmek veya `local_addr()`'yi incelemek için
bir dinleyiciyi ödünç alın. Sahibini düşürmek alttaki dosya tanımlayıcısını
kapatır.

Bekleme kuyruğu (backlog) ve dinleyici paylaşımı bağlama anında
`TcpListener.bind_with_backlog(address, backlog)` (varsayılan backlog
1024'tür) veya `TcpListener.bind_reuseport(address)` ile seçilir. Dinleme
backlog'u etkin uygulama işleyicilerinin sınırı değil, bir çekirdek kuyruk
sınırıdır. İkincisini ayrı olarak zorunlu kılın.

Eşzamansız G/Ç yüzeyi (`AsyncRead`, `AsyncWrite`, `read_async`,
`write_async`, `write_all_bytes`, `read_cancellable`, `write_cancellable`)
`List<Byte>` arabellekleri üzerinde çalışır (veya `write_all_bytes` için
`&[Byte]`). `AsyncRead.poll_read` ve `read_async`, `buf.capacity()` bayta
kadar okur (yoklama başına 64 KiB ile sınırlıdır) ve alınan baytları `buf`
sonuna ekler; bu nedenle kapasiteyi `List.with_capacity(...)` ile önceden
ayırın; eşzamanlı `Read.read` ise sağlanan değişebilir bir dilimin üzerine
yazar. Bu arabellek sözleşmelerini birbirinin yerine kullanmayın. Ayrıca
engelleyici bir kabul döngüsünü eşzamanlı bir servise dönüştürmeden önce
[hevesli async çağrılar ve görev tutamakları](/tr/docs/cookbook/async-basics)
sayfasını gözden geçirin. Tek başına bir `async` niteleyicisi eşzamanlı
işlemeyi, iptal temizliğini veya sınırlı boşaltmayı sağlamaz.

## Ayrıca bkz. {#see-also}

- [Ağ API'si](/tr/docs/stdlib/net)
- [Weft dinleyicisi ve bağlantı sınırları](/tr/docs/stdlib/net/weft/listener)
- [Async / await temelleri](/tr/docs/cookbook/async-basics)
- [Hata işleme](/tr/docs/language/error-handling)
