---
sidebar_position: 4
title: Crittografia QUIC (RFC 9001)
description: Derivazione del segreto iniziale, seal/open AEAD per pacchetto, protezione dell'header, tag di integrità Retry e aggiornamento delle chiavi.
locale: "it"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/it/docs/stdlib/net/quic/crypto"
---

# Crittografia QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

La key schedule di QUIC v1 deriva chiavi distinte per ciascuna direzione
del traffico. Le operazioni sui pacchetti accettano un valore opaco
`QuicSpaceKeys`.

## Derivazione del segreto iniziale (§5.2) {#initial-secret-derivation-5-2}

Il CID di destinazione del client alimenta la key schedule Initial:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Known-answer RFC 9001 §A.1 per il DCID del client `0x8394c8f03e515708`:

| Output | Atteso |
|--------|--------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` accetta l'ID di connessione di destinazione
originale dall'Initial del client. Chiama `client_packet_keys()` sul
risultato per i pacchetti inviati dal client, oppure `server_packet_keys()`
per i pacchetti inviati dal server. Entrambi i metodi restituiscono
`Result<QuicSpaceKeys, QuicKeyError>`.

Vedi [`rfc9001_initial_secret_kat`](#references) e
[`initial_salt_label_kat`](#references).

## AEAD per pacchetto (§5.3) {#per-packet-aead-5-3}

La connessione usa AES-128-GCM per i pacchetti Initial. Per il traffico di
handshake e applicativo, `derive_space_keys(secret, suite)` riceve un
`TrafficSecret` TLS e il relativo `AeadKind` negoziato. Supporta
AES-128-GCM, AES-256-GCM e ChaCha20-Poly1305. Altre suite restituiscono
`QuicKeyError.UnsupportedAlgorithm`.

Dopo ogni pacchetto ricevuto, il pump di connessione installa tutte le
chiavi di Handshake rese disponibili da TLS prima di aprire il pacchetto
successivo nello stesso datagramma. Il client invia con il client handshake
traffic secret e il server invia con il server handshake traffic secret.

```
nonce       = iv XOR pad_left_64(packet_number, 12 byte)
aad         = byte dell'header in chiaro (fino al campo PN incluso)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = ultimi 16 byte del ciphertext
```

Il contatore di sequenza è strettamente monotonicamente crescente — ogni
`seal` / `open` riuscito incrementa esattamente di uno il contatore next-PN
dello spazio (teorema V8, [`v8_aead_seq_theorem`](#references)). Il
superamento dei confini di PN tra spazi PN diversi non li vincola tra loro:
Initial, Handshake e Application sono indipendenti (teorema V4,
[`v4_pn_monotonic_theorem`](#references)).

## Protezione dell'header (§5.4) {#header-protection-5-4}

Dopo aver sigillato il payload, QUIC protegge il primo byte e i byte del
numero di pacchetto con una maschera derivata dal campione di ciphertext:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 byte)
mask   = primi 5 byte di:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — suite AES-128 / AES-256
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — suite ChaCha20
```

Bit applicati:

- **Primo byte:** i 4 bit bassi (long header) o i 5 bit bassi (short
  header) in XOR con `mask[0]`.
- **Byte del numero di pacchetto:** ogni byte nel campo PN esegue lo XOR
  con `mask[1 + i]`.

La variante della chiave HP è codificata come
`HpKey.AesEcb128([Byte;16])`, `HpKey.AesEcb256([Byte;32])` o
`HpKey.ChaCha20Block([Byte;32])` — costruita al momento della derivazione
delle chiavi in base alla famiglia AEAD.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KAT:

- [`hp_mask_aes_roundtrip`](#references) — maschere AES-128 / AES-256
  deterministiche + applicazione inversa rispetto allo XOR + mascheramento
  del primo byte (0x0F long, 0x1F short).
- [`rfc9001_chacha20_hp_kat`](#references) — derivazione HP ChaCha20.

## Tag di integrità Retry (§5.8) {#retry-integrity-tag-5-8}

Il pacchetto Retry non trasporta alcun payload cifrato; i suoi 16 byte
finali autenticano l'intero header Retry più il DCID originale:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Costanti fisse:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Passa l'ID di destinazione originale preceduto dalla lunghezza e i byte del
Retry ricevuti prima del tag come un'unica slice a
`compute_retry_integrity_tag(pseudo)`, che restituisce direttamente il tag
`[Byte; 16]`. `verify_retry_integrity_tag(pseudo, &wire_tag)` restituisce
`Bool` dopo aver verificato il tag a 16 byte.

A livello di connessione (`core.net.quic.connection_sm.retry`), chiama
`accept_retry(wire, original_dcid, client_scid)` con l'intero pacchetto
ricevuto. Restituisce `Result<RetryAcceptOutcome, RetryError>`, verificando
l'ID di destinazione e autenticando i byte originali dell'header, inclusi
i quattro bit bassi del primo byte. In caso di successo, `into_parts()`
restituisce `(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` —
l'ID sorgente del server, il retry token, le chiavi di scrittura del client
e le chiavi di scrittura del server. Usa quell'ID come destinazione per
l'Initial successivo. Gli handle opachi delle chiavi supportano la
protezione dei pacchetti QUIC nelle rispettive direzioni.
[RFC 9001 Appendice A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Aggiornamento delle chiavi (§6) {#key-update-6}

La RFC 9001 §6 ruota le chiavi di traffico 1-RTT tramite la catena di
application-traffic secret di TLS 1.3:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)`
(`core.net.quic.connection_sm.keys`) restituisce
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` contenente il
successivo segreto di traffico direzionale, la chiave di pacchetto e l'IV.
Le chiavi di pacchetto restituite conservano la chiave di protezione
dell'header. Il bit Key Phase di un header corto distingue le generazioni
successive. Il mittente può avviare un ulteriore aggiornamento dopo che un
ACK conferma un pacchetto della generazione corrente.
[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## Riassemblaggio dello stream CRYPTO {#crypto-stream-reassembly}

Ogni livello di cifratura dispone di un `CryptoStream` separato in
`core.net.quic.connection_sm.handshake_driver`. Il suo metodo
`insert(offset, bytes)` restituisce un risultato. Memorizza nel buffer gli
intervalli fuori ordine, unisce gli intervalli adiacenti e accetta le
ritrasmissioni corrispondenti. Sovrapposizioni nel buffer in conflitto e
offset oltre il limite di stream a 62 bit restituiscono
`TlsError.IllegalParameter`. I byte al di sotto del cursore di lettura sono
già stati consegnati. `drain_readable()` restituisce il prefisso contiguo,
mentre `reserve_outbound(n)` riserva un intervallo verificato per i byte in
uscita.

Il driver dell'handshake attende l'header e il corpo completi dell'handshake
TLS prima di far avanzare lo stato TLS. `completion()` prende a prestito il
risultato completato dell'handshake client o server. Il pump deriva le
chiavi applicative di invio e ricezione in base al ruolo dell'endpoint.

## Riferimenti {#references}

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
