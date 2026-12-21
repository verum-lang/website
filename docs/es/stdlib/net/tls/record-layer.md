---
sidebar_position: 5
locale: "es"
title: "Capa de registros TLS 1.3 (RFC 8446 §5)"
description: "Entramado de texto plano externo, relleno de texto plano interno, sellado/apertura AEAD y monotonicidad del contador de secuencia."
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/es/docs/stdlib/net/tls/record-layer"
---

# Capa de registros TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementa el encapsulado de registros situado entre la
emisión de mensajes de handshake y la red. Dispone de dos portadores:

- **TLSPlaintext** — registros previos al cifrado (handshake inicial,
  ChangeCipherSpec ficticio para compatibilidad con middleboxes).
- **TLSCiphertext** — registros sellados con AEAD tras la instalación de claves.

## Registro externo (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, uno de {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Puntos de código de `ContentType` (`core.net.tls13.record.content_type`):

| Código | Nombre | Uso |
|:---:|------|-----|
| 0 | `Invalid` | Nunca se escribe; se rechaza al recibirse |
| 20 | `ChangeCipherSpec` | Registro ficticio heredado, compatibilidad con middleboxes §D.4 |
| 21 | `Alert` | Alertas de advertencia/fatales (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Tipo externo de todos los registros cifrados |
| otro | `Unknown(UInt8)` | Punto de código no reconocido en el cable |

Constantes: `legacy_record_version` es siempre `0x0303` en el cable (el
centinela de TLS 1.2 — la versión real se negocia mediante
`supported_versions`).

Límites de longitud de fragmento en `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) y `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` rechaza fragmentos mayores que
`MAX_PLAINTEXT_SIZE` con `RecordEncodeError.FragmentTooLarge(Int)`.
Los campos de `TlsPlaintext` son `public(in core.net)`, de modo que los
registros de texto plano los construyen las capas de handshake y sesión dentro
de `core.net`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Disposición exacta a nivel de bytes para un registro Handshake vacío:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  tipo ver. legado longitud = 0
```

Consulta [`tls_plaintext_encode_kat`](#references).

## Texto plano interno (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Tras la instalación de claves, el cable transporta texto cifrado; el bloque
interno descifrado tiene esta forma:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← tipo real
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

El `ContentType` *externo* es siempre `ApplicationData` (23) con independencia
del tipo interno. Después del descifrado, `parse_inner_plaintext` recorre hacia
atrás los bytes cero finales para encontrar el byte `ContentType` real:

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

Condiciones de rechazo (`RecordDecodeError` en `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — bloque vacío o compuesto solo por
  ceros (únicamente relleno; no existe ningún byte de tipo de contenido distinto
  de cero).
- **`RecordDecodeError.InvalidInnerType`** — variante de error reservada cuando
  el tipo de contenido interno decodificado es `ContentType.Invalid` (`0`).

Consulta [`inner_plaintext_roundtrip`](#references).

## Sellado y apertura AEAD (§5.2) {#aead-seal-open-5-2}

`AeadState`, por sentido de transmisión, mantiene la clave de tráfico, el IV
estático y el contador de secuencia estrictamente creciente (sus campos son
privados; constrúyelo con `AeadState.new(kind, key, iv)` e inspecciona el
contador con `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce por registro (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

Se aplica XOR a `seq` en orden de bytes big-endian sobre los *últimos 8 bytes*
de `iv`; los primeros 4 bytes de `iv` pasan sin cambios.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Devuelve `Tls13RecordError.SequenceOverflow` si `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Construye el texto plano interno (`content || content_type || zeros[padding_len]`).
   Rechaza con `Tls13RecordError.PlaintextTooLarge(inner.len())` si
   `inner.len() > MAX_PLAINTEXT_SIZE` (por tanto, un registro sin relleno
   transporta como máximo `MAX_PLAINTEXT_SIZE - 1` bytes de contenido).
3. Calcula AAD = cabecera externa de 5 bytes `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`
   donde `ct_len = inner.len() + tag_len`.
4. Calcula el nonce según lo anterior y sella `inner` con `(key, nonce, aad)`.
5. Incrementa `seq += 1` y emite la cabecera externa seguida del texto cifrado.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Rechaza con `SequenceOverflow` si `seq >= 0xFFFFFFFFFFFFFFFF_u64`, y con
   `CiphertextTooShort` si `record.len() < 5 + tag_len`.
2. Exige el tipo externo `ApplicationData` (en caso contrario devuelve
   `BadContentType`). Comprueba que la longitud de 16 bits de la cabecera cumpla
   `ct_len <= MAX_CIPHERTEXT_SIZE` y `record.len() == 5 + ct_len` (en caso
   contrario devuelve `CiphertextTooShort`).
3. Deriva el nonce a partir del IV estático y el número de secuencia actual, y
   autentica el texto cifrado usando la cabecera externa de 5 bytes como AAD.
   Una etiqueta inválida o una clave errónea devuelve
   `Tls13RecordError.AeadFailure` y deja `seq` intacto.
4. Una vez superada la autenticación, incrementa `seq += 1` y analiza el tipo de
   contenido interno y la carga útil. Un texto plano interno mal formado devuelve
   `Tls13RecordError.InnerPlaintextMalformed` después del incremento.

El contrato de monotonicidad del contador de secuencia se comprueba en
[`v8_aead_seq_theorem`](#references).

## Catálogo de errores {#error-catalogue}

Importa `Tls13RecordError` desde `core.net.tls13` (o `core.net.tls13.record`)
para discriminar fallos de la capa de registros:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — el contador de secuencia alcanzó el máximo de `UInt64`
  (`2⁶⁴ − 1`); el invocador debe renovar claves o cerrar la conexión.
- `AeadFailure` — falló la verificación de la etiqueta, la longitud de la clave
  no coincidió con `AeadKind` o la familia de cifrado no admite sellado ni
  apertura. Tanto la alteración de bytes como el uso de clave incorrecta están
  cubiertos en [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — la longitud del texto plano interno superó
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — registro más corto que `5 + tag_len`, campo de longitud
  por encima de `MAX_CIPHERTEXT_SIZE` o discrepancia entre la longitud externa y
  el tamaño del búfer.
- `BadContentType` — el tipo externo del registro recibido ≠ `ApplicationData`
  tras la instalación de claves.
- `InnerPlaintextMalformed` — la carga útil autenticada no contenía ningún
  `ContentType` interno válido.

## Familias de cifrado AEAD {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // clave 16, etiqueta 16 — obligatorio §9.1
    | Aes256Gcm                  // clave 32, etiqueta 16 — recomendado §9.1
    | ChaCha20Poly1305           // clave 32, etiqueta 16 — obligatorio §9.1
    | Aes128Ccm                  // clave 16, etiqueta 16 — analizado, no negociado
    | Aes128Ccm8                 // clave 16, etiqueta 8  — analizado, no negociado
    | Unknown;
```

`AeadKind` expone `key_len()`, `iv_len()` (siempre `12`) y `tag_len()` (`8` para
`Aes128Ccm8`, `16` en el resto); consulta [`aead_kind_sizes`](#references).
`AeadState.seal` y `AeadState.open` implementan `Aes128Gcm`, `Aes256Gcm` y
`ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8` y `Unknown` se analizan con fines
de diagnóstico de conjuntos de cifrado y devuelven
`Tls13RecordError.AeadFailure` si se pasan a `seal` u `open`.

## Fragmentación (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` ofrece dos utilidades:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  divide `data` en fragmentos de hasta `MAX_PLAINTEXT_SIZE` bytes y sella cada
  uno sin relleno (una porción vacía emite cero bytes y no hace avanzar `seq`).
  Ten en cuenta que `AeadState.seal` comprueba `inner.len() <= MAX_PLAINTEXT_SIZE`
  después de añadir el byte interno `ContentType`, de modo que un registro sin
  relleno admite como máximo `MAX_PLAINTEXT_SIZE - 1` bytes de contenido; los
  fragmentos completos de `MAX_PLAINTEXT_SIZE` bytes disparan
  `PlaintextTooLarge`.
- `HandshakeReassembler` — almacena en búfer las cargas útiles de registros
  `Handshake` ya abiertos mediante `push(&mut self, bytes: &[Byte])`, informa de
  la longitud en búfer con `buffered(&self) -> Int` y extrae mensajes de
  handshake completos entramados con 4 bytes (1 byte de tipo + longitud
  big-endian de 24 bits + cuerpo) mediante
  `take_next(&mut self) -> Maybe<List<Byte>>`.

Consulta [`fragment_reassembler`](#references) y
[`seal_all_fragmenting`](#references).

## Referencias {#references}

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
