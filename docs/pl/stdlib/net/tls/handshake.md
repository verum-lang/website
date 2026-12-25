---
sidebar_position: 2
title: Uzgadnianie TLS 1.3 (RFC 8446 §4)
description: Maszyny stanów klienta i serwera oparte na typowanych stanach, układy komunikatów i zwijanie transkryptu.
locale: "pl"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/pl/docs/stdlib/net/tls/handshake"
---

# Uzgadnianie TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` definiuje komunikaty i stany uzgadniania TLS 1.3.
Klient przetwarza każdy zdekodowany komunikat uzgadniania poprzez
`ClientSm.on_handshake` i zwraca kolejny stan albo błąd TLS.

## Typowana maszyna stanów {#typed-state-machine}

Stan klienta przechowuje dane potrzebne dla kolejnego komunikatu.

```verum
// Każdy wariant ma przyrostek `Sm` — nazwy bez przyrostka to typy rekordowe
// stanów, a warianty sumy nie mogą z nimi kolidować.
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

`ClientSm.start()` pobiera efemeryczne pary kluczy z `LocalDhePool`.
Aplikacja dysponująca własnym źródłem kluczy efemerycznych może przekazać
`DhePool` do `start_with_key_pool`. `DheKeyPair.from_x25519_secret` wylicza
część publiczną ze świeżego klucza prywatnego dostarczonego przez
wywołującego. Klient wysyła każdą część publiczną i zachowuje pasującą
część prywatną na potrzeby `ServerHello`. Po wybraniu X25519 klient QUIC może
wyemitować pakiet Initial zawierający TLS `ClientHello`, jego 32-bajtową
wartość losową oraz 32-bajtowy klucz publiczny X25519. Ta ścieżka wykonuje się
w interpreterze zarówno z kodu źródłowego, jak i ze zserializowanego kodu
bajtowego.

`ServerConfig.new` przyjmuje łańcuch certyfikatów DER zaczynający się od liścia,
`Heap<dyn CertSigner>`, `Heap<dyn DhePool>`, akceptowane grupy, preferencje
ALPN oraz zestawy szyfrów. Każde uzgadnianie serwera losuje nową wartość
`ServerHello.random`. Połączenia korzystające ze współdzielonej polityki
używają tego samego podpisującego i proszą skonfigurowaną pulę o własną
efemeryczną parę kluczy. Blokada na puli obejmuje wyłącznie to żądanie.

`ServerSm` oczekuje na `ClientHello`, generuje swoją serię komunikatów
i weryfikuje `Finished` klienta przed zgłoszeniem nawiązanej sesji.

## Tabela komunikatów uzgadniania {#handshake-message-table}

| Kod typu | Komunikat | Moduł | KAT |
|:--------:|-----------|-------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | ten sam | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | ten sam | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | ten sam | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | ten sam | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | ten sam | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | ten sam | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | ten sam | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | ten sam | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | ten sam | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (syntetyczny, §4.4.1) | ten sam | [`derive_secret_label_bytes`](#references) |

Każdy komunikat koduje się ze wspólnym 4-bajtowym nagłówkiem:

```
[msg_type u8] [length u24] [body ...]
```

Przetestowanie pełnego cyklu kodowanie → dekodowanie znajduje się w
[`handshake_roundtrip`](#references) dla wszystkich 10 emitowanych wariantów.

Koder rezerwuje miejsce na długość w wyjściu i uzupełnia je po pomyślnym
zapisaniu ciała. Błąd piszącego pozostawia w buforze bajty dopisane wcześniej.
Ciało zbyt duże dla swojego prefiksu zwraca `CodecError.Overflow`. Publiczne
funkcje `vec_u8`, `vec_u16` oraz `vec_u24` wymagają synchronicznego piszącego.

W przypadku oferty PSK skonstruuj każdą tożsamość przez
`PskIdentity.new(identity, age)`, a następnie przekaż tożsamości wraz
z odpowiadającymi im wiązaniami do `OfferedPsks.new`. Oba konstruktory
zwracają `Result<..., CodecError>`. Tożsamość zawiera od 1 do 65 535 bajtów.
`encode_binders` zapisuje jeden bajt długości dla każdego 32–255-bajtowego
wiązania. Pusta oferta, wiązanie krótsze niż 32 bajty lub niezgodna liczba
tożsamości i wiązań są odrzucane z błędem `CodecError.InvalidValue`.

Skonfiguruj `ExactMatchResolver` z `core.net.tls13.handshake.sni_resolver`
za pomocą `with_exact(host, identity)`, `with_wildcard(pattern, identity)` oraz
`with_default(identity)`. Każda metoda zwraca skonfigurowany obiekt
rozwiązujący; wzorzec wieloznaczny musi zaczynać się od `*.`, w przeciwnym
razie `with_wildcard` pozostawia obiekt bez zmian.
`ServerIdentity.new(chain, signer)` przechowuje razem łańcuch certyfikatów
(od liścia) oraz backend podpisujący. Dokładne dopasowanie hosta ma
pierwszeństwo przed wzorcem wieloznacznym, który dopasowuje jedną niepustą
etykietę. Wartość domyślna obejmuje niedopasowane lub nieobecne nazwy.
Obiekt rozwiązujący bez pasującego wpisu i bez wartości domyślnej zwraca
`SniResolveError.NoMatch` lub `SniResolveError.NoSniProvided`.

Interpreter obecnie zgłasza błąd przy zwalnianiu ostatniego posiadanego
uchwytu do dynamicznie zaimplementowanego `CertSigner`.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← zgodność z middleboksami (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Pułapki zgodności z urządzeniami pośredniczącymi (middlebox) wbudowane
w koder:

- `legacy_version` to zawsze `0x0303`; rzeczywista wersja znajduje się
  w rozszerzeniu `supported_versions`.
- `legacy_compression_methods` to zawsze `[0x00]`.
- `legacy_session_id` jest odsyłane z powrotem przez serwer jako
  `legacy_session_id_echo`; typowa jest wartość 32-bajtowa.

## ServerHello i HelloRetryRequest {#serverhello-and-helloretryrequest}

`ServerHello` i HRR współdzielą ten sam kształt binarny. Serwer sygnalizuje
„żądanie ponownej próby”, ustawiając pole `random` na stały 32-bajtowy
skrót SHA-256 napisu `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Wykrywanie po stronie klienta: dokładne porównanie co do bajtu odebranej
wartości losowej z `HRR_RANDOM`. Serwery MUSZĄ emitować dokładnie tę wartość;
zobacz [`hrr_random_sentinel`](#references).

## Strażnik obniżenia wersji (§4.1.3) {#downgrade-sentinel-4-1-3}

Serwer obsługujący TLS 1.3, który zostanie zmuszony do negocjacji TLS 1.2,
musi ustawić ostatnie 8 bajtów pola `ServerHello.random` na wartość strażnika:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Klient znający TLS 1.3 wykrywa dowolny z tych strażników w komunikacie
`ServerHello` dla wersji 1.2 i przerywa z błędem `TlsError.ProtocolVersion`.
Zobacz [`version_codepoints`](#references).

## Skrót transkryptu (§4.4.1) {#transcript-hash-4-4-1}

Pojedyncza bieżąca funkcja skrótu kumuluje każdy bajt komunikatów
uzgadniania od `ClientHello1` aż do bieżącego miejsca.
`Transcript.snapshot()` zwraca posiadaną listę `List<Byte>` o długości
32 bajtów dla SHA-256 lub 48 bajtów dla SHA-384. Typ `HashKind` zestawu
szyfrów implementuje `Clone`. Klonowanie selektora zachowuje algorytm do
wykorzystania w transkrypcie i harmonogramie kluczy. Wywołujący mogą
zachować lub modyfikować migawkę, podczas gdy transkrypt przyjmuje kolejne
komunikaty. `HelloRetryRequest` ponownie inicjuje transkrypt za pomocą
syntetycznego rekordu `message_hash`.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` zastępuje aktywny obiekt skrótu nowym
i wprowadza 4-bajtowy prefiks + `Hash(CH1)`. Zobacz
[`transcript_surface`](#references).

## MAC komunikatu Finished (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` to sekret ruchu *nadawcy* na bieżącym etapie
(`client_handshake_traffic_secret` dla `Finished` klienta,
`server_handshake_traffic_secret` dla serwera). Ciało komunikatu uzgadniania
`Finished` to dokładnie `verify_data` bez żadnego dodatkowego opakowania poza
standardowym 4-bajtowym nagłówkiem uzgadniania.

Obie maszyny stanów uzgadniania sprawdzają, czy MAC ma długość wynegocjowanego
skrótu i porównują jego bajty w czasie stałym. Po poprawnym komunikacie
`Finished` klienta maszyna stanów serwera i jej wynik zakończenia współdzielą
wynegocjowaną sesję. Wynik zachowuje sekrety ruchu aplikacyjnego klienta
i serwera po zwolnieniu maszyny stanów.

Zobacz [`finished_mac`](#references) oraz [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Po odebraniu komunikatu `Certificate` serwera `WaitCertVerify.received_certificate()`
pożycza sparsowany liść, a `received_chain_der()` pożycza oryginalne wpisy
DER w kolejności sieciowej. Na tym etapie druga strona przedstawiła te bajty.
Uwierzytelnienie partnera nadal wymaga `CertificateVerify`, weryfikacji
łańcucha zaufania i nazwy hosta oraz weryfikacji `Finished`.
`StepOutput.is_connected()` informuje, czy krok przyniósł nawiązane połączenie.

Aby zakodować komunikat `Certificate` serwera, przekaż wpisy DER w docelowej
kolejności do `CertificateMessage.server_chain`. Koder emituje pusty kontekst
żądania oraz puste listy rozszerzeń dla każdego wpisu.

Podpis obliczany jest nad:

```
64 × 0x20 (dopełnienie spacjami)
|| context_string
|| 0x00
|| Transcript-Hash(aż do Certificate włącznie)
```

Ciągi kontekstowe:

- `"TLS 1.3, server CertificateVerify"` (serwer → klient)
- `"TLS 1.3, client CertificateVerify"` (klient → serwer, mTLS)

Komunikat `CertificateVerify` przenosi:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 zakazuje używania SHA-1 oraz PKCS#1 v1.5 w `CertificateVerify`;
dopuszczalne są wyłącznie schematy RSA-PSS, ECDSA-SHA2 oraz Ed25519/Ed448.
`SignatureScheme.is_valid_for_certificate_verify()` egzekwuje tę regułę.

## Pełna runda ClientHello → Finished {#clienthello-finished-round-trip}

Pełna wymiana 1-RTT (bez HRR, bez wznawiania):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [rozszerzenia grease]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [inne]
← Certificate
← CertificateVerify
← Finished

→ [opcjonalny atrapowy ChangeCipherSpec dla middleboksów]
→ Finished
→ (dane aplikacji)

← NewSessionTicket × N   (serwer może wysłać je później)
```

Dodatek A do RFC 8448 utrwala dokładny co do bajtu transkrypt dla tego
przepływu — zobacz [`rfc8448_simple_1rtt`](#references). Dodatek B opisuje
wariant wznowiony / 0-RTT; Dodatek C wariant HRR.

## Komunikaty po uzgodnieniu {#post-handshake}

- **KeyUpdate (§4.6.3):** żądanie rotacji kluczy; druga strona POWINNA
  odpowiedzieć własnym `KeyUpdate`. Obie strony wyliczają sekrety ruchu
  kolejnej generacji poprzez
  `HKDF-Expand-Label(current, "traffic upd", "", len)`. Twierdzenie V2
  rozstrzyga zobowiązanie monotoniczności (zobacz
  [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** serwer wydaje materiał do wznawiania sesji
  powiązany z sekretem głównym; może zawierać rozszerzenie `early_data`
  ogłaszające `max_early_data_size` dla 0-RTT.
- **CertificateRequest (§4.6.2):** wzajemne uwierzytelnianie po uzgodnieniu —
  rozszerzenie `post_handshake_auth` klienta zgłasza gotowość w momencie
  `ClientHello`.

Funkcje z `core.net.tls13.handshake.ticket_issuer` —
`issue_post_handshake_ticket` oraz `issue_post_handshake_tickets` — przyjmują
jako ostatni argument znacznik czasu Unix bez znaku w sekundach. Serwer
zapisuje ten znacznik czasu wewnątrz zaszyfrowanego biletu. Każdy bilet
wykorzystuje świeżą losowość systemu operacyjnego dla maskowania wieku oraz
wartości nonce. W przypadku awarii entropii systemu operacyjnego wydawanie
zostaje przerwane przed zwróceniem biletu. Klient zapisuje lokalny czas
odbioru za pomocą monotonicznego `Instant` podczas tworzenia sesji.

`client_session_from_nst` tworzy sesję klienta z odebranego komunikatu
`NewSessionTicket`. Wywołaj `offer_identity(now)` na tej sesji, aby uzyskać
jej nieprzezroczystą tożsamość i bieżący zamaskowany wiek. Wydawca
uwierzytelnia czas życia, maskę wieku, czas wydania oraz limit wczesnych danych
wewnątrz zaszyfrowanego biletu. Maksymalny czas życia wynosi siedem dni. Zerowy
czas życia wyłącza wznawianie.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` zwraca
`Result<ResumedSession, ResumeVerifyError>`, gdzie `selected_identity()` podaje
indeks wybranej tożsamości liczony od 0, a `early_data_limit()` podaje limit
bajtów wczesnych danych. Różnica wieku przekraczająca dziesięć sekund dopuszcza
wznowienie 1-RTT z zerowym limitem wczesnych danych. Wczesne dane może otrzymać
wyłącznie pierwsza oferowana tożsamość. Serwer nadal potrzebuje własnej
ochrony przed powtórzeniami (anti-replay) przed akceptacją 0-RTT. Niezgodne
wiązanie dla wybranego biletu kończy uzgadnianie błędem
`ResumeVerifyError.BinderMismatch`. Weryfikator pomija wygasłe bilety, czasy
wydania z przyszłości oraz starsze formaty biletów nieposiadające
uwierzytelnionego czasu życia.

## Odnośniki {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
