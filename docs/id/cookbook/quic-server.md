---
title: Server QUIC
description: Mengikat QuicListener dengan kredensial TLS 1.3, menerima koneksi QUIC konkuren dan aliran termultipleks, menangani datagram, serta mengekspor metrik titik akhir.
locale: "id"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/id/docs/cookbook/quic-server"
---

# Server QUIC {#quic-server}

Gunakan `QuicConfig.server()` dan `QuicListener` dari `core.net.quic` untuk
menerima koneksi QUIC v1 RFC 9000 / RFC 9001 di atas UDP dengan terminasi
TLS 1.3 murni-Verum. Untuk layanan HTTP/3, bangun di atas
[`Server HTTP/3`](/id/docs/cookbook/h3-server) sebagai gantinya.

## Muat kredensial dan ikat `QuicListener` {#load-credentials-and-bind-quiclistener}

Muat sertifikat PEM (atau rantai melalui `Certificate.from_pem_chain`) dan
kunci privat dengan `core.io.file.read_to_string`, lampirkan ke
`QuicConfig.server()`, konfigurasikan ALPN serta batas kendali aliran, dan ikat
`SocketAddr` UDP:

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

`QuicListener` adalah sumber daya `affine` yang implementasi `Drop`-nya menutup
pendengar yang mendasarinya dan melepaskan soket UDP-nya secara otomatis saat
keluar dari cakupan.

## Menangani aliran masuk dan datagram {#handle-incoming-streams-and-datagrams}

Setiap `QuicConnection` yang diterima mengirimkan aliran termultipleks dan
datagram RFC 9221 melalui `conn.next_event().await`. Luncurkan tugas anak di
dalam `nursery` per-koneksi untuk setiap `IncomingStream` agar aliran yang
independen dapat maju tanpa pemblokiran kepala-antrean (*head-of-line blocking*):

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

## Penutupan anggun dan penanganan galat {#graceful-close-and-error-handling}

Tutup satu koneksi secara eksplisit dengan kode galat aplikasi dan string alasan:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

Saat menangani galat per-aliran, cocokkan `QuicError.StreamReset { stream_id, code }`
untuk pembatalan aliran oleh peer tanpa merobohkan sisa koneksi, sementara
`QuicError.IdleTimeout`, `QuicError.StatelessReset`, `QuicError.TransportError`,
dan `QuicError.Closed` menandakan bahwa koneksi itu sendiri telah berakhir.

## Parameter transport tingkat rendah dan `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Untuk memeriksa atau mengodekan parameter transport server RFC 9000 §18 secara
independen dari soket aktif, gunakan `TransportParams.server_defaults()` dan
`core.net.quic.transport_params.encode`:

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

Iklan server bawaan menempati 53 bita: jendela terima koneksi 10 MiB, 1 MiB per
aliran, 128 aliran dua arah dan 128 aliran satu arah, batas waktu menganggur 30
detik, serta batas ID koneksi aktif empat.

Untuk backend penandatanganan kustom (seperti HSM),
`QuicServerOptions.from_cert(chain, signer)` di `core.net.quic.api` menerima
rantai sertifikat DER berurutan daun-pertama (`List<List<Byte>>`) dan
`Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`), dengan
`.with_alpn(protocols)` dan `.transport_params()`.

:::note{title="QuicListener vs. core.net.quic.api.QuicServer"}

Gunakan `core.net.quic.QuicListener.bind` (ditampilkan di atas) untuk mengikat
server QUIC UDP + TLS 1.3 aktif. Fasad `core.net.quic.api.QuicServer` yang
terpisah mengurai alamat melalui `SocketAddr.from_text` dan mengembalikan
`QuicServerError.Bind` karena kait transport pendengarnya tidak tersambung ke
runtime UDP; `accept()` pada `QuicServer` mengembalikan `QuicServerError.Closed`
dan `accept_loop(handler)` berhenti pada `QuicServerError.Closed`.

:::

## Observabilitas {#observability}

Simpan nilai `EndpointStats` (`core.net.quic.stats`) untuk mengagregasi
snapshot per-koneksi dan pencacah titik akhir
(`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`,
`StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`,
`AmplificationLimitHits`, `DatagramsDroppedUntracked`). Render eksposisi teks
Prometheus dengan `render_endpoint`:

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

`render_endpoint` memancarkan deret tingkat titik akhir di bawah
`verum_quic_endpoint_*` yang diikuti oleh metrik koneksi agregat berlabel
`conn="aggregate"`.

## Lihat juga {#see-also}

- [`core.net.quic`](/id/docs/stdlib/net/quic/) — referensi modul.
- [Parameter transport](/id/docs/stdlib/net/quic/transport-params) — apa yang diiklankan di `EncryptedExtensions` server.
- [Jabat tangan TLS 1.3](/id/docs/stdlib/net/tls/handshake) — mesin status server yang menggerakkan setiap jabat tangan.
- [Klien QUIC](/id/docs/cookbook/quic-client) — menyambungkan dan membuka aliran dari klien.
- [Server HTTP/3](/id/docs/cookbook/h3-server) — menyajikan aplikasi HTTP/3 dan Weft di atas QUIC.
