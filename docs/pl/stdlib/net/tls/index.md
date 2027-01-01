---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Implementacja RFC 8446, RFC 8449 oraz RFC 8879 w czystym języku Verum z typowanymi fazami uzgadniania, liniowym harmonogramem kluczy HKDF oraz prymitywami X25519/Ed25519 w czystym Verum."
status: partial
status_detail: "Podmoduły kodów (alert, cipher_suite, named_group, sig_scheme, version) są stabilne w interpreterze; zbiorczy zestaw tls13 oraz zestawy cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} i session.state mają częściowe pokrycie w interpreterze; parytet natywnego AOT wymaga osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/pl/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` jest silnikiem protokołu TLS 1.3 w czystym Verum (**Pierścień
5 — domena** w `core/rings.toml`). Stanowi zaplecze dla wysokopoziomowej fasady
strumieniowej [`core.net.tls`](/pl/docs/stdlib/net#tls-transport) (`TlsStream`,
`TlsConfig`, `TlsConnector`, `TlsAcceptor` oraz `SystemCerts` z obsługą
`SSL_CERT_FILE` i ładowaniem systemowego pakietu CA) bez konieczności używania
zewnętrznych bibliotek TLS w języku C.

## Wybór warstwy TLS 1.3 {#choosing-a-tls13-layer}

| Potrzeba | Moduł(y) | Główne typy i punkty wejścia |
| --- | --- | --- |
| Wysokopoziomowe gniazda TLS klienta/serwera z głównymi urzędami CA systemu | [`core.net.tls`](/pl/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Typowane sesje klienta/serwera sans-I/O (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Bezpośrednie maszyny stanowe uzgadniania RFC 8446, rozszerzenia i trasowanie SNI | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Liniowy harmonogram kluczy HKDF i skrót transkryptu | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Ochrona rekordów, ramkowanie oraz negocjacja szyfrów/grup/podpisów | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| Wczesne dane 0-RTT, bilety sesji i ochrona przed powtórzeniami | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Szybki start {#quick-start}

Uzgodnij zestaw szyfrów TLS 1.3 i zweryfikuj obsługę podpisów Ed25519 bez otwierania gniazda sieciowego:

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## Zgodność ze specyfikacjami {#specification-alignment}

| Specyfikacja | Tytuł | Zakres |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Warstwa rekordów, maszyny stanowe uzgadniania, harmonogram kluczy HKDF, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Wyrównanie śladów na poziomie sieciowym |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Rozszerzenie `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Funkcje pomocnicze greasingu rozszerzalności |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Rozszerzenie `compress_certificate` oraz skompresowane komunikaty certyfikatów |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Prymityw wyprowadzania harmonogramu kluczy |

TLS 1.3 w języku Verum kładzie nacisk na dwie własności strukturalne:

1. **Typowane fazy sesji i uzgadniania** — `TlsClient<Phase>` i `TlsServer<Phase>` przenoszą swoją fazę cyklu życia (`Handshaking`, `Established`, `Closed`) na poziomie typów, a `ClientSm` / `ServerSm` kodują każdy krok uzgadniania RFC 8446 jako jawny wariant stanu.
2. **Etapowy harmonogram kluczy i monotoniczny transkrypt** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` i `TrafficSecret` to odrębne typy konsumujące migawki `Transcript`, co zapobiega pomyleniu sekretów między etapami.

## Mapa modułów {#module-map}

| Zagadnienie | Moduł | Kluczowe typy i funkcje |
| --- | --- | --- |
| Warstwa rekordów | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Harmonogram kluczy | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Maszyny stanowe uzgadniania | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (alias `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Typowane sesje | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Zestawy szyfrów | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Grupy nazwane | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Schematy podpisów | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Rozszerzenia | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Alerty i błędy | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT i wznawianie | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Ochrona przed powtórzeniami | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| Trasowanie SNI | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Kompresja certyfikatów | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` oraz funkcje pomocnicze kodów RFC 8701 |

## Przepływ typowanej sesji {#typed-session-flow}

Zbuduj konfigurację klienta z aplikacyjnym `TrustStore`, świeżą 32-bajtową
wartością z CSPRNG dla `ClientHello.random` oraz oferowanymi grupami nazwanymi,
zestawami szyfrów, schematami podpisów i protokołami ALPN:

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` rozpoczyna uzgadnianie i zwraca
`Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` niosące wychodzące bajty
uzgadniania `ClientHello`. Przekazuj każdy zdekodowany komunikat uzgadniania
drugiej strony do `progress(self, &inbound) -> Result<Progress, TlsError>`
(konsumując bieżący uchwyt). Wywołaj `take_pending()` na sesji
zwróconej wewnątrz `Progress.Continue` lub `Progress.Done`, aby jednorazowo
opróżnić zakolejkowane wychodzące bajty uzgadniania; ostatni przelot klienta
niesie `Finished`, który warstwa rekordów chroni kluczem ruchu uzgadniania
klienta przed wysłaniem danych aplikacji ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Ustanowione `TlsClient<Established>` lub `TlsServer<Established>` udostępnia
`write(&mut self, data: &[Byte])` oraz `recv(&mut self, wire: &[Byte])`.
`TlsServer<Closed>.connected_summary()` zapożycza podsumowanie negocjacji na
czas życia zamkniętego serwera. Zarówno wymiana kluczy X25519, jak i podpisywanie/weryfikacja
Ed25519 (`core.security.ecc.ed25519`) działają w czystym Verum bez zewnętrznych
bibliotek kryptograficznych C.

## Harmonogram kluczy (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Harmonogram kluczy to liniowy łańcuch HKDF z odrębnymi typami dla każdego
etapu, dzięki czemu pomylenie sekretów między etapami jest odrzucane w czasie
kompilacji:

```text
zero_salt                        PSK (lub zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret` i `TrafficSecret` znajdują się
w `core.net.tls13.keyschedule.schedule` i obsługują zarówno `HashKind.Sha256`,
jak i `HashKind.Sha384`.

## Niezmienniki protokołu {#protocol-invariants}

Architektura modułu egzekwuje następujące podstawowe niezmienniki RFC 8446
w swoich typach i kodekach:

| Niezmiennik | Egzekwowany w |
| --- | --- |
| Jednokierunkowy licznik sekwencji AEAD rośnie monotonicznie i zawodzi bezpiecznie (fail closed) przy przepełnieniu `UInt64` | `core.net.tls13.record.aead` (`AeadState`) |
| Jednorazowa liczba (nonce) AEAD na rekord równa się statycznemu 12-bajtowemu IV XOR 64-bitowy licznik sekwencji big-endian (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` ma unikalne elementy i jest niepusta; SHA-1 oraz RSA PKCS#1 v1.5 są odrzucane dla `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Każdy `CipherSuite` odwzorowuje się jednoznacznie na parę `(AeadKind, HashKind)` z RFC 8446 | `core.net.tls13.cipher_suite` |
| `Transcript` rozszerza się monotonicznie i ponownie zasiewa przez syntetyczny `message_hash` przy HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Wartowniki obniżenia wersji (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) przerywają uzgadniania z zaniżoną wersją (§4.1.3) | `core.net.tls13.version` & `client_sm` |
| Rotujący dwukubełkowy filtr Blooma `ReplayCache` pokrywa pełne okno świeżości z nakładką okresu karencji (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Weryfikacja MAC w czasie stałym dla `Finished` i wiązadeł PSK | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Obsługa buforów sekretów"}
`SecretBytes` opakowuje `List<Byte>` jako typowany nośnik sekretu; automatyczne zerowanie przy usunięciu (drop) nie jest jeszcze emitowane przez kompilator, więc wywołujący o ścisłych wymaganiach czyszczenia pamięci powinni jawnie nadpisywać wrażliwe bufory przed ich usunięciem.
:::

## 0-RTT i wznawianie sesji {#0-rtt-and-session-resumption}

Po odebraniu komunikatu `Finished` klienta serwer może wystawić jeden lub
więcej komunikatów `NewSessionTicket` poprzez `core.net.tls13.handshake.ticket_issuer`.
Po stronie ustanowionego klienta `recv` udostępnia najnowsze zdarzenie
po uzgadnianiu przez `last_post_handshake()`. Gdy zwróci ono
`Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, przejmij własność
biletu przed przetworzeniem kolejnego komunikatu po uzgadnianiu lub przed
wywołaniem `close()` (które przechodzi do `TlsClient<Closed>`, gdzie `last_post_handshake()` nie jest już udostępniane).

`TlsClient.new(config)` zawsze rozpoczyna świeże uzgadnianie 1-RTT; publiczny
konstruktor wznawianego klienta, który przedstawia zapisany bilet i wysyła
wczesne dane aplikacji, nie jest jeszcze udostępniony na `TlsClient`. Weryfikacja
PSK po stronie serwera (`core.net.tls13.handshake.resume_verify.verify_offered_psks`)
oraz ochrona przed powtórzeniami 0-RTT (`ReplayCache` z rotującymi filtrami
Blooma i śledzeniem jednorazowych biletów) są dostępne jako komponenty sans-I/O.

## Uwierzytelnianie po uzgadnianiu i odciążenie kTLS {#post-handshake-authentication-ktls-offload}

- **Uwierzytelnianie po uzgadnianiu (RFC 8446 §4.6.2):** `core.net.tls13.handshake.extension` modeluje rozszerzenie sieciowe `Extension.PostHandshakeAuthExt` (ID 49), a `core.net.tls13.handshake.messages` koduje i dekoduje `CertificateRequest` (typ 13). Automatyczne ponowne uwierzytelnianie klienta po uzgadnianiu nie jest podłączone do `TlsClient`/`TlsServer`.
- **Odciążenie Kernel TLS (kTLS):** kTLS jest udostępnione na opakowaniu strumienia [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/pl/docs/stdlib/net#tls-transport), a nie wewnątrz `core.net.tls13.record`. Po ukończeniu uzgadniania TLS 1.3 na gnieździe Linuxa `enable_ktls` instaluje wynegocjowane klucze ruchu na gnieździe jądra, dzięki czemu kolejne odczyty i zapisy odciążają AEAD do jądra, zachowując logikę uzgadniania, `KeyUpdate` i alertów w Verum.

## Strony szczegółowe {#deep-dive-pages}

- [Maszyna stanowa uzgadniania (RFC 8446 §4)](/pl/docs/stdlib/net/tls/handshake) — przebieg `ClientSm` / `ServerSm`, komunikaty uzgadniania, zwijanie transkryptu, ponowne zasianie HRR, MAC `Finished`, `CertificateVerify` oraz weryfikacja biletów wznawiania.
- [Rozszerzenia (RFC 8446 §4.2)](/pl/docs/stdlib/net/tls/extensions) — katalog rozszerzeń z układem binarnym, kontekstami nośników, GREASE, PSK, wczesnymi danymi oraz parametrami transportowymi QUIC.
- [Harmonogram kluczy (RFC 8446 §7)](/pl/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, wyprowadzanie kluczy wczesnych/uzgadniania/głównych, klucze ruchu oraz rotacja `KeyUpdate`.
- [Warstwa rekordów (RFC 8446 §5)](/pl/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, dopełnienie wewnętrznego tekstu jawnego, `AeadState` seal/open, konstrukcja nonce oraz `HandshakeReassembler`.

## Status {#status}

| Podmoduł | Status | Zestaw testów zgodności |
| --- | --- | --- |
| `core.net.tls13` (parasol) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` i `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Zobacz także {#see-also}

- [`core.net.tls`](/pl/docs/stdlib/net#tls-transport) — wysokopoziomowe `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` oraz `enable_ktls`.
- [`core.net.quic`](/pl/docs/stdlib/net/quic/) — QUIC przenosi `core.net.tls13.handshake` wewnątrz ramek `CRYPTO`.
- [`core.net.h3`](/pl/docs/stdlib/net/http3/) — HTTP/3 negocjowany przez ALPN nad QUIC.
- [`core.security`](/pl/docs/stdlib/security/overview) — `TrustStore.verify` dla X.509, AEAD, krzywe oraz prymitywy HKDF.
