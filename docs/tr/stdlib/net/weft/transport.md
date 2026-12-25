---
sidebar_position: 9
title: "Transport — çift yönlü bayt protokolü"
description: "WeftTransport — iptal duyarlı okumalar, aşama son süreleri ve genel TcpStream uygulamasıyla List<Byte> üzerinde soyut çift yönlü bayt protokolü."
locale: "tr"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/tr/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

HTTP/1.1 bağlantı ardışık düzeninin düz TCP, TLS sarmalı TCP ve diğer çift yönlü bayt taşıyıcıları üzerinde tekdüze biçimde çalışmasını sağlayan altyapı.

Kaynak: `core/net/weft/transport.vr`.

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

    /// Yazma yönünü yarı kapatın (half-close). Anlamlı bir kapatması olmayan
    /// aktarımlar (vsock loopback, bellek içi taklitler) için no-op izin verilir.
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Uygulayıcılar `read_cancellable` üzerinde **mutlaka** iptal duyarlı olmalıdır — dinleyicinin kapatma belirtecinin kullanılabilir okumalara sınırlı sürede ulaşmasını sağlayan şey budur.

`write_async` ve `write_frame` iptali **yoksayabilir** — bir kez başlayan yanıtların yazımı tamamlanmalıdır. Düzgün kapatmanın (graceful shutdown) sert durdurma aşaması, takılı kalan yazmalar için emniyet sübabıdır.

## Aşama son süreleri ve `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

`core.net.weft.transport`, `WeftTransport` yanında açıkça son süre duyarlı, iptal edilebilir yoklama temel öğeleri de sağlar:

```verum
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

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

`read_deadline(ms)` pozitif bir milisaniye bütçesini mutlak tekdüze bir `Instant` değerine dönüştürür (`0` veya negatif değerler bütçeyi devre dışı bırakarak `Maybe.None` döndürür). `read_until` aracılığıyla `WeftReadFuture` oluşturmak hiçbir G/Ç gerçekleştirmez. Her `poll` çağrısında önce `token.throw_if_cancelled()` yöntemini, ardından `read_deadline_elapsed(deadline, Instant.now())` yöntemini denetler ve yalnızca bundan sonra `poll_transport_read` yöntemini çağırır — böylece hazırlık veya son süre dolumuyla çakışması durumunda iptal öncelik kazanır. `transport_read_cancellable`, `Maybe.None` ile `read_until` çağrısını iç içe `Result<Result<Int, IoError>, CancellationError>` biçimine uyarlar.

## `TcpStream` için genel uygulama {#blanket-impl-for-tcpstream}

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

Protokolü `core.net.tcp` modülünden ayrı tanımlamak, `TcpStream` türünün genel bir uygulamayla `WeftTransport` protokolünü benimsemesini sağlarken TLS bağdaştırıcılarına ve özel aktarımlara tek bir bağlama noktası sunar.

## Diğer uygulayıcılar {#other-implementors}

| Tür | Modül | Notlar |
|---|---|---|
| `TcpStream` | `core.net.tcp` | `core.net.weft.transport` içinde genel uygulama. |
| `TlsTransport` | `core.net.weft.tls` | Kurulmuş bir `TlsStream` akışını HTTP ve WebSocket çalıştırıcılarına sunar. |
| Özel / taklit aktarımlar | Kullanıcı veya test kodu | `WeftTransport` uygulayan herhangi bir tür (örneğin testler için bellek içi boru) `serve_http1` ve `WsSession` ile çalışır. |

Unix etki alanı soketi (`UnixStream`), vsock ve QUIC çift yönlü akış `WeftTransport` uygulamaları `core.net.weft` içine dahil değildir.

## Bayt türündeki arabellekler {#byte-typed-buffers}

`WeftTransport`, `poll_transport_read`, `read_cancellable`, `write_async` ve `write_frame` boyunca uçtan uca `List<Byte>` geçirerek `AsyncRead` ve `AsyncWrite` ile `await` başına sıfır öğe dönüşümüyle doğrudan eşleşir.

## İptal sözleşmesi {#cancellation-contract}

`read_cancellable` içinde dış `Result<_, CancellationError>` iptali taşır: belirteç tetiklendiğinde `WeftReadFuture.poll`, `WeftReadError.Cancelled(reason)` döndürür ve `transport_read_cancellable` bunu `Result.Err(reason)` değerine eşler. İç `Result<Int, IoError>` normal okuma sonucunu taşır: okunan bayt sayısı veya bir G/Ç hatası; `0` değeri EOF / temiz kapanış anlamına gelir.

Bekleyen yoklamalar arasında `WeftReadFuture` çağırıcının `Waker` nesnesini uyandırır; böylece bir aktarım hazırlık olayı gelmese bile iptal ve aşama son süreleri işbirlikçi yoklama altında gözlemlenebilir kalır; bu işbirlikçi yeniden yoklama, park edilmiş bir reaktör uyandırması değildir ve belirli bir uyandırma gecikmesi garanti etmez.

`write_async` ve `write_frame` bir dış iptal kanalı sunmaz — çalışma zamanı bir arabelleği çekirdeğe teslim ettiğinde onu geri çekmek yarış durumuna yol açar. Sert kapatma sırasında bir yazmanın kesilmesi gerektiğinde, dinleyici sonraki yazmaların başarısız olması ve bağlantı görevinin çıkabilmesi için soketi yarı kapatmak üzere `shutdown_write` çağırır.

## Durum {#status}

- **Uygulama**: `WeftTransport` protokolü, `WeftReadFuture` / `read_until` / `read_deadline` yardımcıları, genel `TcpStream` uygulaması ve `TlsTransport` bağdaştırıcısı.
- **Sınırlamalar**: Unix etki alanı soketleri, vsock ve QUIC çift yönlü akışlar için yerleşik `WeftTransport` bağdaştırıcıları kullanılamaz; `WeftReadFuture` reaktör park etme yerine işbirlikçi yeniden yoklamaya dayanır.

## İlgili belgeler {#related-documentation}

- [Bağlantı — HTTP/1.1 ardışık düzeni](./connection)
- [TLS](../tls/)
- [Dinleyici](./listener)
