---
sidebar_position: 38
title: "QUIC, HTTP/3 ve TLS 1.3 Yığını"
description: "Verum'un saf Verum QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) ve HTTP/3 (RFC 9114) + QPACK (RFC 9204) aktarım yığınına genel bakış."
status: partial
status_detail: "Saf Verum TLS 1.3 (istemci/sunucu el sıkışma durum makineleri ve tipli-durum TlsClient/TlsServer oturumları dahil), QUIC v1, HTTP/3/QPACK tel kodekleri ile Weft HTTP/3 ve TLS sunucu bağdaştırıcıları core.net.{tls13, quic, h3, http3, weft} genelinde uygulanmıştır; uyumluluk, kararlı tel-sabiti/kodek alt modüllerini ve kısmi çalışma zamanı kapsamını içermektedir."
locale: "tr"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/tr/docs/stdlib/quic-http3"
---

# QUIC, HTTP/3 ve TLS 1.3 Yığını {#quic-http-3-tls-1-3-stack}

Verum, **Katman 5 — domain** (`core/rings.toml`) düzeyinde, Katman 1.5 kriptografik ilkelleri (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) ve harici C TLS veya QUIC kütüphaneleri olmaksızın V-LLSI UDP/TCP soketleri üzerine inşa edilmiş eksiksiz, saf Verum modern bir aktarım yığını sunar.

## Bir aktarım katmanı seçme {#choosing-a-transport-layer}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| QPACK başlık sıkıştırmasıyla QUIC v1 üzerinde uygulama HTTP/3 istemcisi veya sunucusu | `Http3Client`, `Http3Server` | `core.net.http3` |
| UDP üzerinde ham çoklanmış çift yönlü/tek yönlü QUIC v1 akışları | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| TCP üzerinde şifreli TLS 1.3 bayt akışları | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Özel olay döngüleri, vekil sunucular veya DST için deterministik sans-I/O protokol durum makineleri | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Sans-I/O tel motorları |
| TCP+TLS üzerinde HTTP/2 veya tam Weft HTTP/1.1–3 sunucu yönlendirmesi | [`core.net.http2`](/tr/docs/stdlib/http2) veya [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) | Kardeş HTTP modülleri |

## Protokol katmanlaması {#protocol-layering}

```mermaid
flowchart TB
    APP["Uygulama / Weft Sunucusu (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3 çalışma zamanı ve core.net.h3 tel motoru)"]
    QUIC["QUIC v1 Aktarımı (core.net.quic: akışlar, paketler, kurtarma, CC)"]
    TLS["TLS 1.3 El Sıkışma ve Anahtar Çizelgesi (core.net.tls13)"]
    UDP["UDP Aktarımı (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI Platform Sistem Çağrıları (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

TLS'nin kayıtları doğrudan bir bayt akışı üzerinde çerçevelediği TCP+TLS'nin aksine QUIC, TLS 1.3 el sıkışma iletilerini `CRYPTO` çerçeveleri içinde taşır ve QUIC paket koruma ile başlık koruma anahtarlarını (`core.net.quic.crypto`) türetmek için TLS 1.3 anahtar çizelgesini (`core.net.tls13.keyschedule`) kullanır.

## Hızlı başlangıç: HTTP/3 istemci isteği {#quick-start-http-3-client-request}

`core.net.http3.Http3Client`, bir QUIC v1 bağlantısı açar (ALPN `"h3"` müzakere eder), HTTP/3 denetim ve QPACK tek yönlü akışlarını kurar ve çift yönlü QUIC akışları üzerinden istekler gönderir:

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

HTTP/3 çerçevelemesi olmadan ham çoklanmış QUIC akışları için `core.net.quic.QuicConnection.connect(&peer, config)` ile bağlanın ve `conn.open_bidi_stream().await` veya `conn.open_uni_stream().await` ile akışlar açın.

## Çalıştırılabilir hızlı başlangıç {#quick-start}

Sans-I/O QUIC yapılandırmasını, bağlantı kimliği doğrulamasını ve HTTP/3 ayar ilkellerini bir soket açmadan yerel olarak deneyebilirsiniz:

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

## Başvuru bölümleri {#reference-sections}

Her protokol katmanı, `core.net.*` modül ağacını yansıtan özel çok sayfalı bir başvuru bölümüne sahiptir:

| Katman | Modül(ler) | Başvuru bölümü | Alt sayfalar |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (ve `core.net.tls` akış sarmalayıcısı) | [`core.net.tls13`](/tr/docs/stdlib/net/tls/) | [El sıkışma](/tr/docs/stdlib/net/tls/handshake), [Eklentiler](/tr/docs/stdlib/net/tls/extensions), [Anahtar çizelgesi](/tr/docs/stdlib/net/tls/keyschedule), [Kayıt katmanı](/tr/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/tr/docs/stdlib/net/quic/) | [Çerçeveler](/tr/docs/stdlib/net/quic/frames), [Paketler](/tr/docs/stdlib/net/quic/packets), [Kriptografi](/tr/docs/stdlib/net/quic/crypto), [Aktarım parametreleri](/tr/docs/stdlib/net/quic/transport-params), [Kurtarma](/tr/docs/stdlib/net/quic/recovery) |
| **HTTP/3 ve QPACK** | `core.net.h3` ve `core.net.http3` | [`core.net.h3` / `core.net.http3`](/tr/docs/stdlib/net/http3/) | [Çerçeveler](/tr/docs/stdlib/net/http3/frames), [QPACK](/tr/docs/stdlib/net/http3/qpack), [Öncelik](/tr/docs/stdlib/net/http3/priority), [Sunucu itmesi](/tr/docs/stdlib/net/http3/server-push) |

## Üst düzey çalışma zamanı ve sans-I/O protokol motorları {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Katman | Üst düzey asenkron çalışma zamanı API'si | Sans-I/O tel ve durum makinesi motoru |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Ağ uygulamaları yazarken üst düzey çalışma zamanı API'lerini seçin. Özel olay döngülerine gömerken, deterministik benzetim testleri yazarken veya vekil sunucular ile protokol çözümleyicileri geliştirirken doğrudan sans-I/O protokol motorlarını kullanın.

## Cookbook örnekleri {#cookbook-examples}

- [`quic-client`](/tr/docs/cookbook/quic-client) — QUIC v1 bağlantısı açma ve çift yönlü akış verisi alışverişi.
- [`quic-server`](/tr/docs/cookbook/quic-server) — bir `QuicListener` bağlama ve çoklanmış akışları kabul etme.
- [`h3-client`](/tr/docs/cookbook/h3-client) — QUIC üzerinden HTTP/3 istekleri gönderme.
- [`h3-server`](/tr/docs/cookbook/h3-server) — `Http3Server` ile HTTP/3 yanıtları sunma.

## Durum {#status}

| Katman / modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — kayıtlar, anahtar çizelgesi, `ClientSm` / `ServerSm` el sıkışmaları ve tipli-durum `TlsClient` / `TlsServer` oturumları |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) ve [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` ve `TlsHttp1Runner` |

## Ayrıca bakınız {#see-also}

- [`core.net`](/tr/docs/stdlib/net) — ağ programlamaya genel bakış, TCP, UDP, DNS, HTTP/1.1 ve TLS akış sarmalayıcısı.
- [`core.net.http2`](/tr/docs/stdlib/http2) — TCP+TLS üzerinde HTTP/2 çerçeveleme ve HPACK.
- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — HTTP/1.1, HTTP/2 ve HTTP/3 tümleştirmeli HTTP sunucu çatısı.
