---
sidebar_position: 4
title: "Crittografia QUIC (RFC 9001)"
description: "Derivazione del segreto iniziale, seal e open AEAD per pacchetto, protezione dell'header, tag di integrità Retry, aggiornamento delle chiavi e riassemblaggio CRYPTO."
status: partial
status_detail: "Le etichette crittografiche QUIC, la derivazione delle chiavi Initial, la protezione dell'header, il tag di integrità Retry, l'aggiornamento delle chiavi e il riassemblaggio dello stream CRYPTO dispongono di copertura parziale di conformità nell'interprete in core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; core-tests/net/quic/connection_sm/aead resta non verificato."
locale: "it"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/it/docs/stdlib/net/quic/crypto"
---

# Crittografia QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` e `core.net.quic.connection_sm.keys` derivano chiavi distinte di protezione dei pacchetti e protezione dell'header per ciascun livello di cifratura e direzione del traffico, esposte tramite l'handle opaco `QuicSpaceKeys`.

## Avvio rapido {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Deriva le chiavi Initial client e server di QUIC v1 dal DCID RFC 9001 §A.1.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Calcola e verifica un tag di integrità Retry, poi rifiuta una manomissione di 1 bit.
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

## Derivazione del segreto iniziale (§5.2) {#initial-secret-derivation-5-2}

L'ID di connessione di destinazione originale del client inizializza la key schedule Initial di QUIC v1:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Vettore di test RFC 9001 §A.1 per DCID client `0x8394c8f03e515708`:

| Output | Esadecimale atteso |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` accetta il DCID originale e restituisce `Result<InitialSecrets, HkdfError>`; chiama `client_packet_keys()` o `server_packet_keys()` sull'`InitialSecrets` estratto per ottenere `Result<QuicSpaceKeys, QuicKeyError>` direzionali.

## AEAD per pacchetto (§5.3) {#per-packet-aead-5-3}

I pacchetti Initial usano sempre `AES-128-GCM`. Per il traffico Handshake e 1-RTT, `derive_space_keys(&secret, &suite)` prende in prestito un `&TrafficSecret` TLS 1.3 e l'`&AeadKind` negoziato, supportando `Aes128Gcm`, `Aes256Gcm` e `ChaCha20Poly1305` (altri algoritmi restituiscono `QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 byte)
aad        = byte dell'header in chiaro (fino al campo del numero di pacchetto incluso)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = ultimi 16 byte del ciphertext
```

Dopo ciascun pacchetto in ingresso, la pompa della connessione installa le nuove chiavi Handshake disponibili prima di elaborare i successivi pacchetti coalescenti nello stesso datagramma. Gli spazi dei numeri di pacchetto (`Initial`, `Handshake`, `Application`) mantengono numeri di sequenza strettamente indipendenti e monotonicamente crescenti.

## Protezione dell'header (§5.4) {#header-protection-5-4}

Dopo la sigillatura AEAD, QUIC maschera il primo byte dell'header e i byte del numero di pacchetto usando una maschera a 5 byte derivata da un campione di 16 byte di testo cifrato:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 byte
mask   = primi 5 byte di:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // suite AES
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // suite ChaCha20
```

- **Primo byte**: i 4 bit bassi (`0x0F`, header lungo) o i 5 bit bassi (`0x1F`, header corto) in XOR con `mask[0]`.
- **Byte del numero di pacchetto**: ogni byte a `pn_offset + i` in XOR con `mask[1 + i]`.

`HpKey` trasporta `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])` o `ChaCha20Block([Byte; 32])`:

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
    // Applying the XOR mask a second time restores the header
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Tag di integrità Retry (§5.8) {#retry-integrity-tag-5-8}

Gli ultimi 16 byte di un pacchetto Retry autenticano il DCID originale e l'header Retry usando costanti fisse AES-128-GCM della RFC 9001 §5.8:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` restituisce `[Byte; 16]`, e `verify_retry_integrity_tag(pseudo, &wire_tag)` restituisce `Bool`. Al livello di connessione, `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)` convalida il CID di destinazione e il tag e restituisce `Result<RetryAcceptOutcome, RetryError>`, il cui `into_parts()` produce `(server_scid, retry_token, client_keys, server_keys)`.

## Aggiornamento delle chiavi (§6) {#key-update-6}

Le chiavi di traffico 1-RTT ruotano tramite la catena dei segreti applicativi TLS 1.3:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)` prende in prestito `&TrafficSecret` e `&QuicSpaceKeys`, restituendo `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` preservando al contempo la chiave di protezione dell'header. `core.net.quic.key_update.KeyUpdateSm` traccia `KeyPhaseUsage`, i limiti di riservatezza e i limiti di integrità secondo RFC 9001 §6.6.

## Riassemblaggio dello stream `CRYPTO` {#crypto-stream-reassembly}

Ciascun livello di cifratura mantiene un `CryptoStream` indipendente in `core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)` bufferizza gli intervalli fuori ordine, fonde i segmenti contigui, tollera ritrasmissioni identiche e rifiuta byte bufferizzati in conflitto o offset oltre il limite a 62 bit con `TlsError.IllegalParameter`. `drain_readable()` restituisce byte contigui per il parsing dell'handshake TLS, e `reserve_outbound(n)` alloca offset in uscita verificati.

## Vedi anche {#see-also}

- [`core.net.quic` panoramica](/it/docs/stdlib/net/quic/) — mappa dei moduli e stato.
- [Key schedule TLS 1.3](/it/docs/stdlib/net/tls/keyschedule) — ingressi `TrafficSecret` per la derivazione delle chiavi QUIC.
- [Pacchetti QUIC](/it/docs/stdlib/net/quic/packets) — come AEAD e protezione dell'header avvolgono gli header lunghi e corti.
