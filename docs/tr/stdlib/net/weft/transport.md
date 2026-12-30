---
sidebar_position: 9
title: "Transport — çift yönlü bayt protokolü"
description: "WeftTransport — iptal duyarlı okumalar, aşama son süreleri ve somut TcpStream uygulamasıyla List<Byte> üzerinde soyut çift yönlü bayt protokolü."
status: partial
status_detail: "core-tests/net/weft/transport yorumlayıcı altında geçer ve read_deadline, read_deadline_elapsed sınır semantiği ile WeftReadError biçimlendirmesini kapsar; canlı soket WeftTransport G/Ç'si ve yerel AOT denkliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/tr/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

HTTP/1.1 bağlantı ardışık düzeninin düz TCP, TLS sarmalı TCP ve diğer çift yönlü bayt taşıyıcıları üzerinde tekdüze biçimde çalışmasını sağlayan altyapı.

Kaynak: `core/net/weft/transport.vr`.

## Hızlı başlangıç {#quick-start}

`read_deadline` ile isteğe bağlı bir aşama son süresi hesaplayın ve bu sürenin `Instant.now()` değerine göre dolup dolmadığını denetleyin:

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

## `WeftTransport` — çift yönlü bayt protokolü {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Günlükleme, izleme ve erişim listeleri için eş (peer) adresi.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Engellemesiz tek bir okuma denemesi gerçekleştirin. Pending sonucu `buf`
    /// içeriğini değiştirmeden bırakır ve iptal ile son sürelerin denemeler arasında
    /// gözlemlenebilir kalması için yeni bir yoklama ister.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// İptal edilebilir okuma. Dış Result iptal kanalıdır;
    /// iç Result normal okuma sonucudur. Bağlantı ardışık düzeni
    /// dinleyicinin kapatma belirtecinin kullanılabilir okumalara sınırlı
    /// sürede ulaşabilmesi için bunu sürer.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Tek bir yazma denemesi gerçekleştirin ve kabul edilen bayt sayısını bildirin.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Bir çerçevenin sahipliğini alın ve her bayt yazıldığında başarı döndürün.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Yazma yönünü yarı kapatın. Anlamlı bir kapatması olmayan taşıyıcılar
    /// (vsock geri döngüsü, bellek içi sahte nesneler) için etkisiz işlem izin verilir.
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Uygulayıcılar `read_cancellable` üzerinde iptal duyarlı **olmalıdır** — dinleyicinin kapatma belirtecinin kullanılabilir okumalara sınırlı sürede ulaşmasını sağlayan şey budur.

`write_async` ve `write_frame` iptali **görmezden gelebilir** — yanıtlar bir kez başladıktan sonra yazmayı tamamlamalıdır. Zarif kapatmanın sert durdurma aşaması, takılı kalan yazmalar için emniyet vanasıdır.

## Aşama son süreleri ve `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

`WeftTransport` yanında `core.net.weft.transport`, açık son süre duyarlı ve iptal edilebilir yoklama ilkelleri sağlar:

```verum
// `Display` ve `Debug` uygular.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Dört alanın tümü özeldir; `read_until(...)` aracılığıyla oluşturun.
// `Future<Output = Result<Int, WeftReadError>>` uygular.
public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` pozitif bir milisaniye bütçesini mutlak monotonik bir `Instant` değerine dönüştürür (`0` veya negatif değerler `Maybe.None` döndürerek bütçeyi devre dışı bırakır). `read_until` aracılığıyla `WeftReadFuture` oluşturmak hiçbir G/Ç gerçekleştirmez. Her `poll` çağrısında önce `token.throw_if_cancelled()`, ardından `read_deadline_elapsed(deadline, Instant.now())` denetler ve ancak ondan sonra `poll_transport_read` çağırır — böylece iptal, hazırlık veya son süre dolumuyla çakışırsa öncelik alır. `transport_read_cancellable`, `Maybe.None` ile `read_until` çağrısını iç içe `Result<Result<Int, IoError>, CancellationError>` biçimine uyarlar.

## `TcpStream` uygulaması {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

Protokolü `core.net.tcp` modülünden ayrı tanımlamak, `TcpStream` türünün somut bir uygulamayla `WeftTransport` edinmesine olanak tanırken TLS bağdaştırıcılarına ve özel taşıyıcılara tek bir bağlanma noktası verir.

## Diğer uygulayıcılar {#other-implementors}

| Tür | Modül | Notlar |
|---|---|---|
| `TcpStream` | `core.net.tcp` | `core.net.weft.transport` içinde somut uygulama. |
| `TlsTransport` | `core.net.weft.tls` | Kurulmuş bir `TlsStream` akışını HTTP ve WebSocket çalıştırıcılarına sunar. |
| Özel / sahte taşıyıcılar | Kullanıcı veya test kodu | `WeftTransport` uygulayan herhangi bir tür (örneğin testler için bellek içi boru) `serve_http1` ve `WsSession` ile çalışır. |

Unix etki alanı soketi (`UnixStream`), vsock ve QUIC çift yönlü akış `WeftTransport` uygulamaları `core.net.weft` içine dahil değildir.

## Bayt türündeki tamponlar {#byte-typed-buffers}

`WeftTransport`; `poll_transport_read`, `read_cancellable`, `write_async` ve `write_frame` boyunca uçtan uca `List<Byte>` geçirir; her `await` noktasında sıfır öğe dönüşümüyle `AsyncRead` ve `AsyncWrite` ile doğrudan eşleşir.

## İptal sözleşmesi {#cancellation-contract}

`read_cancellable` içinde dış `Result<_, CancellationError>` iptali taşır: belirteç tetiklendiğinde `WeftReadFuture.poll` `Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` döndürür ve `transport_read_cancellable` bunu `Result.Err(reason)` değerine eşler. İç `Result<Int, IoError>` normal okuma sonucunu taşır: okunan bayt sayısı veya bir G/Ç hatası (`0`, EOF / temiz kapanışı gösterir).

Bekleyen yoklamalar arasında `WeftReadFuture` çağıranın `Waker` nesnesini uyandırır; böylece bir taşıyıcı hazırlık olayı gelmese bile iptal ve aşama son süreleri işbirlikçi yoklama altında gözlemlenebilir kalır; bu işbirlikçi yeniden yoklama park edilmiş bir reaktör uyandırması değildir ve belirli bir uyandırma gecikmesi garanti etmez.

`write_async` ve `write_frame` dış bir iptal kanalı sunmaz — çalışma zamanı bir tamponu çekirdeğe teslim ettikten sonra geri çekmek yarış durumuna açıktır. Sert kapatma sırasında bir yazmanın kesilmesi gerektiğinde, dinleyici soketi yarı kapatmak için `shutdown_write` çağırır; böylece sonraki yazmalar başarısız olur ve bağlantı görevi sonlanabilir.

## Bilinen sınırlamalar {#known-limitations}

- Unix etki alanı soketleri, vsock ve QUIC çift yönlü akışları için yerleşik `WeftTransport` bağdaştırıcıları `core.net.weft` içinde yer almaz.
- `WeftReadFuture`, bekleyen okumalar arasında son süreleri ve iptali denetlerken park edilmiş reaktör uyandırmaları yerine işbirlikçi yeniden yoklamaya dayanır.

## İlgili belgeler {#related-documentation}

- [Bağlantı — HTTP/1.1 ardışık düzeni](./connection)
- [TLS](../tls/)
- [Dinleyici](./listener)
