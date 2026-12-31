---
sidebar_position: 38
title: "Stos QUIC, HTTP/3 i TLS 1.3"
description: "Przegląd stosu transportowego w czystym Verum: QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) oraz HTTP/3 (RFC 9114) + QPACK (RFC 9204)."
status: partial
status_detail: "TLS 1.3 w czystym Verum (w tym automaty stanów uzgadniania klient/serwer oraz sesje z typowanym stanem TlsClient/TlsServer), QUIC v1, kodeki sieciowe HTTP/3/QPACK oraz adaptery serwerowe HTTP/3 i TLS dla Weft są zaimplementowane w core.net.{tls13, quic, h3, http3, weft}; zgodność obejmuje stabilne podmoduły stałych sieciowych/kodeków oraz częściowe pokrycie w czasie wykonania."
locale: "pl"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/pl/docs/stdlib/quic-http3"
---

# Stos QUIC, HTTP/3 i TLS 1.3 {#quic-http-3-tls-1-3-stack}

Verum dostarcza kompletny, nowoczesny stos transportowy w czystym Verum w
**Pierścieniu 5 — domena** (`core/rings.toml`), zbudowany na prymitywach
kryptograficznych Pierścienia 1.5 (`core.security.{aead, cipher, ecc}`,
`core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) oraz gniazdach
UDP/TCP V-LLSI bez zewnętrznych bibliotek TLS ani QUIC w języku C.

## Wybór warstwy transportowej {#choosing-a-transport-layer}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Aplikacyjny klient lub serwer HTTP/3 nad QUIC v1 z kompresją nagłówków QPACK | `Http3Client`, `Http3Server` | `core.net.http3` |
| Surowe multipleksowane dwukierunkowe/jednokierunkowe strumienie QUIC v1 nad UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Szyfrowane strumienie bajtów TLS 1.3 nad TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Deterministyczne maszyny stanowe protokołów sans-I/O dla własnych pętli zdarzeń, proxy lub DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Silniki sieciowe sans-I/O |
| HTTP/2 nad TCP+TLS lub pełne trasowanie serwera HTTP/1.1–3 w Weft | [`core.net.http2`](/pl/docs/stdlib/http2) lub [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) | Pokrewne moduły HTTP |

## Warstwy protokołów {#protocol-layering}

```mermaid
flowchart TB
    APP["Aplikacja / Serwer Weft (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (środowisko core.net.http3 i silnik sieciowy core.net.h3)"]
    QUIC["Transport QUIC v1 (core.net.quic: strumienie, pakiety, odzyskiwanie, CC)"]
    TLS["Uzgadnianie i harmonogram kluczy TLS 1.3 (core.net.tls13)"]
    UDP["Transport UDP (core.net.udp / core.net.quic.transport)"]
    SYS["Wywołania systemowe platformy V-LLSI (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

W przeciwieństwie do TCP+TLS, gdzie TLS ramkuje rekordy bezpośrednio nad
strumieniem bajtów, QUIC przenosi komunikaty uzgadniania TLS 1.3 wewnątrz
ramek `CRYPTO` i wykorzystuje harmonogram kluczy TLS 1.3
(`core.net.tls13.keyschedule`) do wyprowadzania kluczy ochrony pakietów oraz
ochrony nagłówków QUIC (`core.net.quic.crypto`).

## Szybki start: żądanie klienta HTTP/3 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` otwiera połączenie QUIC v1 (negocjując ALPN
`"h3"`), ustanawia jednokierunkowe strumienie sterowania HTTP/3 i QPACK oraz
wysyła żądania przez dwukierunkowe strumienie QUIC:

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

Dla surowych multipleksowanych strumieni QUIC bez ramkowania HTTP/3 połącz się
za pomocą `core.net.quic.QuicConnection.connect(&peer, config)` i otwieraj
strumienie przez `conn.open_bidi_stream().await` lub `conn.open_uni_stream().await`.

## Uruchamialny szybki start {#quick-start}

Możesz lokalnie przetestować prymitywy bez-I/O konfiguracji QUIC, walidacji identyfikatora połączenia oraz ustawień HTTP/3 bez otwierania gniazda:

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

## Sekcje referencyjne {#reference-sections}

Każda warstwa protokołu posiada dedykowaną wielostronicową dokumentację
odzwierciedlającą drzewo modułów `core.net.*`:

| Warstwa | Moduł(y) | Sekcja referencyjna | Podstrony |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (oraz opakowanie strumienia `core.net.tls`) | [`core.net.tls13`](/pl/docs/stdlib/net/tls/) | [Uzgadnianie](/pl/docs/stdlib/net/tls/handshake), [Rozszerzenia](/pl/docs/stdlib/net/tls/extensions), [Harmonogram kluczy](/pl/docs/stdlib/net/tls/keyschedule), [Warstwa rekordów](/pl/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/pl/docs/stdlib/net/quic/) | [Ramki](/pl/docs/stdlib/net/quic/frames), [Pakiety](/pl/docs/stdlib/net/quic/packets), [Kryptografia](/pl/docs/stdlib/net/quic/crypto), [Parametry transportowe](/pl/docs/stdlib/net/quic/transport-params), [Odzyskiwanie](/pl/docs/stdlib/net/quic/recovery) |
| **HTTP/3 & QPACK** | `core.net.h3` oraz `core.net.http3` | [`core.net.h3` / `core.net.http3`](/pl/docs/stdlib/net/http3/) | [Ramki](/pl/docs/stdlib/net/http3/frames), [QPACK](/pl/docs/stdlib/net/http3/qpack), [Priorytety](/pl/docs/stdlib/net/http3/priority), [Wypychanie przez serwer](/pl/docs/stdlib/net/http3/server-push) |

## Wysokopoziomowe API uruchomieniowe a silniki protokołów sans-I/O {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Warstwa | Wysokopoziomowe asynchroniczne API uruchomieniowe | Silnik sieciowy i maszyny stanowe sans-I/O |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Wybieraj wysokopoziomowe API uruchomieniowe podczas pisania aplikacji
sieciowych. Używaj bezpośrednio silników protokołów sans-I/O podczas
osadzania we własnych pętlach zdarzeń, pisania deterministycznych testów
symulacyjnych lub budowania serwerów proxy i analizatorów protokołów.

## Przykłady w księdze receptur (Cookbook) {#cookbook-examples}

- [`quic-client`](/pl/docs/cookbook/quic-client) — otwieranie połączenia QUIC v1 i wymiana danych na dwukierunkowym strumieniu.
- [`quic-server`](/pl/docs/cookbook/quic-server) — wiązanie `QuicListener` i przyjmowanie multipleksowanych strumieni.
- [`h3-client`](/pl/docs/cookbook/h3-client) — wysyłanie żądań HTTP/3 nad QUIC.
- [`h3-server`](/pl/docs/cookbook/h3-server) — serwowanie odpowiedzi HTTP/3 za pomocą `Http3Server`.

## Status {#status}

| Warstwa / moduł | Status | Zestaw testów zgodności |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — rekordy, harmonogram kluczy, uzgadniania `ClientSm` / `ServerSm` oraz sesje z typowanym stanem `TlsClient` / `TlsServer` |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) oraz [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` oraz `TlsHttp1Runner` |

## Zobacz także {#see-also}

- [`core.net`](/pl/docs/stdlib/net) — przegląd sieci, TCP, UDP, DNS, HTTP/1.1 oraz opakowanie strumienia TLS.
- [`core.net.http2`](/pl/docs/stdlib/http2) — ramkowanie HTTP/2 i HPACK nad TCP+TLS.
- [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) — framework serwera HTTP z integracją HTTP/1.1, HTTP/2 i HTTP/3.
