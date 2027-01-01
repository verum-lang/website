---
sidebar_position: 5
title: Livello record TLS 1.3 (RFC 8446 §5)
description: Framing del testo in chiaro esterno, padding del testo in chiaro interno, seal/open AEAD, monotonicità del contatore di sequenza e riassemblaggio dei frammenti di handshake.
status: partial
status_detail: "Tutte le suite core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} e la suite ombrello core-tests/net/tls13 passano sotto l'interprete coprendo il framing TlsPlaintext/TLSInnerPlaintext, seal/open e il rifiuto delle manomissioni di AeadState per AES-128-GCM e ChaCha20-Poly1305, seal_all e HandshakeReassembler; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/it/docs/stdlib/net/tls/record-layer"
---

# Livello record TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementa l'incapsulamento dei record che si colloca
tra i payload di handshake/applicativi TLS 1.3 e il flusso di trasporto.
Modella due vettori RFC 8446:

- **`TlsPlaintext`** — record precedenti alla cifratura (voli iniziali di
  handshake e record legacy di compatibilità `ChangeCipherSpec`).
- **`TLSCiphertext`** — record protetti con AEAD sigillati e aperti da
  `AeadState` dopo l'installazione delle chiavi di traffico.

## Avvio rapido {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // Sigilla con 3 byte di padding interno; il tipo di contenuto esterno è sempre 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Un tag manomesso fallisce con AeadFailure e non fa avanzare rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Ripristinare il tag autentica il testo in chiaro interno e fa avanzare rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Record esterno (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 in {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // sempre 0x0303 sul wire
    uint16          length;
    opaque          fragment[length];
}
```

Punti di codice `ContentType` (`core.net.tls13.record.content_type`):

| Codice | Variante | Uso |
| :---: | --- | --- |
| `0` | `Invalid` | Mai scritto; rifiutato alla ricezione |
| `20` | `ChangeCipherSpec` | Compatibilità con middlebox legacy (§D.4) |
| `21` | `Alert` | Avvisi warning e fatal (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` e altri messaggi di handshake |
| `23` | `ApplicationData` | Tipo di record esterno per tutti i record TLS 1.3 cifrati |
| altro | `Unknown(UInt8)` | Punto di codice wire non riconosciuto |

Limiti di lunghezza in `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) e `MAX_CIPHERTEXT_SIZE = 16640` (2¹⁴ + 256).
`TlsPlaintext.encode` rifiuta i frammenti che superano `MAX_PLAINTEXT_SIZE` con
`RecordEncodeError.FragmentTooLarge(Int)`. I campi di `TlsPlaintext` hanno
visibilità `public(in core.net)`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Un record `Handshake` vuoto viene codificato come intestazione a 5 byte
`[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Testo in chiaro interno (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

I record cifrati trasportano sempre il tipo di contenuto esterno
`ApplicationData` (`23`). All'interno del testo cifrato AEAD, il payload interno
decifrato ha il layout seguente:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // ContentType interno reale
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` scansiona all'indietro oltre i byte di padding a zero
finali per individuare il `ContentType` reale:

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

Varianti di errore in `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — buffer decifrato vuoto o tutto a zero
  privo di un byte di tipo di contenuto non nullo.
- `RecordDecodeError.InvalidInnerType` — il tipo di contenuto interno
  decodificato è `ContentType.Invalid` (`0`).

## Seal e open AEAD (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Ogni direzione di traffico possiede un `AeadState` inizializzato tramite
`AeadState.new(kind, key, iv)` (ispeziona il contatore di sequenza tramite
`seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce da 12 byte per singolo record (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` viene combinato in XOR in ordine big-endian negli ultimi 8 byte di `iv`; i
primi 4 byte di `iv` passano inalterati.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Restituisce `Tls13RecordError.SequenceOverflow` se `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Costruisce il testo in chiaro interno (`content || content_type || zeros[padding_len]`).
   Restituisce `Tls13RecordError.PlaintextTooLarge(inner.len())` se
   `inner.len() > MAX_PLAINTEXT_SIZE` (un record senza padding contiene al più
   `MAX_PLAINTEXT_SIZE - 1` byte di contenuto).
3. Forma l'intestazione esterna a 5 byte
   `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) come AAD.
4. Sigilla `inner` sotto `(key, nonce, aad)`, incrementa `seq += 1` e restituisce
   `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Rifiuta con `SequenceOverflow` al massimo di `UInt64`, oppure con
   `CiphertextTooShort` se `record.len() < 5 + tag_len`.
2. Richiede tipo esterno `ApplicationData` (altrimenti `BadContentType`),
   `ct_len <= MAX_CIPHERTEXT_SIZE` e `record.len() == 5 + ct_len` (altrimenti
   `CiphertextTooShort`).
3. Verifica il tag AEAD usando l'intestazione esterna a 5 byte come AAD; il
   fallimento del tag restituisce `Tls13RecordError.AeadFailure` senza far
   avanzare `seq`.
4. Avanza `seq += 1` e rimuove padding/tipo interni; un testo in chiaro interno
   malformato restituisce `Tls13RecordError.InnerPlaintextMalformed`.

## Catalogo degli errori (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Variante | Causa |
| --- | --- |
| `SequenceOverflow` | Il contatore di sequenza ha raggiunto `2⁶⁴ − 1`; il chiamante deve eseguire il rekey (`KeyUpdate`) o chiudere |
| `AeadFailure` | Verifica del tag AEAD fallita, lunghezza della chiave incompatibile con `AeadKind` o famiglia di cifrari non supportata |
| `PlaintextTooLarge(Int)` | Il testo in chiaro interno ha superato `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Record più corto di `5 + tag_len`, lunghezza superiore a `MAX_CIPHERTEXT_SIZE` o lunghezza esterna non corrispondente |
| `BadContentType` | Il tipo del record esterno non era `ApplicationData` (`23`) dopo l'abilitazione della cifratura |
| `InnerPlaintextMalformed` | Il testo in chiaro autenticato era privo di un `ContentType` interno valido |

## Famiglie di cifrari AEAD (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // chiave 16, tag 16 — obbligatorio §9.1
    | Aes256Gcm                  // chiave 32, tag 16 — raccomandato §9.1
    | ChaCha20Poly1305           // chiave 32, tag 16 — obbligatorio §9.1
    | Aes128Ccm                  // chiave 16, tag 16 — parsificato, non negoziato
    | Aes128Ccm8                 // chiave 16, tag 8  — parsificato, non negoziato
    | Unknown;
```

`AeadKind` espone `key_len()`, `iv_len()` (`12`) e `tag_len()` (`8` per
`Aes128Ccm8`, `16` altrimenti). `AeadState.seal` e `AeadState.open` eseguono
`Aes128Gcm`, `Aes256Gcm` e `ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8` e
`Unknown` restituiscono `Tls13RecordError.AeadFailure`.

## Frammentazione e riassemblaggio dell'handshake (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — suddivide `data` in chunk e sigilla ciascun frammento senza padding (una slice vuota emette zero byte e lascia `seq` invariato). Poiché `AeadState.seal` impone `inner.len() <= MAX_PLAINTEXT_SIZE` dopo aver aggiunto il `ContentType` interno da 1 byte, chunk di esattamente `MAX_PLAINTEXT_SIZE` byte attivano `PlaintextTooLarge`.
- `HandshakeReassembler` — accumula i frammenti di record `Handshake` decifrati tramite `push(&mut self, bytes: &[Byte])`, segnala la lunghezza in buffer tramite `buffered(&self) -> Int` ed estrae messaggi di handshake completi con intestazione a 4 byte tramite `take_next(&mut self) -> Maybe<List<Byte>>`.

## Vedi anche {#see-also}

- [Panoramica `core.net.tls13`](/it/docs/stdlib/net/tls/) — mappa dei moduli e stato di conformità.
- [Key schedule](/it/docs/stdlib/net/tls/keyschedule) — derivazione delle chiavi e degli IV per `AeadState`.
- [`core.net.tls`](/it/docs/stdlib/net#tls-transport) — `TlsStream` e offload kTLS su Linux (`enable_ktls`).
