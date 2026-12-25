---
sidebar_position: 4
title: Kryptografia QUIC (RFC 9001)
description: Wyprowadzanie sekretu początkowego, operacje AEAD seal/open na pakiet, ochrona nagłówka, znacznik integralności Retry i aktualizacja kluczy.
locale: "pl"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/pl/docs/stdlib/net/quic/crypto"
---

# Kryptografia QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

Harmonogram wyprowadzania kluczy QUIC v1 wyprowadza odrębne klucze dla
każdego kierunku ruchu. Operacje na pakietach przyjmują nieprzezroczystą
wartość `QuicSpaceKeys`.

## Wyprowadzanie sekretu początkowego (§5.2) {#initial-secret-derivation-5-2}

Docelowy CID klienta inicjuje harmonogram kluczy Initial:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Test ze znaną odpowiedzią RFC 9001 §A.1 dla DCID klienta `0x8394c8f03e515708`:

| Wyjście | Wartość oczekiwana |
|--------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` przyjmuje oryginalny docelowy identyfikator
połączenia z pakietu Initial klienta. Wywołaj `client_packet_keys()` na jego
wyniku dla pakietów wysyłanych przez klienta albo `server_packet_keys()` dla
pakietów wysyłanych przez serwer. Obie metody zwracają
`Result<QuicSpaceKeys, QuicKeyError>`.

Zobacz [`rfc9001_initial_secret_kat`](#references) oraz
[`initial_salt_label_kat`](#references).

## AEAD dla pojedynczego pakietu (§5.3) {#per-packet-aead-5-3}

Dla pakietów Initial połączenie używa algorytmu AES-128-GCM. Dla ruchu
uzgadniania (handshake) oraz ruchu aplikacji funkcja
`derive_space_keys(secret, suite)` przyjmuje obiekt TLS `TrafficSecret`
oraz wynegocjowany `AeadKind`. Obsługuje AES-128-GCM, AES-256-GCM oraz
ChaCha20-Poly1305. Pozostałe zestawy szyfrów zwracają
`QuicKeyError.UnsupportedAlgorithm`.

Po każdym odebranym pakiecie pompa połączenia instaluje wszystkie klucze
Handshake udostępnione przez TLS przed otwarciem kolejnego pakietu w tym
samym datagramie. Klient wysyła z użyciem sekretu ruchu uzgadniania klienta,
a serwer wysyła z użyciem sekretu ruchu uzgadniania serwera.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = bajty nagłówka w postaci jawnej (aż do pola PN włącznie)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = ostatnie 16 bajtów szyfrogramu
```

Licznik sekwencji rośnie ściśle monotonicznie — każde pomyślne `seal` / `open`
zwiększa licznik kolejnego numeru PN w danej przestrzeni dokładnie o jeden
(twierdzenie V8, [`v8_aead_seq_theorem`](#references)). Przekraczanie granic
PN między przestrzeniami numerów pakietów nie wiąże ich ze sobą: Initial,
Handshake i Application są niezależne (twierdzenie V4,
[`v4_pn_monotonic_theorem`](#references)).

## Ochrona nagłówka (§5.4) {#header-protection-5-4}

Po zapieczętowaniu ładunku QUIC chroni pierwszy bajt oraz bajty numeru pakietu
za pomocą maski wyprowadzonej z próbki szyfrogramu:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 bajtów)
mask   = pierwsze 5 bajtów z:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — zestaw AES-128 / AES-256
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — zestaw ChaCha20
```

Bity objęte operacją:

- **Pierwszy bajt:** młodsze 4 bity (długi nagłówek) lub młodsze 5 bitów
  (krótki nagłówek) XOR `mask[0]`.
- **Bajty numeru pakietu:** każdy bajt w polu PN podlega operacji XOR
  z `mask[1 + i]`.

Wariant klucza HP jest zakodowany jako `HpKey.AesEcb128([Byte;16])`,
`HpKey.AesEcb256([Byte;32])` lub `HpKey.ChaCha20Block([Byte;32])`
— konstruowany podczas wyprowadzania kluczy na podstawie rodziny AEAD.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

Testy KAT:

- [`hp_mask_aes_roundtrip`](#references) — deterministyczność masek AES-128 /
  AES-256 + `apply` jako odwrotność XOR + maskowanie pierwszego bajtu (0x0F
  długi, 0x1F krótki).
- [`rfc9001_chacha20_hp_kat`](#references) — wyprowadzanie HP dla ChaCha20.

## Znacznik integralności Retry (§5.8) {#retry-integrity-tag-5-8}

Pakiet Retry nie przenosi zaszyfrowanego ładunku; jego końcowe 16 bajtów
uwierzytelnia cały nagłówek Retry wraz z oryginalnym DCID:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Stałe o ustalonej wartości:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Przekaż oryginalny docelowy identyfikator poprzedzony długością oraz
odebrane bajty pakietu Retry poprzedzające znacznik jako jeden wycinek do
`compute_retry_integrity_tag(pseudo)`, która zwraca bezpośrednio znacznik
`[Byte; 16]`. `verify_retry_integrity_tag(pseudo, &wire_tag)` zwraca `Bool`
po sprawdzeniu 16-bajtowego znacznika.

W warstwie połączenia (`core.net.quic.connection_sm.retry`) wywołaj
`accept_retry(wire, original_dcid, client_scid)` z całym odebranym pakietem.
Zwraca ona `Result<RetryAcceptOutcome, RetryError>`, sprawdzając docelowy
identyfikator i uwierzytelniając oryginalne bajty nagłówka, w tym młodsze
cztery bity pierwszego bajtu. Po powodzeniu `into_parts()` zwraca
`(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — identyfikator
źródłowy serwera, token retry, klucze zapisu klienta oraz klucze zapisu
serwera. Użyj tego identyfikatora jako docelowego dla kolejnego pakietu
Initial. Nieprzezroczyste uchwyty kluczy obsługują ochronę pakietów QUIC w
odpowiednich kierunkach. [RFC 9001 załącznik A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Aktualizacja kluczy (§6) {#key-update-6}

RFC 9001 §6 rotuje klucze ruchu 1-RTT poprzez łańcuch sekretów ruchu
aplikacyjnego TLS 1.3:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`)
zwraca `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` zawierający
kolejny kierunkowy sekret ruchu, klucz pakietu i wektor IV. Zwrócone klucze
pakietu zachowują klucz ochrony nagłówka. Bit Key Phase krótkiego nagłówka
rozróżnia kolejne generacje. Nadawca może zainicjować kolejną aktualizację po
tym, jak ramka ACK potwierdzi pakiet z bieżącej generacji.
[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## Ponowne składanie strumienia CRYPTO {#crypto-stream-reassembly}

Każdy poziom szyfrowania ma osobny `CryptoStream` w
`core.net.quic.connection_sm.handshake_driver`. Jego metoda
`insert(offset, bytes)` zwraca wynik. Buforuje zakresy przychodzące poza
kolejnością, łączy zakresy przyległe i akceptuje zgodne retransmisje.
Sprzeczne nakładanie się zbuforowanych danych oraz przesunięcia wykraczające
poza 62-bitowy limit strumienia zwracają `TlsError.IllegalParameter`. Bajty
poniżej kursora odczytu zostały już dostarczone. `drain_readable()` zwraca
ciągły prefiks, a `reserve_outbound(n)` rezerwuje sprawdzony zakres dla
bajtów wychodzących.

Sterownik uzgadniania czeka na kompletny nagłówek i ciało uzgadniania TLS
przed przejściem do kolejnego stanu TLS. `completion()` pożycza ukończony
wynik uzgadniania klienta lub serwera. Pompa wyprowadza klucze wysyłania i
odbierania dla aplikacji zgodnie z rolą punktu końcowego.

## Odnośniki {#references}

- `vcs/specs/L2-standard/net/kat/rfc9001_client_initial.vr`
- `vcs/specs/L2-standard/net/kat/rfc9001_server_initial.vr`
- `vcs/specs/L2-standard/net/quic/initial_salt_label_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_initial_secret_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_chacha20_hp_kat.vr`
- `vcs/specs/L2-standard/net/quic/hp_mask_aes_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/retry_constants_surface.vr`
- `vcs/specs/L2-standard/net/quic/key_update_actions.vr`
- `vcs/specs/L2-standard/net/quic/key_update_limits.vr`
- `vcs/specs/L2-standard/net/quic/key_update_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
