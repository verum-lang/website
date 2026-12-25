---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Czysta implementacja RFC 8446 + RFC 8449 + RFC 8879 w języku Verum z typowanymi fazami uzgadniania, transkryptami dowiedzionymi typami uściślającymi oraz niezmiennikami sesji sprawdzanymi przez SMT."
locale: "pl"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "95a4e41f6e6248be"
slug: "/pl/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Czysta implementacja protokołu TLS 1.3 w języku Verum, stanowiąca zaplecze dla
wysokopoziomowej fasady strumieniowej
[`core.net.tls`](/pl/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`
oraz `SystemCerts` z obsługą `SSL_CERT_FILE` i ładowaniem systemowego pakietu
CA) z w pełni typowanym potokiem weryfikowanym typami uściślającymi. Moduł
śledzi następujące specyfikacje:

| Specyfikacja | Tytuł | Zakres |
|--------------|-------|--------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Warstwa rekordów, uzgadnianie, harmonogram kluczy, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Pokrycie wektorami testowymi KAT na poziomie bajtów |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Rozszerzenie `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Współpraca z kompresją brotli / zstd |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Prymityw harmonogramu kluczy |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | Semantyka wczesnych danych DTLS 1.3 | Odniesienie krzyżowe dla QUIC 0-RTT |

Projekt TLS 1.3 w języku Verum świadomie odbiega w dwóch aspektach od
implementacji odwzorowujących bezpośrednio format sieciowy:

1. **Typowane fazy uzgadniania** — wartość sesji przenosi swój stan uzgadniania
   jako parametr typu. Przejście ze stanu `Handshaking` do `Established` jest
   przejściem typu, a nie sprawdzeniem w czasie wykonania.
2. **Skrót transkryptu jako parametr zależny** — każdy komunikat uzgadniania
   jest indeksowany skrótem prefiksu, do którego musi zostać dopisany, dzięki
   czemu błędy niezgodności transkryptu (np. klasy Lucky-13) stają się błędami
   czasu kompilacji zamiast przerwań protokołu w czasie wykonania.

## Mapa modułów {#module-map}

| Obszar | Moduł | Kluczowe typy |
|--------|-------|---------------|
| Warstwa rekordów | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Harmonogram kluczy | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Sterownik uzgadniania | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Typowana sesja | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Zestawy szyfrów | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Nazwane grupy | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Schematy podpisu | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Rozszerzenia | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Alerty | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / wznawianie | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Uwierzytelnianie po uzgodnieniu | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, wyzwalacz `CertificateRequest` |
| Ochrona przed powtórzeniem | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, filtr Blooma + rejestr trafień |
| Przekazanie do kTLS | `core.net.tls13.record.ktls` | Warstwa rekordów odciążana do jądra Linux 5.x |

## Typowany przepływ sesji {#typed-session-flow}

Skonstruuj konfigurację klienta za pomocą magazynu zaufania aplikacji, świeżej
32-bajtowej wartości CSPRNG dla `ClientHello.random` oraz oferowanych grup,
zestawów szyfrów, schematów podpisu i protokołów ALPN.

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` rozpoczyna uzgadnianie i zwraca sesję w trakcie
uzgadniania oraz wychodzące bajty `ClientHello`. Przekaż pojedynczy zdekodowany
komunikat uzgadniania do `progress`. Wywołaj `take_pending()` na sesji
zwróconej przez `Progress.Continue` lub `Progress.Done`. Przenosi ono jednorazowo
zakolejkowane komunikaty uzgadniania. Końcowa seria komunikatów klienta zawiera
`Finished`. Warstwa rekordów musi zabezpieczyć ten komunikat kluczem ruchu
uzgadniania klienta przed wysłaniem danych aplikacji.
[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Nawiązany klient lub serwer udostępnia `write` i `recv`.
`TlsServer<Closed>.connected_summary()` pożycza podsumowanie negocjacji na czas
życia zamkniętego serwera. Zarówno wyprowadzanie klucza współdzielonego X25519
(`verum.x25519.scalar_mult`), jak i podpisywanie/weryfikacja Ed25519
(`core.security.ecc.ed25519`) działają bez zewnętrznych bibliotek
kryptograficznych w języku C.

## Harmonogram kluczy (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Harmonogram kluczy stanowi liniowy łańcuch HKDF. Każde wyprowadzenie jest osobną
funkcją, dzięki czemu błędne oznaczenie sekretu (np. wyprowadzenie sekretu
`c hs traffic` z `server_handshake_secret`) jest wychwytywane przez system
typów:

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

Trzy punkty wejścia (`early_secret`, `handshake_secret`, `master_secret`) są
odrębnymi typami; `derive_secret` jest sparametryzowany modułowo względem
funkcji skrótu (`Sha256`, `Sha384`).

## Kontrakty uściślające (V1–V9) {#refinement-contracts-v1-v9}

Niezmienniki zakodowane na poziomie typów i rozstrzygane przez `verum verify`:

| # | Niezmiennik | Moduł |
|---|-------------|-------|
| V1 | Numer sekwencyjny rekordu monotoniczny (dla każdego kierunku) | `record` |
| V2 | Nonce AEAD = statyczny IV xor licznik sekwencji (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` ma unikalne elementy + niepuste | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` odpowiada rodzajowi skrótu (niezmiennik krotki TLS 1.3) | `cipher_suite` |
| V5 | Skrót transkryptu rozszerza się monotonicznie | `handshake.transcript` |
| V6 | `CertificateRequest` uwierzytelniania po uzgodnieniu jest dozwolony w 0 lub więcej miejsc | `handshake.post_handshake_auth` |
| V7 | Okno antypowtórzeniowe `(psk_id, ClientHello hash)` nigdy się nie kurczy | `handshake.zero_rtt_antireplay` |
| V8 | Poziomy alertów (`Warning`/`Fatal`) wyczerpują wyliczenie opisów | `alert` |
| V9 | Granice aktualizacji klucza ≥ limit poufności | współdzielone z `key_update` w QUIC |

Każdy niezmiennik ma plik twierdzenia w katalogu
`vcs/specs/L2-standard/net/tls13/`. Dowody opierają się na aksjomatyzacji
HKDF względem specyfikacji RFC 5869 (widocznej przez
`verum audit --framework-axioms`).

## 0-RTT / wznawianie sesji {#0-rtt-resumption}

Serwer może wysłać `NewSessionTicket` po odebraniu komunikatu `Finished`
klienta. Na nawiązanym kliencie wywołanie `recv` udostępnia najnowsze zdarzenie
po uzgodnieniu poprzez `last_post_handshake()`. Gdy zdarzeniem tym jest
`NewSession(ticket)`, wywołujący staje się właścicielem biletu. Odbierz go
przed przetworzeniem kolejnego komunikatu po uzgodnieniu lub zamknięciem sesji.
`close` czyści to zdarzenie. [RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` rozpoczyna nowe uzgadnianie. Przedstawienie
zapisanego biletu i wysłanie wczesnych danych aplikacji wymagają konstruktora
wznawianego klienta, którego publiczne API nie udostępnia.

Serwer musi egzekwować ochronę przed powtórzeniami (anti-replay).
`zero_rtt_antireplay` oferuje dwie strategie — bilety jednorazowego użycia
(zużywane przy pierwszym użyciu) oraz deduplikację filtrem Blooma po
`(psk_id, ClientHello-hash)` — zgodnie z RFC 8446 §8.

## Uwierzytelnianie po uzgodnieniu (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` pozwala serwerowi wystawić
`CertificateRequest` w dowolnym momencie po zakończeniu uzgadniania. Typowana
sesja przenosi parametr fantomowy `HasClientAuth`, który zmienia wartość po
wysłaniu przez klienta komunikatu `Certificate` po uzgodnieniu, dzięki czemu
warstwa aplikacji może potwierdzić `client.is_authenticated()` w kontekście
typów uściślających.

## Odciążanie do kTLS {#ktls-offload}

`core.net.tls13.record.ktls` udostępnia warstwę rekordów odciążaną do jądra
Linux 5.x: po zakończeniu uzgadniania `TlsClient<Established>` może przekazać
swoje klucze ruchu do jądra poprzez `setsockopt(TLS_TX)` /
`setsockopt(TLS_RX)`. Kolejne operacje `write`/`read` przechodzą wówczas przez
zwykłe I/O gniazda `TcpStream` — jądro realizuje szyfrowanie AEAD. Oszczędza
to kopię w płaszczyźnie danych bez osłabiania gwarancji maszyny stanów TLS 1.3
(uzgadnianie, aktualizacja klucza, alerty i uwierzytelnianie po uzgodnieniu
pozostają w Verum).

## Testowanie {#testing}

- Ślady RFC 8448 na poziomie bajtów:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Testy alertów sprawdzają każdy opis alertu na obu poziomach.
- Testy jednostkowe pamięci podręcznej anti-replay symulują filtry Blooma
  z 10⁶ wpisów i weryfikują odsetek wyników fałszywie dodatnich.

## Strony szczegółowe {#deep-dive-pages}

- [Maszyna stanów uzgadniania (RFC 8446 §4)](/pl/docs/stdlib/net/tls/handshake) — przejścia
  klienta i serwera oparte na typowanych stanach, wszystkie 10 komunikatów
  uzgadniania, zwijanie skrótu transkryptu + ponowna inicjacja HRR, MAC
  komunikatu `Finished`, kontekst `CertificateVerify`.
- [Rozszerzenia (RFC 8446 §4.2)](/pl/docs/stdlib/net/tls/extensions) — pełny katalog
  z układem binarnym: SNI, ALPN, `key_share`, `supported_versions`, PSK,
  `early_data`, `signature_algorithms(_cert)`, `cookie`, `status_request`,
  `record_size_limit`, `quic_transport_parameters`.
- [Harmonogram kluczy (RFC 8446 §7)](/pl/docs/stdlib/net/tls/keyschedule) —
  `HKDF-Expand-Label`, `Derive-Secret`, łańcuch early → handshake → master,
  twierdzenia V1/V2.
- [Warstwa rekordów (RFC 8446 §5)](/pl/docs/stdlib/net/tls/record-layer) — nagłówek
  zewnętrzny `TLSPlaintext`, `TLSInnerPlaintext`, szyfrowanie/odszyfrowywanie AEAD,
  konstrukcja nonce, monotoniczność V8.

## Zobacz też {#see-also}

- [`core.net.quic`](/pl/docs/stdlib/net/quic/) — QUIC wykorzystuje `tls13.handshake`
  poprzez ramki CRYPTO; warstwa `session` jest współdzielona.
- [`core.net.h3`](/pl/docs/stdlib/net/http3/) — protokół HTTP/3 negocjowany
  przez ALPN działa na jego szczycie.
- [`core.security`](/pl/docs/stdlib/security/overview) — walidacja łańcucha
  certyfikatów (`TrustStore.verify(...)`) oraz prymitywy szyfrów / AEAD / KDF
  wykorzystywane przez harmonogram kluczy.

## Status {#status}

`core.net.tls13` implementuje maszynę stanów uzgadniania 1-RTT i 0-RTT z RFC
8446, harmonogram kluczy HKDF, `HelloRetryRequest`, uwierzytelnianie po
uzgodnieniu po stronie serwera, pamięci podręczne anti-replay (strategie
oparte na filtrze Blooma i rejestrze trafień), ochronę rekordów oraz
odciążanie Linux kTLS, wsparte czystymi prymitywami X25519 i Ed25519 w języku
Verum.

Pokrycie testami zgodności w podmodułach `core.net.tls13` jest częściowe
w interpreterze, a konstruktor wznawianego klienta służący do przedstawienia
zapisanego biletu wraz z wczesnymi danymi aplikacji nie jest udostępniony
w publicznym API `TlsClient`. Sprawdź `core-tests/INVENTORY.md`, aby poznać
status zgodności poszczególnych podmodułów, oraz katalog
`vcs/specs/L2-standard/net/tls13/`, aby zobaczyć znane ślady odpowiedzi z RFC
8448 oraz twierdzenia uściślające rozstrzygane przez SMT (`V1`, `V2`, `V8`).

Higiena bezpieczeństwa w całym module wymusza porównywanie sekretów w czasie
stałym, zerowanie buforów bajtowych sekretów przy zwalnianiu, zapobieganie
obniżeniu wersji protokołu, entropię z platformowego CSPRNG, ochronę przed
powtórzeniami 0-RTT oraz odrzucanie zniekształconych danych wejściowych.
