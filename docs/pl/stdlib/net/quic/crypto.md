---
sidebar_position: 4
title: Kryptografia QUIC (RFC 9001)
description: "Wyprowadzanie sekretu początkowego, operacje AEAD seal i open na pakiet, ochrona nagłówka, znacznik integralności Retry, aktualizacja kluczy oraz składanie strumienia CRYPTO."
status: partial
status_detail: "Etykiety kryptograficzne QUIC, wyprowadzanie kluczy Initial, ochrona nagłówka, znacznik integralności Retry, aktualizacja kluczy oraz składanie strumienia CRYPTO mają częściowe pokrycie testami zgodności w interpreterze w core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; zestaw core-tests/net/quic/connection_sm/aead pozostaje niezweryfikowany."
locale: "pl"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/pl/docs/stdlib/net/quic/crypto"
---

# Kryptografia QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` oraz `core.net.quic.connection_sm.keys` wyprowadzają
odrębne klucze ochrony pakietów i ochrony nagłówków dla każdego poziomu
szyfrowania oraz kierunku ruchu, udostępniane poprzez nieprzezroczysty uchwyt
`QuicSpaceKeys`.

## Szybki start {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Wyprowadź klucze Initial klienta i serwera QUIC v1 z DCID z RFC 9001 §A.1.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Oblicz i zweryfikuj znacznik integralności Retry, a następnie odrzuć 1-bitową manipulację.
    let pseudo: [Byte; 16] = [
        0x08_u8, 0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8, 0x3e_u8, 0x51_u8, 0x57_u8,
        0x08_u8, 0xf0_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8,
    ];
    let tag = compute_retry_integrity_tag(&pseudo[..]);
    assert(verify_retry_integrity_tag(&pseudo[..], &tag));

    let mut bad = tag;
    bad[0] = bad[0] ^ 0x01_u8;
    assert(!verify_retry_integrity_tag(&pseudo[..], &bad));
    print("quic initial keys + retry tag ok\n");
}
```

## Wyprowadzanie sekretu początkowego (§5.2) {#initial-secret-derivation-5-2}

Pierwotny docelowy identyfikator połączenia klienta (DCID) inicjuje harmonogram
kluczy Initial w QUIC v1:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Wektor testowy RFC 9001 §A.1 dla klienckiego DCID `0x8394c8f03e515708`:

| Wyjście | Oczekiwany zapis hex |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` przyjmuje pierwotny DCID i zwraca
`Result<InitialSecrets, HkdfError>`; wywołaj `client_packet_keys()` lub
`server_packet_keys()` na rozpakowanym `InitialSecrets`, aby uzyskać
kierunkowe `Result<QuicSpaceKeys, QuicKeyError>`.

## AEAD dla każdego pakietu (§5.3) {#per-packet-aead-5-3}

Pakiety Initial zawsze używają `AES-128-GCM`. Dla ruchu Handshake i 1-RTT
funkcja `derive_space_keys(&secret, &suite)` pożycza `&TrafficSecret` z TLS 1.3
oraz wynegocjowany `&AeadKind`, obsługując `Aes128Gcm`, `Aes256Gcm` i
`ChaCha20Poly1305` (inne algorytmy zwracają `QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = jawne bajty nagłówka (do pola numeru pakietu włącznie)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = końcowe 16 bajtów szyfrogramu
```

Po każdym pakiecie przychodzącym pompa połączenia instaluje nowo dostępne
klucze Handshake przed przetworzeniem kolejnych połączonych pakietów w tym
samym datagramie. Przestrzenie numerów pakietów (`Initial`, `Handshake`,
`Application`) utrzymują ściśle niezależne, monotonicznie rosnące numery sekwencyjne.

## Ochrona nagłówka (§5.4) {#header-protection-5-4}

Po zapieczętowaniu AEAD QUIC maskuje pierwszy bajt nagłówka oraz bajty numeru
pakietu za pomocą 5-bajtowej maski wyprowadzonej z 16-bajtowej próbki szyfrogramu:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 bajtów
mask   = pierwsze 5 bajtów z:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // zestawy AES
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // zestaw ChaCha20
```

- **Pierwszy bajt**: młodsze 4 bity (`0x0F`, długi nagłówek) lub młodsze 5 bitów
  (`0x1F`, krótki nagłówek) XOR `mask[0]`.
- **Bajty numeru pakietu**: każdy bajt na pozycji `pn_offset + i` XOR `mask[1 + i]`.

`HpKey` przenosi `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])` lub
`ChaCha20Block([Byte; 32])`:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

fn protect_header(
    hp_key: &HpKey,
    sample: &[Byte; 16],
    wire: &mut List<Byte>,
    pn_offset: Int,
    pn_len: Int,
) {
    let mask: HpMask = compute_hp_mask(hp_key, sample);
    apply_hp_mask(wire.as_mut_slice(), true, pn_offset, pn_len, &mask);
}

fn main() {
    let key = HpKey.AesEcb128([0x1f as Byte; 16]);
    let sample: [Byte; 16] = [0xaa as Byte; 16];
    let mut wire: List<Byte> = [0xc3_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8, 0x02_u8];
    let orig_first = wire[0];
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert(wire[0] != orig_first || wire[4] != 0x01_u8);
    // Ponowne nałożenie maski XOR przywraca nagłówek
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Znacznik integralności Retry (§5.8) {#retry-integrity-tag-5-8}

Końcowe 16 bajtów pakietu Retry uwierzytelniają pierwotny DCID i nagłówek Retry
przy użyciu stałych AES-128-GCM z RFC 9001 §5.8:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` zwraca `[Byte; 16]`, a
`verify_retry_integrity_tag(pseudo, &wire_tag)` zwraca `Bool`. W warstwie
połączenia `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)`
waliduje docelowy CID i znacznik oraz zwraca `Result<RetryAcceptOutcome, RetryError>`,
którego `into_parts()` daje `(server_scid, retry_token, client_keys, server_keys)`.

## Aktualizacja kluczy (§6) {#key-update-6}

Klucze ruchu 1-RTT rotują poprzez łańcuch sekretów aplikacji TLS 1.3:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)`
pożycza `&TrafficSecret` oraz `&QuicSpaceKeys` i zwraca
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>`, zachowując
klucz ochrony nagłówka. `core.net.quic.key_update.KeyUpdateSm` śledzi
`KeyPhaseUsage`, limity poufności oraz limity integralności zgodnie z RFC 9001 §6.6.

## Składanie strumienia `CRYPTO` {#crypto-stream-reassembly}

Każdy poziom szyfrowania utrzymuje niezależny `CryptoStream` w
`core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)` buforuje
zakresy poza kolejnością, scala przyległe segmenty, toleruje identyczne
retransmisje i odrzuca sprzeczne zbuforowane bajty lub przesunięcia powyżej
62-bitowego limitu błędem `TlsError.IllegalParameter`. `drain_readable()` zwraca
ciągłe bajty do parsowania uzgadniania TLS, a `reserve_outbound(n)` alokuje
sprawdzone przesunięcia wychodzące.

## Zobacz także {#see-also}

- [Przegląd `core.net.quic`](/pl/docs/stdlib/net/quic/) — mapa modułu i status.
- [Harmonogram kluczy TLS 1.3](/pl/docs/stdlib/net/tls/keyschedule) — wejścia `TrafficSecret` dla wyprowadzania kluczy QUIC.
- [Pakiety QUIC](/pl/docs/stdlib/net/quic/packets) — w jaki sposób AEAD i ochrona nagłówka opakowują długie i krótkie nagłówki.
