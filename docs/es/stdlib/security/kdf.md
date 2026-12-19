---
sidebar_position: 4
title: kdf — derivación de claves HKDF
description: HKDF (RFC 5869) sobre SHA-256 / SHA-384 / SHA-512 — la función estándar de derivación de claves para TLS 1.3, QUIC y protocolos modernos.
locale: "es"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "4950e43dfe010352"
slug: "/es/docs/stdlib/security/kdf"
---

# `core.security.kdf` — derivación de claves HKDF {#core-security-kdf-hkdf-key-derivation}

:::caution{title="HKDF-SHA-256 depende de la implementación afectada del resumen criptográfico"}

Las funciones HKDF de SHA-256 invocan HMAC-SHA-256, que finaliza estados de
SHA-256. Están expuestas al
[fallo de conversión de bytes en el intérprete de SHA-256](/es/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Esta es una limitación de dependencia; una derivación de claves exitosa requiere sus
propias comprobaciones de ejecución. La API y las descripciones algorítmicas siguientes no
demuestran un comportamiento funcional en intérprete o AOT para cada variante.

:::

## ¿Qué es una KDF y por qué necesitamos una? {#what-is-a-kdf-and-why-do-we-need-one}

Una **Función de Derivación de Claves** (KDF) convierte un secreto en muchos
secretos. Usted tiene un secreto «raíz» — quizá la salida de un
intercambio Diffie-Hellman, una contraseña maestra o un secreto cargado desde un
HSM — y necesita obtener de él:

- una clave de cifrado AEAD,
- una clave MAC separada,
- un IV / nonce,
- subclaves específicas de la aplicación (una por sesión, una por inquilino, …),

todas criptográficamente independientes. No puede limitarse a partir el secreto
raíz: ¿qué ocurre si es de 128 bits pero necesita tres claves de 256 bits? ¿Qué
ocurre si necesita independencia criptográfica entre subclaves de modo que
la filtración de una no comprometa a las demás?

Una KDF resuelve exactamente esto. Entréguele:

1. cierto **material de clave de entrada** (IKM) — su secreto raíz,
2. una **sal** (*salt*) opcional — una cadena no secreta usada para diversificar,
3. una cadena **info** por salida — una etiqueta de separación de dominio,
4. la **longitud de salida deseada**.

Devuelve bytes de salida criptográficamente robustos y con aspecto independiente.
Valores `info` distintos producen claves independientes a partir del mismo
IKM; no existe forma (con la criptografía actual) de recuperar el IKM
a partir de la salida ni de predecir una salida a partir de otra.

## HKDF — la respuesta estándar {#hkdf-the-standard-answer}

Existen varias KDF en circulación (PBKDF2, Argon2, scrypt, KDF1,
KDF2, X9.63). Para la mayoría de los protocolos modernos la respuesta adecuada es
**HKDF**, definida en [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Estandarizada.
- Construida a partir de HMAC, por lo que su seguridad se reduce a la seguridad del
  hash subyacente.
- Admite longitud de salida arbitraria.
- Utilizada por el esquema de claves de TLS 1.3, la generación de claves de QUIC, Signal Protocol, la
  derivación moderna de tokens OAuth, WireGuard, el marco Noise, …

**PBKDF2 / Argon2 / scrypt son animales distintos** — son
KDF *basadas en contraseñas* diseñadas para ser lentas. Úselas para contraseñas,
no para derivación de claves de sesión. HKDF es para cuando ya dispone de un
IKM de alta entropía (secreto compartido DH, bytes aleatorios).

## Dos etapas: Extract y luego Expand {#two-stage-extract-then-expand}

HKDF funciona en dos etapas:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ bytes de salida
  salt ───▶│ basado HMAC │        │ basado HMAC  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                longitud  │
```

**Extract** comprime una entrada potencialmente débil (IKM + sal) en una
*clave pseudoaleatoria* (PRK) distribuida uniformemente de tamaño fijo.

**Expand** toma la PRK y un contexto (`info`) y produce el
número solicitado de bytes de salida mediante una cadena de HMACs.

Puede combinarlas en una sola llamada (`hkdf_sha256(salt, ikm, info, len, out)`)
o usarlas por separado cuando desee reutilizar la PRK para varios
contextos `info` distintos.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // Variante SHA-256
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // Variante SHA-384
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // Variante SHA-512
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — devuelve una PRK de tamaño fijo {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` se trata conforme a RFC 5869 §2.2 como una cadena rellena de ceros
  de la longitud de salida del hash (32/48/64 bytes de 0x00). Es seguro, pero
  HKDF sin sal es ligeramente más débil que con sal; pase siempre una sal
  si dispone de ella.

### Expand — cualquier longitud de salida hasta 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // debe tener ≥ 32 bytes (HashLen)
    info: &[Byte],    // contexto de separación de dominio (puede estar vacío)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Combinado — Extract + Expand en una sola llamada {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — forma idéntica, hash diferente
```

### Errores {#errors}

```verum
public type HkdfError is
    | OutputTooLong { requested: Int, limit: Int }
    | InvalidPrk { len: Int };
```

- `OutputTooLong` — solicitó más de 255 × HashLen bytes.
  Solución: utilice un hash más ancho (SHA-512: 16320 B) o dos PRKs con
  valores `info` diferentes.
- `InvalidPrk` — la PRK que suministró a `expand` es más corta que
  HashLen. Solo ocurre si omitió `extract`.

### Constantes {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Inicio rápido — derivación de claves de sesión a partir de un secreto compartido {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Paso 1. Diffie-Hellman nos da un secreto compartido de 32 bytes (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Paso 2. Usar HKDF para derivar claves separadas para cifrado +
    //         autenticación + una sal para nonce, cada una asociada a una
    //         cadena `info` distinta para separación de dominio.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Sal: cualquier dato no secreto; ID de sesión, transcripción de negociación,
    // identificador de protocolo — todo sirve. Aquí usamos una etiqueta constante.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, &shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

Las tres cadenas `info` (`"aead key"`, `"mac key"`, `"nonce iv"`)
proporcionan **separación de dominio** — aunque las tres claves se derivan
del mismo secreto compartido, la cadena HMAC en `expand` garantiza que
son criptográficamente independientes.

## Extract + reutilizar la PRK para varios Expands {#extract-reuse-prk-for-several-expands}

Cuando desee varias claves a partir del mismo IKM sin volver a ejecutar
`extract`:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Extraer una vez.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Expandir muchas veces con distinta información.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

Este patrón es el modo en que TLS 1.3 deriva toda su planificación de claves a partir de una
única PRK derivada de la negociación.


## Algoritmo — para profesionales {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Si `salt` está vacía, utilice `HashLen` bytes cero como sal. La salida
tiene una longitud de `HashLen` bytes.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = cadena vacía
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i es un único byte
OKM  = T(1) || T(2) || ... || T(N), truncado a L bytes
```

`i` es un contador de un byte que comienza en 1; `N ≤ 255` es lo que limita
la salida a `255 × HashLen` bytes.

La propiedad de encadenamiento (`T(i)` depende de `T(i-1)`) es lo que otorga a HKDF
su resistencia frente al debilitamiento por ataques paralelos.

### ¿Por qué no simplemente HMAC(PRK, info)? {#why-not-just-hmac-prk-info}

Porque eso tiene una salida fija de 32 bytes, no una longitud arbitraria.
HKDF-Expand envuelve HMAC en una construcción en modo contador que permite
solicitar cualquier longitud hasta 255 × HashLen.

### ¿Por qué T(i) encadenado en lugar de HMAC(PRK, info || i)? {#why-chained-t-i-instead-of-hmac-prk-info-i}

La cadena frustra una clase de ataques en los que el atacante obtiene una
salida temprana e intenta usarla para predecir una salida posterior. Con
la cadena, calcular T(3) requiere calcular primero T(1) y T(2);
no hay atajo.

## ¿Qué variante debería usar? {#which-variant-should-i-use}

| Protocolo que está implementando | Use |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (hereda del cifrado negociado en TLS 1.3) | el que eligiera TLS |
| Marco Noise | HKDF-SHA-256 (predeterminado) o -SHA-512 (alta seguridad) |
| Signal Protocol | HKDF-SHA-256 |
| Protocolo personalizado, objetivo de seguridad de 128 bits | HKDF-SHA-256 |
| Protocolo personalizado, objetivo de seguridad de 256 bits o preparado para PQ | HKDF-SHA-512 |

Para un diseño nuevo, **HKDF-SHA-256 es casi siempre la opción correcta**.
HKDF-SHA-512 duplica el presupuesto de salida y ofrece un mayor
margen de seguridad frente a ataques futuros, pero cuesta aproximadamente 2× en
rendimiento.

## `HKDF-Expand-Label` de TLS 1.3 {#tls-1-3-hkdf-expand-label}

TLS 1.3 define una capa sobre HKDF-Expand con una codificación específica
de `info`:

```
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Esa estructura `HkdfLabel` se convierte en el parámetro `info`. El
prefijo `"tls13 "` otorga a TLS 1.3 su propia separación de dominio respecto a
otros protocolos que usan el mismo HKDF.

La biblioteca estándar de Verum proporciona HKDF a nivel de primitiva; el envoltorio
`HKDF-Expand-Label` de TLS 1.3 reside en `core.net.tls` porque su
codificación es específica de TLS. La derivación de claves equivalente de QUIC
(RFC 9001) reutiliza `HKDF-Expand-Label` de TLS 1.3 literalmente.

## Rendimiento {#performance}

El coste de HKDF-Expand está dominado por las llamadas HMAC de su cadena:
un HMAC por cada `HashLen` bytes de salida. Con la implementación de referencia HMAC
en Verum puro:

| Tamaño de salida | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

Acelerado (SHA-NI / AVX-512) — divida por ~10×.

## Vectores de prueba — RFC 5869 §A {#test-vectors-rfc-5869-a}

Comprobación puntual:

```
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

Descargo VCS: `vcs/specs/L1-core/security/hmac_hkdf.vr`
(forma) más ejecuciones basadas en RFC-5869 bajo `L1-core/security/run/`.

## Consideraciones de seguridad {#security-considerations}

- **Reutilizar la sal es correcto** — a diferencia de los nonces, las sales de HKDF pueden (y
  normalmente deben) ser estables por despliegue. El patrón habitual
  es un identificador de protocolo como `"tls13 key"` o
  `"my-app-v1 session"`.

- **Reutilizar la PRK entre dominios es correcto si `info` difiere.** HKDF está
  diseñado específicamente para permitir extraer una vez y expandir muchas
  veces.

- **IKM debe tener ≥ `HashLen` × 8 bits de entropía** para obtener la seguridad
  completa del hash subyacente.

- **Truncar la salida es seguro** — a diferencia de una etiqueta MAC, la salida de HKDF puede
  usarse en cualquier longitud hasta su máximo sin comprometer la seguridad
  (los bytes de salida son criptográficamente independientes).

- **HKDF NO es un hash de contraseñas.** Si su IKM es una contraseña de usuario
  (baja entropía, 10–30 bits), use PBKDF2 / Argon2 / scrypt en su lugar.
  HKDF asume que el IKM ya posee alta entropía.

## Errores comunes {#common-mistakes}

1. **Usar `info` vacío en todas partes.** Diferentes casos de uso para claves
   derivadas del mismo IKM DEBEN tener valores `info` distintos.
   De lo contrario estará derivando la misma clave para distintos propósitos,
   lo que rompe la separación de dominio.

2. **Usar HKDF para calcular hashes de contraseñas.** HKDF no está diseñado para ser
   lento. El hashing de contraseñas necesita una función intensiva en memoria y de coste ajustable
   (Argon2id, scrypt).

3. **Solicitar más de 255 × HashLen bytes.** Es un límite estricto
   de la construcción — el contador de 1 byte en Expand. Si
   necesita más, use SHA-512 (16 KiB máx.) o extraiga dos veces con
   sales distintas.

4. **Pasar la PRK como IKM a un segundo extract.** No es así como
   está diseñado HKDF. En su lugar, extraiga una vez y expanda muchas veces.

## Estructura de archivos {#file-layout}

| Archivo | Rol |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} |

## Módulos relacionados {#related-modules}

- [`core.mac.hmac`](/es/docs/stdlib/mac) — la
  PRF subyacente.
- [`core.hash.crypto`](/es/docs/stdlib/hash) — los hashes con los que
  se construye HMAC.
- [`core.net.tls`](/es/docs/stdlib/net/tls/) — consume HKDF para la
  planificación de claves de TLS 1.3.

## `pbkdf2` — KDF basada en contraseñas (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

HKDF es el extensor de material de clave de entrada para secretos que ya tienen alta
entropía (p. ej., secretos compartidos derivados de DH). PBKDF2 es el
extensor basado en iteraciones para **entradas de baja entropía** — contraseñas.

```verum
mount core.security.kdf.pbkdf2.{
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

let derived = pbkdf2_hmac_sha256(
    password_bytes, salt_bytes,
    600_000_u32,    // línea base NIST SP 800-63B 2024
    32,             // bytes de salida
)?;
```

Longitud de salida limitada a 1 MiB. Se rechaza la entrada con cero iteraciones.
Tres anchos de PRF que coinciden con la familia HMAC existente — elija el
ancho que corresponda a la longitud de su clave posterior.

Para el **protocolo de hashing de contraseñas** de mayor nivel con cadenas en formato modular
PHC, mínimo de recuento de iteraciones y verificación en tiempo constante — consulte
[`password_hash`](/es/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

## Referencias {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivación de material de clave
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver)
  — guía de iteraciones para verificadores de contraseñas (la revisión de 2024 recomienda ≥ 600k para SHA-256).
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — demostración de seguridad de HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` de TLS 1.3.
