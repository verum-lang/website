---
sidebar_position: 2
title: Uzgadnianie TLS 1.3 (RFC 8446 §4)
description: "Maszyny stanów klienta i serwera o typowanych stanach, układy komunikatów, zwijanie transkryptu oraz weryfikacja biletów sesji."
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} oraz zbiorczy zestaw tls13 przechodzą w interpreterze; core-tests/net/tls13/handshake/client_sm pozostaje niezweryfikowany, a parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/pl/docs/stdlib/net/tls/handshake"
---

# Uzgadnianie TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` definiuje komunikaty, kodeki, skrót transkryptu
oraz maszyny stanów klienta i serwera w uzgadnianiu TLS 1.3. Klient przetwarza
każdy zdekodowany komunikat uzgadniania poprzez `ClientSm.on_handshake` i
zwraca kolejny stan wraz z wartością `StepOutput` (lub błędem `TlsError`).

## Szybki start {#quick-start}

Skonstruuj i zweryfikuj wpis tożsamości klucza współdzielonego (PSK) TLS 1.3 na potrzeby wznawiania sesji:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Typowana maszyna stanów {#typed-state-machine}

Każde ramię `ClientSm` przechowuje dokładny stan wymagany dla kolejnego
dozwolonego komunikatu uzgadniania:

```verum
// Każdy wariant ma przyrostek `Sm`, aby warianty sumy nie kolidowały
// z bazowymi typami rekordowymi stanów.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

- `ClientSm.start()` pobiera efemeryczne pary kluczy z `LocalDhePool`. Aplikacje
  dostarczające własne generowanie kluczy przekazują `&mut dyn DhePool` do
  `start_with_key_pool`. `DheKeyPair.from_x25519_secret` wyprowadza połowę
  publiczną ze świeżego klucza prywatnego dostarczonego przez wywołującego.
- `ServerConfig.new` przyjmuje łańcuch certyfikatów DER zaczynający się od liścia,
  `Heap<dyn CertSigner>`, `Heap<dyn DhePool>`, akceptowane wartości `NamedGroup`,
  preferencje ALPN oraz wartości `CipherSuite`. Każde uzgadnianie losuje świeże
  `ServerHello.random` i pobiera własną efemeryczną parę kluczy ze
  skonfigurowanej puli.
- `ServerSm` konsumuje `ClientHello`, emituje serię komunikatów serwera
  (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`,
  `Finished`) oraz weryfikuje komunikat `Finished` klienta przed przejściem do
  połączonej sesji.

:::note{title="Uwaga dotycząca interpretera dla dynamicznych uchwytów CertSigner"}
Interpreter zgłasza obecnie błąd podczas zwalniania ostatniego własnościowego
uchwytu do dynamicznie zaimplementowanego obiektu `CertSigner`.
:::

## Tabela komunikatów uzgadniania {#handshake-message-table}

| Kod typu | Komunikat | Moduł | Sekcja RFC 8446 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (syntetyczny skrót HRR) | `handshake.transcript` | §4.4.1 |

Każdy komunikat uzgadniania używa wspólnej 4-bajtowej otoczki:

```text
[msg_type u8] [length u24] [body ...]
```

Pomocniki z prefiksem długości (`vec_u8`, `vec_u16`, `vec_u24` w
`handshake.codec`) rezerwują miejsce na prefiks w buforze wyjściowym i
uzupełniają długość po powrocie synchronicznego domknięcia zapisującego; ciało
przekraczające szerokość prefiksu zwraca `CodecError.Overflow`, a zawodzące
domknięcie zapisujące pozostawia w buforze już zapisane bajty.

### Oferty PSK i rozwiązywanie SNI {#psk-offers-and-sni-resolution}

- **Oferty PSK (`handshake.psk`)**: skonstruuj każdą tożsamość przez
  `PskIdentity.new(identity, age)` (1–65 535 bajtów) i złóż oferty za pomocą
  `OfferedPsks.new(identities, binders)`. `encode_binders` emituje 1-bajtowe
  długości dla każdego 32–255-bajtowego wiązania (binder). Puste oferty,
  wiązania krótsze niż 32 bajty lub niezgodne liczebności zwracają
  `CodecError.InvalidValue`.
- **Rozwiązywanie SNI (`handshake.sni_resolver`)**: skonfiguruj
  `ExactMatchResolver` za pomocą `with_exact(host, identity)`,
  `with_wildcard(pattern, identity)` (wzorzec musi zaczynać się od `*.`) oraz
  `with_default(identity)`, parując łańcuchy zaczynające się od liścia z
  podpisującym poprzez `ServerIdentity.new(chain, signer)`. Dokładne nazwy
  hostów mają pierwszeństwo przed wzorcami wieloznacznymi pojedynczej etykiety,
  które mają pierwszeństwo przed wartością domyślną; niedopasowane lub
  nieobecne nazwy zwracają `SniResolveError.NoMatch` lub
  `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // zgodność ze urządzeniami pośredniczącymi (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Wymagania zgodności z urządzeniami pośredniczącymi (middlebox) wypełniane przez `ClientSm` i walidowane w `ServerHello` (`encode_client_hello` zapisuje pola tak, jak zostały przekazane):

- `legacy_version` to zawsze `0x0303`; TLS 1.3 (`0x0304`) jest negocjowany w
  rozszerzeniu `supported_versions`.
- `legacy_compression_methods` to zawsze `[0x00]`.
- `legacy_session_id` jest odsyłane przez serwer w polu `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest` i znaczniki degradacji wersji {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` i `HelloRetryRequest` współdzielą ten sam układ w sieci. Serwer
sygnalizuje ponowienie, ustawiając `ServerHello.random` na stały 32-bajtowy
skrót SHA-256 napisu `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Użyj `is_hello_retry_request(&server_hello)`, aby odróżnić HRR od zwykłego
`ServerHello`.

Zgodnie z RFC 8446 §4.1.3 serwer obsługujący TLS 1.3 negocjujący TLS 1.2 lub
1.1 umieszcza 8-bajtowy znacznik na końcu `ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` wykrywa oba znaczniki i przerywa połączenie błędem
`TlsError.ProtocolVersion`.

## Skrót transkryptu (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` gromadzi każdy bajt komunikatów uzgadniania począwszy od
`ClientHello1`. `Transcript.snapshot()` zwraca własnościową listę `List<Byte>`
o długości 32 bajtów dla `HashKind.Sha256` lub 48 bajtów dla
`HashKind.Sha384` bez mutowania bieżącego hashera. Po otrzymaniu
`HelloRetryRequest` funkcja `Transcript.reseed_for_hrr()` zastępuje bieżący
hasher świeżą instancją zainicjowaną syntetycznym ramkowaniem `message_hash`:

```text
nowy transkrypt := type(254) || length(hash_len) || Hash(ClientHello1)
```

## `Finished` MAC (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` to sekret ruchu uzgadniania strony zapisującej
(`client_handshake_traffic_secret` lub `server_handshake_traffic_secret`).
Obie maszyny stanów weryfikują dokładną długość skrótu i porównują
`verify_data` w czasie stałym. Po zweryfikowaniu komunikatu `Finished` klienta
`ServerSm` współdzieli wynegocjowaną sesję z wynikiem zakończenia, dzięki czemu
sekrety ruchu aplikacji pozostają dostępne po zwolnieniu maszyny stanów.

## `Certificate` i `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Po przetworzeniu komunikatu `Certificate` serwera metoda
`WaitCertVerify.received_certificate()` pożycza sparsowany certyfikat liścia,
a `received_chain_der()` pożycza surowe wpisy DER w kolejności sieciowej.
Uwierzytelnienie partnera nie jest ukończone, dopóki nie powiodą się kolejno
`CertificateVerify`, walidacja łańcucha zaufania/nazwy hosta oraz `Finished`;
`StepOutput.is_connected()` informuje, kiedy uzgadnianie zostało zakończone.

Aby zakodować łańcuch serwera, należy przekazać wpisy DER zaczynające się od
liścia do `CertificateMessage.server_chain`, które emituje pusty kontekst żądania
i puste rozszerzenia dla poszczególnych wpisów.

`CertificateVerify` podpisuje:

```text
64 * 0x20 (spacja ASCII)
|| context_string
|| 0x00
|| Transcript-Hash(do komunikatu Certificate włącznie)
```

Łańcuchy kontekstu to `"TLS 1.3, server CertificateVerify"` (od serwera do
klienta) oraz `"TLS 1.3, client CertificateVerify"` (od klienta do serwera).
Zgodnie z RFC 8446 §4.4.3 algorytmy SHA-1 i RSA PKCS#1 v1.5 są zabronione w
`CertificateVerify`; wymusza to `SignatureScheme.is_valid_for_certificate_verify()`.

## Pełny przelot 1-RTT {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [rozszerzenia grease]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [opcjonalny ChangeCipherSpec dla zgodności z urządzeniami pośredniczącymi]
-> Finished
-> (dane aplikacji)

<- NewSessionTicket * N
```

## Komunikaty po uzgodnieniu i wznawianie z biletu {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: rotuje klucze ruchu aplikacji przez
  `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}`
  przyjmują jako ostatni argument uniksowy znacznik czasu bez znaku (w sekundach),
  uwierzytelniają czas życia, maskę wieku, czas wystawienia i limit danych
  early-data wewnątrz zaszyfrowanego biletu przy użyciu świeżej entropii OS
  (zawodząc bezpiecznie przez odrzucenie w razie błędu entropii) oraz odrzucają
  `lifetime_seconds > 604_800` (7 dni) błędem `IssueError.Ticket(TicketError.MalformedTicket)` (czas życia `0` wyłącza wznawianie).
- **Stan wznawiania klienta (`handshake.resumption`)**: `client_session_from_nst`
  tworzy `ClientSession` zapisujący lokalny monotoniczny czas odbioru;
  `offer_identity(now)` oblicza nieprzezroczystą tożsamość i zaciemniony wiek biletu.
- **Weryfikacja PSK serwera (`handshake.resume_verify`)**:
  `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` zwraca
  `Result<ResumedSession, ResumeVerifyError>`, udostępniając
  `selected_identity()` (indeks od 0) oraz `early_data_limit()`. Odchylenie
  wieku przekraczające 10 sekund zezwala na wznowienie 1-RTT z zerowym limitem
  early-data; wyłącznie indeks tożsamości `0` może otrzymywać early-data, a
  serwery muszą nadal wymuszać ochronę przed powtórzeniami
  (`core.net.tls13.handshake.zero_rtt_antireplay`). Niezgodności wiązań
  kończą się błędem `ResumeVerifyError.BinderMismatch`, a przeterminowane,
  datowane w przyszłość lub starsze nieuwierzytelnione bilety są pomijane.

## Zobacz także {#see-also}

- [Przegląd `core.net.tls13`](/pl/docs/stdlib/net/tls/) — mapa modułu i tabela zgodności.
- [Rozszerzenia (RFC 8446 §4.2)](/pl/docs/stdlib/net/tls/extensions) — konteksty nośników i formaty sieciowe.
- [Harmonogram kluczy (RFC 8446 §7)](/pl/docs/stdlib/net/tls/keyschedule) — łańcuch wyprowadzania sekretów.
- [Warstwa rekordów (RFC 8446 §5)](/pl/docs/stdlib/net/tls/record-layer) — ramkowanie AEAD i `HandshakeReassembler`.
