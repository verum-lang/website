---
title: "QUIC istemcisi"
description: "UDP ve TLS 1.3 üzerinden bir QUIC v1 sunucusuna bağlanın, çoklanmış akışlar açın, datagram alışverişi yapın, hataları yönetin ve metrikleri dışa aktarın."
locale: "tr"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/tr/docs/cookbook/quic-client"
---

# QUIC istemcisi {#quic-client}

Verum'un saf Verum QUIC aktarımı (`core.net.quic`), UDP üzerinde doğrudan
RFC 9000, RFC 9001 (TLS 1.3 anahtar çizelgesi ve el sıkışması) ve RFC 9002
(kayıp tespiti ve tıkanıklık denetimi) standartlarını uygular. Canlı istemci
bağlantıları için `QuicConfig` ve `QuicConnection`; aktarım düzeyinde
parametre incelemesi ve Prometheus gözlemlenebilirliği için ise
`core.net.quic.transport_params` / `core.net.quic.stats` kullanın.

## Bağlanma ve çift yönlü akışta bayt alışverişi {#connect-and-exchange-bytes-on-a-bidirectional-stream}

`QuicConfig.client(server_name)` ile bir istemci yapılandırması oluşturun
(varsayılan olarak eş sertifika doğrulamasını etkinleştirir), ALPN
protokollerini ve akış denetimi sınırlarını seçin, eş `SocketAddr` adresini
çözümleyin ve `QuicConnection.connect(&peer, config).await?` ile bağlanın:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // eş FIN gönderdi
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Temel `QuicConfig` istemci oluşturucuları:

| Oluşturucu | Etki |
| --- | --- |
| `QuicConfig.client(server_name)` | `server_name` SNI ile istemci rolü, `verify_peer = true`, 30 sn boşta kalma zaman aşımı, 16 MiB bağlantı penceresi. |
| `.with_alpn(&[Text])` | ALPN protokol tanımlayıcılarını ekler (örneğin `&["h3"]` veya `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Eş sertifika doğrulamasını etkinleştirir veya devre dışı bırakır (üretimde `true` tutun). |
| `.with_initial_max_data(UInt64)` | Bayt cinsinden bağlantı düzeyi alma akış denetimi penceresi. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Yerel olarak açılan çift yönlü akışlar için başlangıç alma penceresi. |
| `.with_initial_max_streams_bidi(UInt64)` | Eş tarafından başlatılan en fazla eşzamanlı çift yönlü akış sayısı. |
| `.with_max_idle_timeout(Duration)` | Bağlantı boşta kalma zaman aşımı (el sıkışma tamamlanmasını da sınırlar). |
| `.with_datagrams(Bool)` | RFC 9221 güvenilmez datagram desteğini duyurur. |
| `.with_early_data(Bool)` | Desteklendiğinde 0-RTT erken verisini etkinleştirir. |

Etkin uç noktaları `conn.local_addr()`, `conn.peer_addr()` ve
`conn.is_established()` ile inceleyin.

## Tek yönlü akışlar ve akış sonlandırma {#unidirectional-streams-and-stream-termination}

Aynı akış üzerinden yanıt dönmeyen ateşle-ve-unut denetim veya telemetri
iletileri için `conn.open_uni_stream().await?` kullanın. Her `QuicStream` şu
yöntemleri sunar: `stream_id()`, `direction()` (`StreamDirection.Bidirectional`
veya `StreamDirection.Unidirectional`), `write(&[Byte])`, `write_all(&[Byte])`,
`read(&mut [Byte])`, `finish()`, `reset(code)` (`RESET_STREAM`, gönderme
tarafını iptal eder) ve `stop_sending(code)` (`STOP_SENDING`, alma tarafını
iptal eder):

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## Bağlantı olayları ve güvenilmez datagramlar (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

`QuicConfig` üzerinde datagramları `.with_datagrams(true)` ile etkinleştirin
ve `conn.send_datagram(bytes).await?` ile yükleri iletin. Eş tarafından
başlatılan akışları, gelen datagramları ve yaşam döngüsü bildirimlerini
`conn.next_event().await?` ile yoklayarak alın:

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## Hata yönetimi {#error-handling}

`core.net.quic.QuicError`; bağlantı kurulum hatalarını, RFC 9000 §20
aktarım hatalarını (`TransportErrorCode`), uygulama düzeyi kapatma ve
sıfırlama kodlarını (`ApplicationErrorCode`) ve zaman aşımlarını ayırt eder:

| `QuicError` varyantı | Anlam |
| --- | --- |
| `ConnectionRefused(Text)` | Eş veya yerel oturum tablosu bağlantıyı reddetti. |
| `HandshakeFailed(Text)` | TLS 1.3 el sıkışması veya sertifika doğrulaması başarısız oldu. |
| `TransportError { code, frame_type, reason }` | Bir `TransportErrorCode` ve tetikleyici çerçeve türü taşıyan RFC 9000 §20.1 aktarım hatası. |
| `ApplicationError { code, reason }` | Eş bağlantıyı bir `ApplicationErrorCode` ile kapattı. |
| `StreamReset { stream_id, code }` | Eş `stream_id` akışını `RESET_STREAM` ile sıfırladı. |
| `IdleTimeout` | Eş ilerlemesi olmadan el sıkışma veya boşta kalma zamanlayıcısı doldu. |
| `StatelessReset` | Eşten durumsuz sıfırlama belirteci alındı (RFC 9000 §10.3). |
| `VersionMismatch` | Eş QUIC v1 desteklemiyor. |
| `InvalidTransportParameter(Text)` | Bozuk veya aralık dışı eş aktarım parametresi. |
| `Closed` | Kapalı bir bağlantı veya akış üzerinde işlem yapılmaya çalışıldı. |

## Düşük düzeyli aktarım parametreleri ve `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

QUIC aktarım parametrelerini doğrudan kodlarken veya doğrularken (RFC 9000
§18) `core.net.quic.transport_params.{TransportParams, encode, decode}` veya
`core.net.quic.api.QuicClientOptions` kullanın:

- `QuicClientOptions.default()`, boş bir güven deposuyla (`TrustStore.empty()`) bir TLS 1.3 teklifi ve `TransportParams.client_defaults()` oluşturur.
- `QuicClientOptions.with_system_trust()` sistem güven çapalarını yükler ve `.with_alpn(protocols)` (`List<List<Byte>>`) kablo kodlu ALPN tekliflerini yapılandırır.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

Varsayılan istemci duyurusu 53 bayt yer kaplar: 1 MiB bağlantı alma
penceresi, akış başına 256 KiB, 100 çift yönlü ve 100 tek yönlü akış, 30
saniyelik boşta kalma zaman aşımı ve iki etkin bağlantı kimliği sınırı.

:::note{title="QuicConnection ve core.net.quic.api.QuicClient karşılaştırması"}

Canlı UDP + TLS 1.3 QUIC bağlantıları için `core.net.quic.QuicConnection.connect`
(yukarıda gösterilen) kullanın. Ayrı `core.net.quic.api.QuicClient` ön yüzü,
konak adlarını `core.net.dns.resolve_async` üzerinden çözümler (DNS
başarısızlığında `QuicClientError.Resolve` bildirir) ve aktarım kancası UDP
çalışma zamanına bağlı olmadığı için `QuicClientError.Handshake` döndürür;
`QuicClient` üzerindeki akış, datagram ve kapatma çağrıları
`QuicClientError.Closed` döndürür.

:::

## Gözlemlenebilirlik {#observability}

Gözlemlenen bağlantı sayaçlarını ve göstergelerini bir `QuicStats` anlık
görüntüsüne kaydedin ve `render_connection` ile Prometheus metin biçiminde
dışa aktarın:

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

Üretilen örnekler `conn="conn-1"` bağlantı etiketini taşır.

## Ayrıca bakınız {#see-also}

- [`core.net.quic`](/tr/docs/stdlib/net/quic/) — modül başvurusu ve sözleşme matrisi.
- [Paketler](/tr/docs/stdlib/net/quic/packets) — QUIC kablo biçimleri.
- [Aktarım parametreleri](/tr/docs/stdlib/net/quic/transport-params) — RFC 9000 §18 parametre kataloğu.
- [QUIC sunucusu](/tr/docs/cookbook/quic-server) — QUIC bağlantılarını ve akışlarını kabul etme.
- [HTTP/3 istemcisi](/tr/docs/cookbook/h3-client) — `QuicConnection` üzerine inşa edilmiş HTTP/3 istek/yanıt API'si.
