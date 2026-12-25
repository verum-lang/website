---
sidebar_position: 5
title: Livello record TLS 1.3 (RFC 8446 §5)
description: Framing del testo in chiaro esterno, padding del testo in chiaro interno, seal/open AEAD e monotonicità del contatore di sequenza.
locale: "it"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/it/docs/stdlib/net/tls/record-layer"
---

# Livello record TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementa l'incapsulamento dei record che si colloca
tra l'emissione dei messaggi di handshake e la rete. Dispone di due
vettori:

- **TLSPlaintext** — record precedenti alla cifratura (handshake iniziale,
  `ChangeCipherSpec` fittizio per la compatibilità con i middlebox).
- **TLSCiphertext** — record sigillati con AEAD dopo l'installazione delle chiavi.

## Record esterno (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, uno tra {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Codepoint di `ContentType` (`core.net.tls13.record.content_type`):

| Codice | Nome | Uso |
|:---:|------|-----|
| 0 | `Invalid` | Mai scritto; rifiutato alla ricezione |
| 20 | `ChangeCipherSpec` | Fittizio legacy, compatibilità middlebox §D.4 |
| 21 | `Alert` | Avvisi warning/fatali (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Tipo esterno di tutti i record cifrati |
| altro | `Unknown(UInt8)` | Codepoint wire non riconosciuto |

Costanti: `legacy_record_version` è sempre `0x0303` sul wire
(la sentinella TLS 1.2 — la versione reale viene negoziata tramite
`supported_versions`).

Limiti di lunghezza dei frammenti in `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) e `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` rifiuta i frammenti più grandi di
`MAX_PLAINTEXT_SIZE` con `RecordEncodeError.FragmentTooLarge(Int)`.
I campi di `TlsPlaintext` sono `public(in core.net)`, quindi i record in chiaro
sono costruiti dai livelli handshake e di sessione all'interno di `core.net`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Layout esatto al byte per un record Handshake vuoto:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
 tipo  ver. legacy  lungh. = 0
```

Si veda [`tls_plaintext_encode_kat`](#references).

## Testo in chiaro interno (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Dopo l'installazione delle chiavi, il wire trasporta testo cifrato; il blob
interno decifrato ha questa struttura:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← tipo reale
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

Il ContentType *esterno* è sempre `ApplicationData` (23) indipendentemente
dal tipo interno. Dopo la decifratura, `parse_inner_plaintext` scorre all'indietro
i byte zero finali per trovare il byte `ContentType` reale:

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

Condizioni di rifiuto (`RecordDecodeError` in `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — blob vuoto o composto solo da zeri (nient'altro
  che padding; non esiste alcun byte content-type diverso da zero).
- **`RecordDecodeError.InvalidInnerType`** — variante di errore riservata quando il
  content type interno decodificato è `ContentType.Invalid` (`0`).

Si veda [`inner_plaintext_roundtrip`](#references).

## Sigillatura e apertura AEAD (§5.2) {#aead-seal-open-5-2}

`AeadState` per singola direzione mantiene la chiave di traffico, l'IV statico e il
contatore di sequenza monotonicamente crescente (i campi sono privati; si costruisce con
`AeadState.new(kind, key, iv)` e si ispeziona il contatore con `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce per record (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` viene combinato in XOR in ordine big-endian negli *ultimi 8 byte* di `iv`; i
primi 4 byte di `iv` passano inalterati.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Restituisce `Tls13RecordError.SequenceOverflow` se `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Costruisce il testo in chiaro interno (`content || content_type || zeros[padding_len]`).
   Rifiuta con `Tls13RecordError.PlaintextTooLarge(inner.len())` se
   `inner.len() > MAX_PLAINTEXT_SIZE` (un record senza padding trasporta quindi al
   massimo `MAX_PLAINTEXT_SIZE - 1` byte di contenuto).
3. Calcola AAD = intestazione esterna di 5 byte `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`
   dove `ct_len = inner.len() + tag_len`.
4. Calcola il nonce come indicato sopra e sigilla `inner` con `(key, nonce, aad)`.
5. Incrementa `seq += 1` ed emette intestazione esterna + testo cifrato.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Rifiuta con `SequenceOverflow` se `seq >= 0xFFFFFFFFFFFFFFFF_u64`, e con
   `CiphertextTooShort` se `record.len() < 5 + tag_len`.
2. Richiede il tipo esterno `ApplicationData` (altrimenti `BadContentType`). Verifica che
   la lunghezza a 16 bit dell'intestazione `ct_len <= MAX_CIPHERTEXT_SIZE` e che
   `record.len() == 5 + ct_len` (altrimenti `CiphertextTooShort`).
3. Deriva il nonce dall'IV statico e dal numero di sequenza corrente e
   autentica il testo cifrato usando l'intestazione esterna di 5 byte come AAD. Un tag
   non valido o una chiave errata restituisce `Tls13RecordError.AeadFailure` e lascia `seq`
   inalterato.
4. Dopo il successo dell'autenticazione, incrementa `seq += 1` e analizza il
   content type interno e il payload. Un testo in chiaro interno malformato restituisce
   `Tls13RecordError.InnerPlaintextMalformed` dopo l'incremento.

Il contratto di monotonicità del contatore di sequenza è verificato in
[`v8_aead_seq_theorem`](#references).

## Catalogo degli errori {#error-catalogue}

Importa `Tls13RecordError` da `core.net.tls13` (o `core.net.tls13.record`) per
gestire i guasti del livello record:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — il contatore di sequenza ha raggiunto il massimo di `UInt64` (`2⁶⁴ − 1`);
  il chiamante deve rigenerare le chiavi (rekey) o chiudere la connessione.
- `AeadFailure` — la verifica del tag è fallita, la lunghezza della chiave non corrispondeva ad `AeadKind`,
  oppure la famiglia di cifrari non è supportata per seal/open. Sia i casi di manomissione sia
  quelli di chiave errata sono coperti in [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — la lunghezza del testo in chiaro interno ha superato
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — record più corto di `5 + tag_len`, campo lunghezza superiore a
  `MAX_CIPHERTEXT_SIZE`, oppure discrepanza tra la lunghezza esterna e la lunghezza del buffer.
- `BadContentType` — tipo del record esterno ricevuto ≠ `ApplicationData`
  dopo l'installazione delle chiavi.
- `InnerPlaintextMalformed` — il payload autenticato non conteneva alcun
  `ContentType` interno valido.

## Famiglie di cifrari AEAD {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // chiave 16, tag 16 — obbligatorio §9.1
    | Aes256Gcm                  // chiave 32, tag 16 — raccomandato §9.1
    | ChaCha20Poly1305           // chiave 32, tag 16 — obbligatorio §9.1
    | Aes128Ccm                  // chiave 16, tag 16 — analizzato, non negoziato
    | Aes128Ccm8                 // chiave 16, tag 8  — analizzato, non negoziato
    | Unknown;
```

`AeadKind` espone `key_len()`, `iv_len()` (sempre `12`) e `tag_len()`
(`8` per `Aes128Ccm8`, `16` altrimenti); si veda [`aead_kind_sizes`](#references).
`AeadState.seal` e `AeadState.open` implementano `Aes128Gcm`, `Aes256Gcm` e
`ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8` e `Unknown` vengono analizzati per
la diagnostica delle suite di cifratura e restituiscono `Tls13RecordError.AeadFailure` se passati a
`seal` o `open`.

## Frammentazione (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` fornisce due helper:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  suddivide `data` in blocchi fino a `MAX_PLAINTEXT_SIZE` byte e sigilla ciascuno
  con padding zero (una slice vuota emette zero byte e non avanza
  `seq`). Si noti che `AeadState.seal` verifica `inner.len() <= MAX_PLAINTEXT_SIZE`
  dopo aver aggiunto il `ContentType` interno da 1 byte, quindi un singolo record senza padding
  ospita fino a `MAX_PLAINTEXT_SIZE - 1` byte di contenuto; blocchi interi da
  `MAX_PLAINTEXT_SIZE` byte attivano `PlaintextTooLarge`.
- `HandshakeReassembler` — accumula in un buffer i payload dei record `Handshake` aperti tramite
  `push(&mut self, bytes: &[Byte])`, segnala la lunghezza bufferizzata con
  `buffered(&self) -> Int` ed estrae messaggi handshake completi con framing a 4 byte
  (tipo da 1 byte + lunghezza big-endian a 24 bit + corpo) tramite
  `take_next(&mut self) -> Maybe<List<Byte>>`.

Si vedano [`fragment_reassembler`](#references) e
[`seal_all_fragmenting`](#references).

## Riferimenti {#references}

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`
