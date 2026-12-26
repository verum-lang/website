---
title: "QUIC sunucusu"
description: "TLS 1.3 kimlik bilgileriyle bir QuicListener bağlayın, eşzamanlı QUIC bağlantılarını ve çoklanmış akışları kabul edin, datagramları işleyin ve uç nokta metriklerini dışa aktarın."
locale: "tr"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/tr/docs/cookbook/quic-server"
---

# QUIC sunucusu {#quic-server}

Saf Verum TLS 1.3 sonlandırmasıyla UDP üzerinden RFC 9000 / RFC 9001 QUIC v1
bağlantılarını kabul etmek için `core.net.quic` içindeki `QuicConfig.server()`
ve `QuicListener` yapılarını kullanın. HTTP/3 servisleri için bunun yerine
[`HTTP/3 sunucusu`](/tr/docs/cookbook/h3-server) üzerine kurun.

## Kimlik bilgilerini yükleme ve `QuicListener` bağlama {#load-credentials-and-bind-quiclistener}

`core.io.file.read_to_string` ile bir PEM sertifikası (veya `Certificate.from_pem_chain`
ile zincir) ve özel anahtar yükleyin, bunları `QuicConfig.server()` üzerine
ekleyin, ALPN ile akış denetimi sınırlarını yapılandırın ve bir UDP
`SocketAddr` bağlayın:

```verum
mount core.io.file.{read_to_string};
mount core.net.addr.{SocketAddr};
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConfig, QuicConnection,
    QuicError, QuicListener, QuicStream, StreamDirection,
};
mount core.security.x509.credential.{Certificate, PrivateKey};
mount core.time.duration.{Duration};

fn build_server_config(cert_path: &Text, key_path: &Text) -> Result<QuicConfig, Text> {
    let cert_pem = read_to_string(cert_path).map_err(|e| f"read cert: {e}")?;
    let key_pem  = read_to_string(key_path).map_err(|e| f"read key: {e}")?;

    let certs = Certificate.from_pem_chain(&cert_pem).map_err(|e| f"parse cert: {e}")?;
    let key   = PrivateKey.from_pem(&key_pem).map_err(|e| f"parse key: {e}")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let mut config = QuicConfig.server()
        .with_private_key(key)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_streams_bidi(128)
        .with_max_idle_timeout(Duration.from_secs(30))
        .with_datagrams(true);

    for cert in certs {
        config = config.with_certificate(cert);
    }
    Result.Ok(config)
}

async fn run_quic_echo_server(bind_addr: &Text, config: QuicConfig) -> Result<(), Text> {
    let addr = SocketAddr.from_text(bind_addr).map_err(|e| f"addr: {e}")?;
    let listener = QuicListener.bind(&addr, config)
        .await
        .map_err(|e| f"bind: {e}")?;

    print(f"QUIC listening on {listener.local_addr()}");

    nursery(on_error: wait_all) {
        loop {
            match listener.accept().await {
                Result.Ok((conn, peer)) => {
                    spawn handle_connection(conn, peer);
                }
                Result.Err(QuicError.Closed) => break,
                Result.Err(err) => {
                    print(f"accept error: {err}");
                }
            }
        }
    }
    Result.Ok(())
}
```

`QuicListener`, kapsam dışına çıktığında alttaki dinleyiciyi kapatan ve UDP
soketini otomatik olarak serbest bırakan bir `Drop` uygulamasına sahip
`affine` bir kaynaktır.

## Gelen akışları ve datagramları işleme {#handle-incoming-streams-and-datagrams}

Kabul edilen her `QuicConnection`, `conn.next_event().await` aracılığıyla
çoklanmış akışlar ve RFC 9221 datagramları sunar. Bağımsız akışların
satır başı engellemesi (head-of-line blocking) olmadan ilerleyebilmesi için
her `IncomingStream` için bağlantı başına bir `nursery` içinde alt görev
başlatın:

```verum
async fn handle_connection(conn: QuicConnection, peer: SocketAddr) {
    nursery(on_error: wait_all) {
        loop {
            match conn.next_event().await {
                Result.Ok(ConnectionEvent.HandshakeCompleted) => {}
                Result.Ok(ConnectionEvent.IncomingStream(stream)) => {
                    match stream.direction() {
                        StreamDirection.Bidirectional => {
                            spawn echo_bidi_stream(stream);
                        }
                        StreamDirection.Unidirectional => {
                            spawn drain_uni_stream(stream);
                        }
                    }
                }
                Result.Ok(ConnectionEvent.DatagramReceived(data)) => {
                    let _ = conn.send_datagram(data.as_slice()).await;
                }
                Result.Ok(ConnectionEvent.PeerClosed { code, reason }) => {
                    print(f"{peer} closed ({code}): {reason}");
                    break;
                }
                Result.Ok(ConnectionEvent.Closed) => break,
                Result.Err(err) => {
                    print(f"{peer} error: {err}");
                    break;
                }
            }
        }
    }
}

async fn echo_bidi_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) => {
                let _ = stream.finish().await;
                break;
            }
            Result.Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
                    break;
                }
            }
            Result.Err(_) => break,
        }
    }
}

async fn drain_uni_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) | Result.Err(_) => break,
            Result.Ok(_) => {}
        }
    }
}
```

## Zarif kapatma ve hata işleme {#graceful-close-and-error-handling}

Tekil bir bağlantıyı bir uygulama hata kodu ve gerekçe dizgesiyle açıkça
kapatın:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

Akış bazlı hataları işlerken, bağlantının geri kalanını düşürmeden eşin
akış iptalleri için `QuicError.StreamReset { stream_id, code }` değerini
eşleştirin; `QuicError.IdleTimeout`, `QuicError.StatelessReset`,
`QuicError.TransportError` ve `QuicError.Closed` ise bağlantının kendisinin
sonlandığını gösterir.

## Düşük düzeyli aktarım parametreleri ve `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

RFC 9000 §18 sunucu aktarım parametrelerini canlı soketlerden bağımsız olarak
incelemek veya kodlamak için `TransportParams.server_defaults()` ve
`core.net.quic.transport_params.encode` kullanın:

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

Varsayılan sunucu duyurusu 53 bayt kaplar: 10 MiB bağlantı alma penceresi,
akış başına 1 MiB, 128 çift yönlü ve 128 tek yönlü akış, 30 saniyelik
boşta kalma zaman aşımı ve dört etkin bağlantı kimliği sınırı.

Özel imzalama arka uçları (HSM gibi) için `core.net.quic.api` içindeki
`QuicServerOptions.from_cert(chain, signer)`, yaprak-öncelikli bir DER
sertifika zinciri (`List<List<Byte>>`) ve bir `Heap<dyn CertSigner>`
(`core.net.tls13.handshake.server_sm`) kabul eder; `.with_alpn(protocols)`
ve `.transport_params()` yöntemlerini sunar.

:::note{title="QuicListener ve core.net.quic.api.QuicServer karşılaştırması"}

Canlı bir UDP + TLS 1.3 QUIC sunucusu bağlamak için (yukarıda gösterilen)
`core.net.quic.QuicListener.bind` kullanın. Ayrı `core.net.quic.api.QuicServer`
cephesi adresleri `SocketAddr.from_text` ile ayrıştırır ve dinleyici aktarım
kancası UDP çalışma zamanına bağlanmadığı için `QuicServerError.Bind` döndürür;
`QuicServer` üzerindeki `accept()` çağrısı `QuicServerError.Closed` döndürür
ve `accept_loop(handler)` `QuicServerError.Closed` durumunda durur.

:::

## Gözlemlenebilirlik {#observability}

Bağlantı başına anlık görüntüleri ve uç nokta sayaçlarını (`EndpointCounter.ConnectionsOpened`,
`ConnectionsClosed`, `StatelessResetsEmitted`, `VersionNegotiationsSent`,
`RetriesEmitted`, `AmplificationLimitHits`, `DatagramsDroppedUntracked`)
toplamak için bir `EndpointStats` değeri (`core.net.quic.stats`) tutun.
Prometheus metin sergisini `render_endpoint` ile oluşturun:

```verum
mount core.net.quic.stats.{EndpointCounter, EndpointStats, QuicStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn record_closed_connection(
    endpoint: &mut EndpointStats,
    final_stats: &QuicStats,
    closed_total: UInt64,
    active: UInt64,
) -> Text {
    endpoint.merge_connection(final_stats);
    endpoint.set_counter(EndpointCounter.ConnectionsClosed, closed_total);
    endpoint.set_active_connections(active);
    render_endpoint(endpoint)
}
```

`render_endpoint`, `verum_quic_endpoint_*` altında uç nokta düzeyindeki
serileri ve ardından `conn="aggregate"` etiketli toplu bağlantı metriklerini
yayınlar.

## Ayrıca bakınız {#see-also}

- [`core.net.quic`](/tr/docs/stdlib/net/quic/) — modül başvurusu.
- [Aktarım parametreleri](/tr/docs/stdlib/net/quic/transport-params) — sunucunun `EncryptedExtensions` iletisinde nelerin duyurulduğu.
- [TLS 1.3 el sıkışması](/tr/docs/stdlib/net/tls/handshake) — her el sıkışmayı yöneten sunucu durum makinesi.
- [QUIC istemcisi](/tr/docs/cookbook/quic-client) — bir istemciden bağlanma ve akış açma.
- [HTTP/3 sunucusu](/tr/docs/cookbook/h3-server) — QUIC üzerinden HTTP/3 ve Weft uygulamaları sunma.
