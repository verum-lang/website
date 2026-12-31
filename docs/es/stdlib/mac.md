---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: Códigos de autenticación de mensajes con clave — HMAC-SHA-{256, 384, 512, 1} y autenticador de un solo uso Poly1305.
status: partial
status_detail: "Implementaciones de HMAC y Poly1305 en Verum puro. Las suites de conformidad en el intérprete en core-tests/mac/hmac y core-tests/mac/poly1305 verifican RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), paridad de fragmentos en flujo, pre-hash de claves largas y comprobaciones positivas/negativas de verify en tiempo constante; la paridad nativa AOT requiere validación por separado."
locale: "es"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/es/docs/stdlib/mac"
---

# `core.mac` — códigos de autenticación de mensajes (con clave) {#core-mac-message-authentication-codes-keyed}

**Anillo 1.5 (`byte-primitive`) — Códigos de autenticación de mensajes con clave en Verum puro**

Un **código de autenticación de mensajes (MAC)** calcula una etiqueta de tamaño fijo a
partir de una clave secreta compartida y un mensaje, demostrando tanto **autenticidad**
(creado por un poseedor de la clave) como **integridad** (sin modificaciones en tránsito).

| Primitiva | ¿Secreto? | ¿Verificador público? | Uso típico |
|---|---|---|---|
| Hash (`core.hash.crypto`) | Ninguno | Cualquiera | Identidad de contenido, compromisos |
| MAC (`core.mac`) | Clave compartida | Solo poseedores de la clave | Cookies, tokens de API, HKDF/PBKDF2, etiquetas AEAD |
| Firma (`core.security.ecc`, `core.security.sig`) | Clave privada de firma | Cualquiera con la clave pública | Certificados, firma de lanzamientos, JWT RS/EdDSA |

Dos familias de MAC se incluyen en `core.mac`:

- **[HMAC](#hmac)** (`core.mac.hmac`) — hash con clave de propósito general sobre
  SHA-256, SHA-384, SHA-512 y el heredado SHA-1. Funciona con cualquier longitud
  de clave y es reutilizable entre mensajes. Elija **HMAC-SHA-256** por defecto.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — autenticador rápido de 16 bytes
  **de un solo uso** utilizado dentro de `ChaCha20Poly1305`. Una clave Poly1305
  nunca debe autenticar más de un mensaje.

## Cómo elegir una primitiva MAC {#choosing-a-mac-primitive}

| Necesidad | API | Tamaño de etiqueta | Disciplina de clave |
|---|---|---|---|
| Autenticación de mensajes de propósito general (cookies, webhooks, tokens de API, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` bytes | Clave compartida reutilizable de cualquier longitud (opción predeterminada) |
| Firma y verificación de alta frecuencia bajo una misma clave de larga duración | `PreparedHmacSha256` | `32` bytes | Preabsorbe una sola vez los bloques de relleno interno y externo; trate el valor como material secreto |
| MAC de salida ancha o interoperabilidad con TLS 1.3 / JWT HS384 y HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` bytes | Clave compartida reutilizable; el tamaño de bloque de SHA-512 es de `128` bytes |
| Compatibilidad con protocolos heredados (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` bytes | Solo para interoperabilidad heredada; prefiera `hmac_sha256` en protocolos nuevos |
| AEAD personalizado o autenticador garantizado de un solo uso | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` bytes | Clave de 32 bytes **estrictamente de un solo uso**: reutilizar una clave rompe la autenticidad |
| Confidencialidad e integridad juntas (cifrado autenticado) | [`core.security.aead`](/es/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` bytes | Gestiona automáticamente la derivación de nonce y etiqueta por mensaje |

---

## HMAC {#hmac}

`core.mac.hmac` implementa [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
en Verum puro:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

La construcción de doble hash resiste ataques de extensión de longitud que rompen
esquemas ingenuos `H(key || message)` sobre hashes Merkle–Damgård.

### Superficie de API {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Tipo / Función | Tamaño de salida | Métodos / Firma | Uso típico |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | MAC predeterminado, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Rellenos interno/externo preabsorbidos para MACs repetidos y verificación en tiempo constante bajo una misma clave |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, derivación de claves de salida ancha |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Interoperabilidad con protocolos heredados (RFC 4226 HOTP, RFC 6238 TOTP) |

Todos los métodos `.verify(...)` y las funciones libres `verify_hmac_*` delegan directamente en [`core.subtle.constant_time.constant_time_eq`](/es/docs/stdlib/subtle) para que los llamadores nunca caigan en comparaciones `==` de salida temprana.

### Reutilización de clave con `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Cuando muchos mensajes comparten la misma clave, `PreparedHmacSha256.new(key)`
absorbe los rellenos interno y externo con clave una sola vez y bifurca esos
estados en cada llamada a `mac(data)`, evitando repetir el relleno de la clave y
la compresión del bloque inicial. Trate un valor `PreparedHmacSha256` como
material de clave secreto. La ejecución nativa AOT de llamadas criptográficas que
devuelven arreglos requiere validación por separado según los
[límites de almacenamiento de arreglos nativos](/es/docs/architecture/codegen#storage-of-array-call-results).

### Inicio rápido — firmar y verificar una cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Use siempre constant_time_eq, nunca `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Cargue la clave de 32 bytes desde su gestor de secretos en producción.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### En flujo — mensajes grandes {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` e interoperabilidad heredada {#hmacsha1-and-legacy-interop}

Aunque SHA-1 está roto en resistencia a colisiones para firmas digitales,
RFC 6151 señala que la construcción con clave de HMAC no colapsa de la
misma forma. `HmacSha1` y `hmac_sha1` existen para protocolos que exigen
HMAC-SHA-1 (en especial los valores predeterminados de RFC 4226 HOTP y RFC 6238 TOTP).
Prefiera `hmac_sha256` para todos los protocolos nuevos.

### Vectores de prueba de referencia (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Para `key = 0x0b` repetido 20 veces y `data = b"Hi There"`:

| Algoritmo | Etiqueta esperada (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Consideraciones de seguridad {#security-considerations}

- **La verificación en tiempo constante es obligatoria.** Compare etiquetas con
  [`core.subtle.constant_time.constant_time_eq`](/es/docs/stdlib/subtle),
  nunca con `==`.
- **Tamaño de clave.** RFC 2104 recomienda claves al menos tan largas como la
  salida del hash `L`. Las claves más largas que el tamaño de bloque (`64` B para
  SHA-1/SHA-256, `128` B para SHA-384/SHA-512) se preprocesan con hash a `L` bytes.
- **Verifique antes de analizar.** Autentique las tramas de cable antes de ejecutar
  analizadores complejos del cuerpo.
- **Separe claves por dominio.** Derive claves HMAC separadas por protocolo mediante
  HKDF en lugar de reutilizar una misma clave entre contextos.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` implementa [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5),
un autenticador Wegman–Carter **de un solo uso** en GF(2^130 − 5) que produce una
etiqueta de 16 bytes a partir de una clave de 32 bytes.

:::caution{title="Invariante de clave de un solo uso — nunca reutilice una clave Poly1305"}
Autenticar dos mensajes distintos bajo la misma clave Poly1305 de 32 bytes
filtra el parámetro secreto `r` y permite falsificar etiquetas arbitrarias.
El código de aplicación debería usar casi siempre
[`core.security.aead.chacha20_poly1305`](/es/docs/stdlib/security/aead#chacha20-poly1305),
que deriva una clave fresca de un solo uso a partir de `ChaCha20(key, counter = 0, nonce)`
para cada mensaje. Use `Poly1305` directamente solo al construir un AEAD personalizado
o un protocolo que garantice una clave de un solo uso.
:::

### Superficie de API {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// En flujo
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// De una sola pasada
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Ejemplo rápido {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Notas sobre el algoritmo y la implementación {#algorithm-and-implementation-notes}

1. Divide la clave de un solo uso de 32 bytes en `r = key[0..16]` (los 16 bytes bajos)
   y `s = key[16..32]` (los 16 bytes altos).
2. `Poly1305.new` acota (*clamp*) `r` automáticamente (limpiando los 4 bits superiores de
   los bytes 3, 7, 11, 15 y los 2 bits inferiores de los bytes 4, 8, 12).
3. Cada bloque de 16 bytes se acumula en cinco miembros `UInt32` de 26 bits
   con productos intermedios `UInt64` y propagación perezosa de acarreos
   módulo 2^130 − 5.
4. La reducción final emplea enmascaramiento de acarreo sin ramificaciones antes de sumar `s`
   módulo 2^128 y serializar en *little-endian*.

`core.mac.poly1305` se ejecuta íntegramente en Verum puro sin FFI en C ni
banderas de características de aceleración por hardware separadas.

### Vector de prueba de referencia (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Estructura de archivos {#file-layout}

| Archivo | Rol |
|---|---|
| `core/mac/mod.vr` | Módulo paraguas que exporta `hmac` y `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` y funciones de una pasada |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` y `poly1305_mac` |

## Véase también {#see-also}

- [`core.hash`](/es/docs/stdlib/hash) — resúmenes subyacentes SHA-2 y heredado SHA-1
- [`core.security.kdf`](/es/docs/stdlib/security/kdf) — HKDF y PBKDF2 construidos sobre HMAC
- [`core.security.aead`](/es/docs/stdlib/security/aead) — AEAD ChaCha20-Poly1305 (envoltorio recomendado para Poly1305)
- [`core.subtle`](/es/docs/stdlib/subtle) — comparación de etiquetas segura frente a temporización (`constant_time_eq`) y borrado a cero
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
