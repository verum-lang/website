---
sidebar_position: 5
title: "Capa de registro de TLS 1.3 (RFC 8446 §5)"
description: "Enmarcado de texto plano externo, relleno de texto plano interno, sellado/apertura AEAD y el teorema V8 de monotonicidad de secuencia."
locale: "es"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "bbc5e125eed1c6ac"
slug: "/es/docs/stdlib/net/tls/record-layer"
---

# Capa de registro de TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implementa el empaquetado de registros que se sitúa
entre la emisión de mensajes del handshake y la red. Tiene dos portadores:

- **TLSPlaintext** — registros previos al cifrado (handshake temprano,
  `ChangeCipherSpec` ficticio para compatibilidad con middleboxes).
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

Puntos de código `ContentType`:

| Código | Nombre | Uso |
|:------:|--------|-----|
| 20 | `ChangeCipherSpec` | Ficticio heredado, compatibilidad middlebox §D.4 |
| 21 | `Alert` | Alertas de advertencia/fatales (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Tipo externo de todos los registros cifrados |

Constantes: `legacy_record_version` es SIEMPRE `0x0303` en el cable
(centinela de TLS 1.2 — la versión real se negocia mediante
`supported_versions`).

Límite máximo de longitud de fragmento: `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴). El
codificador rechaza fragmentos mayores con `RecordEncodeError.FragmentTooLarge`.

```verum
mount core.net.tls13.record.plaintext.{
    TlsPlaintext, MAX_PLAINTEXT_SIZE, MAX_CIPHERTEXT_SIZE,
};

let rec = TlsPlaintext {
    content_type: ContentType.Handshake,
    fragment:     hs_message_bytes,
};
let mut out: List<Byte> = [];
rec.encode(&mut out)?;
```

Disposición exacta por byte para un registro Handshake vacío:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  tipo ver. heredada longitud = 0
```

Véase [`tls_plaintext_encode_kat`](#references).

## Texto plano interno (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Tras la instalación de claves el cable transporta texto cifrado; el bloque
interno descifrado tiene esta forma:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← tipo real
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

El `ContentType` *externo* es siempre `ApplicationData` (23) con
independencia del tipo interno. Tras descifrar, el analizador explora hacia
atrás los bytes cero finales para encontrar el byte real de `ContentType`:

```verum
public fn build_inner_plaintext(content: &[Byte],
                                 content_type: ContentType,
                                 padding_len: Int) -> List<Byte>;

public fn parse_inner_plaintext(inner: &[Byte])
    -> Result<(ContentType, List<Byte>), RecordDecodeError>;
```

Condiciones de rechazo (§5.1 último párrafo):

- **Bloque todo ceros** → `NoContentType` (nada más que relleno).
- **ContentType final = 0 (Inválido)** → `InvalidInnerType`.

Véase [`inner_plaintext_roundtrip`](#references).

## Sellado / apertura AEAD (§5.2) {#aead-seal-open-5-2}

`AeadState` por dirección mantiene la clave de tráfico + IV + contador de
secuencia estrictamente creciente:

```verum
public type AeadState is {
    kind: AeadKind,              // Aes128Gcm | Aes256Gcm | ChaCha20Poly1305 | ...
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce por registro (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

Se aplica XOR a `seq` sobre los *últimos 8 bytes* de `iv`; los primeros 4 bytes
de `iv` pasan sin cambios.

`AeadState.seal(content, content_type, padding_len)`:

1. Construye el texto plano interno.
2. Calcula AAD = cabecera externa de 5 bytes `[23, 0x03, 0x03, len_hi, len_lo]`
   donde `len = inner.len() + tag_len`.
3. Calcula el nonce según lo anterior.
4. `ciphertext = AEAD_seal(key, nonce, aad, inner_plaintext)`.
5. Emite cabecera externa + texto cifrado.
6. `seq += 1`.

`AeadState.open(record)`:

1. Comprueba el tipo externo y la longitud codificada, y luego separa la
   cabecera de cinco bytes del texto cifrado y la etiqueta.
2. Deriva el nonce a partir del IV estático y el número de secuencia actual.
3. Autentica el texto cifrado con la cabecera recibida como datos asociados.
   Una etiqueta inválida devuelve `Tls13RecordError.AeadFailure` y preserva el
   número de secuencia.
4. Tras completarse la autenticación con éxito, incrementa el número de
   secuencia y analiza el tipo de contenido interno y la carga útil. Un texto
   plano interno malformado devuelve `Tls13RecordError.InnerPlaintextMalformed`
   después del incremento.

La aritmética de secuencias se especifica en [`v8_aead_seq_theorem`](#references).

## Catálogo de errores {#error-catalogue}

Importe (`mount`) `Tls13RecordError` desde `core.net.tls13` para hacer coincidir
los fallos de la capa de registro.

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `AeadFailure` — falló la verificación de la etiqueta; manipulación o clave
  incorrecta. Ambas pruebas en [`aead_state_roundtrip`](#references) cubren
  esto.
- `BadContentType` — el tipo del registro externo recibido ≠ `ApplicationData`
  tras la instalación de claves.

## Familias de cifrado AEAD {#aead-cipher-families}

```verum
public type AeadKind is
    | Aes128Gcm                  // clave 16, etiqueta 16 — obligatorio §9.1
    | Aes256Gcm                  // clave 32, etiqueta 16 — recomendado §9.1
    | ChaCha20Poly1305           // clave 32, etiqueta 16 — obligatorio §9.1
    | Aes128Ccm                  // clave 16, etiqueta 16 — opcional
    | Aes128Ccm8                 // clave 16, etiqueta 8  — opcional (IoT)
    | Unknown;
```

`AeadKind.{key_len,iv_len,tag_len}` exponen los parámetros de tamaño; `iv_len`
es siempre 12 para TLS 1.3. Véase [`aead_kind_sizes`](#references).

## Fragmentación (§5.1) {#fragmentation-5-1}

Un mensaje de handshake mayor que `MAX_PLAINTEXT_SIZE` se divide entre
múltiples registros; el receptor reensambla almacenando en búfer los registros
`Handshake` hasta que el campo de longitud interno coincide. Véanse
[`fragment_reassembler`](#references) y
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
