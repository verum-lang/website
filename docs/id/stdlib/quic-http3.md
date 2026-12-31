---
sidebar_position: 38
title: "Tumpukan QUIC, HTTP/3 & TLS 1.3"
description: "Ringkasan tumpukan transpor Verum murni untuk QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446), serta HTTP/3 (RFC 9114) + QPACK (RFC 9204)."
status: partial
status_detail: "TLS 1.3 Verum murni (termasuk mesin status jabat tangan klien/server dan sesi berstatus bertipe TlsClient/TlsServer), QUIC v1, kodek wire HTTP/3/QPACK, serta adapter server HTTP/3 dan TLS Weft diimplementasikan di seluruh core.net.{tls13, quic, h3, http3, weft}; kesesuaiannya mencakup submodul konstanta/kodek wire berstatus stable dan cakupan runtime partial."
locale: "id"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/id/docs/stdlib/quic-http3"
---

# Tumpukan QUIC, HTTP/3 & TLS 1.3 {#quic-http-3-tls-1-3-stack}

Verum menyertakan tumpukan transpor modern Verum murni yang lengkap pada **Ring 5 — domain** (`core/rings.toml`), dibangun di atas primitif kriptografi Ring 1.5 (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) dan soket UDP/TCP V-LLSI tanpa pustaka TLS atau QUIC C eksternal.

## Memilih lapisan transpor {#choosing-a-transport-layer}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Klien atau server HTTP/3 aplikasi di atas QUIC v1 dengan kompresi header QPACK | `Http3Client`, `Http3Server` | `core.net.http3` |
| Aliran QUIC v1 dua arah/searah termultipleks mentah di atas UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Aliran bita TLS 1.3 terenkripsi di atas TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Mesin status protokol sans-I/O deterministik untuk loop kejadian kustom, proxy, atau DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Mesin wire sans-I/O |
| HTTP/2 di atas TCP+TLS atau perutean server Weft HTTP/1.1–3 lengkap | [`core.net.http2`](/id/docs/stdlib/http2) atau [`core.net.weft`](/id/docs/stdlib/net/weft/overview) | Modul HTTP saudara |

## Pelapisan protokol {#protocol-layering}

```mermaid
flowchart TB
    APP["Aplikasi / Server Weft (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (runtime core.net.http3 & mesin wire core.net.h3)"]
    QUIC["Transpor QUIC v1 (core.net.quic: aliran, paket, pemulihan, CC)"]
    TLS["Jabat Tangan & Jadwal Kunci TLS 1.3 (core.net.tls13)"]
    UDP["Transpor UDP (core.net.udp / core.net.quic.transport)"]
    SYS["Syscall Platform V-LLSI (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

Berbeda dengan TCP+TLS di mana TLS membingkai rekaman langsung di atas aliran bita, QUIC membawa pesan jabat tangan TLS 1.3 di dalam bingkai `CRYPTO` dan menggunakan jadwal kunci TLS 1.3 (`core.net.tls13.keyschedule`) untuk menurunkan kunci perlindungan-paket dan perlindungan-header QUIC (`core.net.quic.crypto`).

## Mulai cepat: permintaan klien HTTP/3 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` membuka koneksi QUIC v1 (menegosiasikan ALPN `"h3"`), menjalin aliran kendali HTTP/3 dan aliran searah QPACK, lalu mengirimkan permintaan melalui aliran QUIC dua arah:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.quic.{QuicConfig};
mount core.net.http3.{Http3Client, Http3Error};

async fn fetch_h3(peer: &SocketAddr) -> Result<Text, Http3Error> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["h3"]);

    let client = Http3Client.connect(peer, config).await?;
    let headers: List<HeaderField> = List.new();
    let resp = client.request(Method.Get, &"/health", &headers, b"").await?;
    let body = Text.from_utf8_lossy(resp.body.as_slice());
    client.close().await?;
    Result.Ok(body)
}
```

Untuk aliran QUIC termultipleks mentah tanpa pembingkaian HTTP/3, hubungkan dengan `core.net.quic.QuicConnection.connect(&peer, config)` dan buka aliran dengan `conn.open_bidi_stream().await` atau `conn.open_uni_stream().await`.

## Mulai cepat yang dapat dijalankan {#quick-start}

Anda dapat menjalankan konfigurasi QUIC sans-I/O, validasi ID koneksi, dan primitif pengaturan HTTP/3 secara lokal tanpa membuka soket:

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.quic.{QuicConfig};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    let _cfg = QuicConfig.client(&"example.com").with_alpn(&["h3"]);
    let cid = ConnectionId.from_bytes(b"h3-demo").unwrap();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(cid.len(), 7);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"quic-http3 overview ok: cid={cid.len()}B\n");
}
```

## Bagian referensi {#reference-sections}

Setiap lapisan protokol memiliki referensi multi-halaman khusus yang mencerminkan pohon modul `core.net.*`:

| Lapisan | Modul | Bagian referensi | Subhalaman |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (dan pembungkus aliran `core.net.tls`) | [`core.net.tls13`](/id/docs/stdlib/net/tls/) | [Jabat tangan](/id/docs/stdlib/net/tls/handshake), [Ekstensi](/id/docs/stdlib/net/tls/extensions), [Jadwal kunci](/id/docs/stdlib/net/tls/keyschedule), [Lapisan rekaman](/id/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/id/docs/stdlib/net/quic/) | [Bingkai](/id/docs/stdlib/net/quic/frames), [Paket](/id/docs/stdlib/net/quic/packets), [Kriptografi](/id/docs/stdlib/net/quic/crypto), [Parameter transpor](/id/docs/stdlib/net/quic/transport-params), [Pemulihan](/id/docs/stdlib/net/quic/recovery) |
| **HTTP/3 & QPACK** | `core.net.h3` & `core.net.http3` | [`core.net.h3` / `core.net.http3`](/id/docs/stdlib/net/http3/) | [Bingkai](/id/docs/stdlib/net/http3/frames), [QPACK](/id/docs/stdlib/net/http3/qpack), [Prioritas](/id/docs/stdlib/net/http3/priority), [Server push](/id/docs/stdlib/net/http3/server-push) |

## Runtime tingkat tinggi vs mesin protokol sans-I/O {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Lapisan | API runtime asinkron tingkat tinggi | Mesin wire & mesin status sans-I/O |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Pilih API runtime tingkat tinggi saat menulis aplikasi jaringan. Gunakan mesin protokol sans-I/O secara langsung saat menyematkan ke loop kejadian kustom, menulis pengujian simulasi deterministik, atau membangun proxy dan penganalisis protokol.

## Contoh cookbook {#cookbook-examples}

- [`quic-client`](/id/docs/cookbook/quic-client) — membuka koneksi QUIC v1 dan bertukar data aliran dua arah.
- [`quic-server`](/id/docs/cookbook/quic-server) — mengikat `QuicListener` dan menerima aliran termultipleks.
- [`h3-client`](/id/docs/cookbook/h3-client) — menerbitkan permintaan HTTP/3 di atas QUIC.
- [`h3-server`](/id/docs/cookbook/h3-server) — melayani respons HTTP/3 dengan `Http3Server`.

## Status {#status}

| Lapisan / modul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — rekaman, jadwal kunci, jabat tangan `ClientSm` / `ServerSm`, dan sesi berstatus bertipe `TlsClient` / `TlsServer` |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) dan [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` dan `TlsHttp1Runner` |

## Lihat juga {#see-also}

- [`core.net`](/id/docs/stdlib/net) — ringkasan jaringan, TCP, UDP, DNS, HTTP/1.1, dan pembungkus aliran TLS.
- [`core.net.http2`](/id/docs/stdlib/http2) — pembingkaian HTTP/2 dan HPACK di atas TCP+TLS.
- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — kerangka kerja server HTTP dengan integrasi HTTP/1.1, HTTP/2, dan HTTP/3.
