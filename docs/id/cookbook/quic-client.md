---
title: Klien QUIC
description: Terhubung ke server QUIC v1 melalui UDP dan TLS 1.3, membuka aliran termultipleks, bertukar datagram, menangani galat, dan mengekspor metrik.
locale: "id"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/id/docs/cookbook/quic-client"
---

# Klien QUIC {#quic-client}

Transpor QUIC Verum murni (`core.net.quic`) mengimplementasikan RFC 9000,
RFC 9001 (penjadwalan kunci dan jabat tangan TLS 1.3), serta RFC 9002
(deteksi kehilangan dan pengendalian kongesti) secara langsung di atas UDP.
Gunakan `QuicConfig` dan `QuicConnection` untuk koneksi klien langsung,
serta `core.net.quic.transport_params` / `core.net.quic.stats` untuk
inspeksi parameter tingkat-kawat dan observabilitas Prometheus.

## Terhubung dan bertukar bita pada aliran dua arah {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Bangun konfigurasi klien dengan `QuicConfig.client(server_name)` (yang
mengaktifkan verifikasi sertifikat mitra secara bawaan), pilih protokol
ALPN dan batas kontrol aliran, selesaikan `SocketAddr` mitra, lalu
terhubung dengan `QuicConnection.connect(&peer, config).await?`:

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
            break; // rekan mengirim FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Pembangun klien `QuicConfig` utama:

| Pembangun | Efek |
| --- | --- |
| `QuicConfig.client(server_name)` | Peran klien dengan SNI `server_name`, `verify_peer = true`, batas waktu diam 30 dtk, jendela koneksi 16 MiB. |
| `.with_alpn(&[Text])` | Menambahkan pengenal protokol ALPN (misalnya `&["h3"]` atau `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Mengaktifkan atau menonaktifkan validasi sertifikat mitra (biarkan `true` di produksi). |
| `.with_initial_max_data(UInt64)` | Jendela kontrol aliran terima tingkat koneksi dalam bita. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Jendela terima awal untuk aliran dua arah yang dibuka secara lokal. |
| `.with_initial_max_streams_bidi(UInt64)` | Maksimum aliran dua arah bersamaan yang dimulai mitra. |
| `.with_max_idle_timeout(Duration)` | Batas waktu diam koneksi (juga membatasi penyelesaian jabat tangan). |
| `.with_datagrams(Bool)` | Mengiklankan dukungan datagram tak andal RFC 9221. |
| `.with_early_data(Bool)` | Mengaktifkan data awal 0-RTT jika didukung. |

Periksa titik akhir aktif dengan `conn.local_addr()`, `conn.peer_addr()`,
dan `conn.is_established()`.

## Aliran searah dan terminasi aliran {#unidirectional-streams-and-stream-termination}

Gunakan `conn.open_uni_stream().await?` untuk pesan kendali atau telemetri
kirim-dan-lupakan di mana tidak ada respons yang mengalir balik pada aliran
yang sama. Setiap `QuicStream` mengekspos `stream_id()`, `direction()`
(`StreamDirection.Bidirectional` atau `StreamDirection.Unidirectional`),
`write(&[Byte])`, `write_all(&[Byte])`, `read(&mut [Byte])`, `finish()`,
`reset(code)` (`RESET_STREAM`, membatalkan sisi kirim), dan
`stop_sending(code)` (`STOP_SENDING`, membatalkan sisi terima):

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

## Peristiwa koneksi dan datagram tak andal (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Aktifkan datagram pada `QuicConfig` dengan `.with_datagrams(true)` dan
kirimkan muatan dengan `conn.send_datagram(bytes).await?`. Terima aliran
yang dimulai mitra, datagram masuk, dan notifikasi siklus hidup dengan
melakukan polling `conn.next_event().await?`:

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

## Penanganan galat {#error-handling}

`core.net.quic.QuicError` membedakan kegagalan pembentukan koneksi,
galat transpor RFC 9000 §20 (`TransportErrorCode`), kode penutupan dan
reset tingkat aplikasi (`ApplicationErrorCode`), serta batas waktu habis:

| Varian `QuicError` | Makna |
| --- | --- |
| `ConnectionRefused(Text)` | Mitra atau tabel sesi lokal menolak koneksi. |
| `HandshakeFailed(Text)` | Jabat tangan TLS 1.3 atau verifikasi sertifikat gagal. |
| `TransportError { code, frame_type, reason }` | Galat transpor RFC 9000 §20.1 yang membawa `TransportErrorCode` dan tipe bingkai pemicu. |
| `ApplicationError { code, reason }` | Mitra menutup koneksi dengan `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | Mitra mereset `stream_id` melalui `RESET_STREAM`. |
| `IdleTimeout` | Jabat tangan atau pewaktu diam kedaluwarsa tanpa kemajuan mitra. |
| `StatelessReset` | Token reset nirkeadaan diterima dari mitra (RFC 9000 §10.3). |
| `VersionMismatch` | Mitra tidak mendukung QUIC v1. |
| `InvalidTransportParameter(Text)` | Parameter transpor mitra cacat atau di luar jangkauan. |
| `Closed` | Operasi dicoba pada koneksi atau aliran yang telah ditutup. |

## Parameter transpor tingkat rendah dan `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Saat mengodekan atau memvalidasi parameter transpor QUIC secara langsung
(RFC 9000 §18), gunakan
`core.net.quic.transport_params.{TransportParams, encode, decode}` atau
`core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` membangun penawaran TLS 1.3 dan `TransportParams.client_defaults()` dengan penyimpanan kepercayaan kosong (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` memuat jangkar kepercayaan sistem, dan `.with_alpn(protocols)` (`List<List<Byte>>`) mengonfigurasi penawaran ALPN berkode wire.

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

Iklan klien bawaan menempati 53 bita: jendela terima koneksi 1 MiB,
256 KiB per aliran, 100 aliran dua arah dan 100 aliran searah, batas
waktu diam 30 detik, serta batas ID koneksi aktif sebanyak dua.

:::note{title="QuicConnection vs. core.net.quic.api.QuicClient"}

Gunakan `core.net.quic.QuicConnection.connect` (ditunjukkan di atas) untuk
koneksi QUIC UDP + TLS 1.3 langsung. Fasad `core.net.quic.api.QuicClient`
yang terpisah menyelesaikan nama host melalui `core.net.dns.resolve_async`
(melaporkan `QuicClientError.Resolve` pada kegagalan DNS) dan mengembalikan
`QuicClientError.Handshake` karena kait transpornya belum terhubung ke
runtime UDP; pemanggilan stream, datagram, dan close pada `QuicClient`
mengembalikan `QuicClientError.Closed`.

:::

## Observabilitas {#observability}

Catat penghitung dan pengukur koneksi yang diamati dalam cuplikan `QuicStats`
lalu ekspor eksposisi teks Prometheus dengan `render_connection`:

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

Sampel yang dirender membawa label koneksi `conn="conn-1"`.

## Lihat juga {#see-also}

- [`core.net.quic`](/id/docs/stdlib/net/quic/) — referensi modul dan matriks kontrak.
- [Paket](/id/docs/stdlib/net/quic/packets) — format kawat QUIC.
- [Parameter transpor](/id/docs/stdlib/net/quic/transport-params) — katalog parameter RFC 9000 §18.
- [Server QUIC](/id/docs/cookbook/quic-server) — menerima koneksi dan aliran QUIC.
- [Klien HTTP/3](/id/docs/cookbook/h3-client) — API permintaan/respons HTTP/3 yang dibangun di atas `QuicConnection`.
