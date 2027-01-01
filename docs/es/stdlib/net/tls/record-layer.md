---
sidebar_position: 5
locale: "es"
title: "Capa de registros TLS 1.3 (RFC 8446 §5)"
description: "Entramado de texto plano externo, relleno de texto plano interno, sellado y apertura AEAD, monotonicidad del contador de secuencia y reensamblado de fragmentos de handshake."
status: partial
status_detail: "Todas las suites core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} y la suite paraguas core-tests/net/tls13 pasan bajo el intérprete cubriendo el entramado TlsPlaintext/TLSInnerPlaintext, el sellado/apertura y rechazo de manipulación de AeadState con AES-128-GCM y ChaCha20-Poly1305, seal_all y HandshakeReassembler; la paridad con AOT nativo se sigue por separado."
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/es/docs/stdlib/net/tls/record-layer"
---

# Capa de registros TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementa el entramado de registros situado entre las cargas útiles de handshake y aplicación de TLS 1.3 y el flujo de transporte. Modela dos portadores de la RFC 8446:

- **`TlsPlaintext`** — registros previos al cifrado (vuelos iniciales del handshake y registros heredados `ChangeCipherSpec` de compatibilidad).
- **`TLSCiphertext`** — registros protegidos con AEAD sellados y abiertos por `AeadState` tras instalar las claves de tráfico.

## Inicio rápido {#quick-start}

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

    // Sella con 3 bytes de relleno interno; el tipo de contenido externo es siempre 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Una etiqueta manipulada falla con AeadFailure y no avanza rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Al restaurar la etiqueta se autentica el texto plano interno y avanza rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Registro externo (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 en {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // siempre 0x0303 en el cable
    uint16          length;
    opaque          fragment[length];
}
```

Puntos de código de `ContentType` (`core.net.tls13.record.content_type`):

| Código | Variante | Uso |
| :---: | --- | --- |
| `0` | `Invalid` | Nunca se escribe; se rechaza al recibirlo |
| `20` | `ChangeCipherSpec` | Compatibilidad con middleboxes heredados (§D.4) |
| `21` | `Alert` | Alertas de advertencia y fatales (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` y otros mensajes de handshake |
| `23` | `ApplicationData` | Tipo de registro externo para todos los registros TLS 1.3 cifrados |
| otro | `Unknown(UInt8)` | Punto de código de cable no reconocido |

Límites de longitud en `core.net.tls13.record.plaintext`: `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) y `MAX_CIPHERTEXT_SIZE = 16640` (2¹⁴ + 256). `TlsPlaintext.encode` rechaza fragmentos que superen `MAX_PLAINTEXT_SIZE` con `RecordEncodeError.FragmentTooLarge(Int)`. Los campos de `TlsPlaintext` tienen visibilidad `public(in core.net)`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Un registro `Handshake` vacío se codifica como la cabecera de 5 bytes `[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Texto plano interno (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Los registros cifrados llevan siempre como tipo de contenido externo `ApplicationData` (`23`). Dentro del texto cifrado AEAD, la carga útil interna descifrada tiene la disposición:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // ContentType interno real
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` explora hacia atrás saltando los bytes de relleno nulos finales para localizar el `ContentType` real:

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

Variantes de error en `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — búfer descifrado vacío o todo ceros sin ningún byte de tipo de contenido distinto de cero.
- `RecordDecodeError.InvalidInnerType` — el tipo de contenido interno decodificado es `ContentType.Invalid` (`0`).

## Sellado y apertura AEAD (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Cada sentido de tráfico posee un `AeadState` inicializado mediante `AeadState.new(kind, key, iv)` (inspeccione el contador de secuencia mediante `seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce de 12 bytes por registro (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` se combina con XOR en orden big-endian sobre los últimos 8 bytes de `iv`; los 4 bytes iniciales de `iv` pasan sin cambios.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Devuelve `Tls13RecordError.SequenceOverflow` si `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Construye el texto plano interno (`content || content_type || zeros[padding_len]`). Devuelve `Tls13RecordError.PlaintextTooLarge(inner.len())` si `inner.len() > MAX_PLAINTEXT_SIZE` (un registro sin relleno admite como máximo `MAX_PLAINTEXT_SIZE - 1` bytes de contenido).
3. Forma la cabecera externa de 5 bytes `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) como AAD.
4. Sella `inner` bajo `(key, nonce, aad)`, incrementa `seq += 1` y devuelve `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Rechaza con `SequenceOverflow` en el máximo de `UInt64`, o con `CiphertextTooShort` si `record.len() < 5 + tag_len`.
2. Exige tipo externo `ApplicationData` (si no, `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE` y `record.len() == 5 + ct_len` (si no, `CiphertextTooShort`).
3. Verifica la etiqueta AEAD usando la cabecera externa de 5 bytes como AAD; el fallo de etiqueta devuelve `Tls13RecordError.AeadFailure` sin avanzar `seq`.
4. Avanza `seq += 1` y retira el relleno/tipo interno; un texto plano interno malformado devuelve `Tls13RecordError.InnerPlaintextMalformed`.

## Catálogo de errores (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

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
| `SequenceOverflow` | El contador de secuencia alcanzó `2⁶⁴ − 1`; el llamador debe renovar claves (`KeyUpdate`) o cerrar |
| `AeadFailure` | Falló la verificación de la etiqueta AEAD, la longitud de clave no coincidió con `AeadKind` o la familia de cifrado no está soportada |
| `PlaintextTooLarge(Int)` | El texto plano interno superó `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Registro más corto que `5 + tag_len`, longitud superior a `MAX_CIPHERTEXT_SIZE` o discrepancia de longitud externa |
| `BadContentType` | El tipo de registro externo no era `ApplicationData` (`23`) tras activar el cifrado |
| `InnerPlaintextMalformed` | El texto plano autenticado carecía de un `ContentType` interno válido |

## Familias de cifrado AEAD (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // clave 16, etiqueta 16 — obligatorio §9.1
    | Aes256Gcm                  // clave 32, etiqueta 16 — recomendado §9.1
    | ChaCha20Poly1305           // clave 32, etiqueta 16 — obligatorio §9.1
    | Aes128Ccm                  // clave 16, etiqueta 16 — analizado, no negociado
    | Aes128Ccm8                 // clave 16, etiqueta 8  — analizado, no negociado
    | Unknown;
```

`AeadKind` expone `key_len()`, `iv_len()` (`12`) y `tag_len()` (`8` para `Aes128Ccm8`, `16` en los demás). `AeadState.seal` y `AeadState.open` ejecutan `Aes128Gcm`, `Aes256Gcm` y `ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8` y `Unknown` devuelven `Tls13RecordError.AeadFailure`.

## Fragmentación y reensamblado del handshake (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — divide `data` en fragmentos y sella cada pieza sin relleno (una porción vacía emite cero bytes y deja `seq` sin cambios). Dado que `AeadState.seal` exige `inner.len() <= MAX_PLAINTEXT_SIZE` tras añadir el byte del `ContentType` interno, los fragmentos de `MAX_PLAINTEXT_SIZE` bytes completos provocan `PlaintextTooLarge`.
- `HandshakeReassembler` — almacena en búfer fragmentos de registros `Handshake` descifrados mediante `push(&mut self, bytes: &[Byte])`, informa la longitud en búfer mediante `buffered(&self) -> Int` y extrae mensajes de handshake completos entramados con cabecera de 4 bytes mediante `take_next(&mut self) -> Maybe<List<Byte>>`.

## Véase también {#see-also}

- [Descripción general de `core.net.tls13`](/es/docs/stdlib/net/tls/) — mapa de módulos y estado de conformidad.
- [Plan de claves](/es/docs/stdlib/net/tls/keyschedule) — derivación de claves y IVs para `AeadState`.
- [`core.net.tls`](/es/docs/stdlib/net#tls-transport) — `TlsStream` y descarga kTLS de Linux (`enable_ktls`).
