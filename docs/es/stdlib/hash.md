---
sidebar_position: 6
title: hash — resúmenes, agrupados por garantía
description: "checksum / fast / crypto / legacy. Los cuatro no son intercambiables, y la línea mount indica en cuál confías."
locale: "es"
canonicalId: "stdlib/hash"
canonicalSha256: "1736ac7ef930d629"
slug: "/es/docs/stdlib/hash"
---

# `core.hash` — funciones hash, agrupadas por la garantía que ofrecen {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

Una función hash se elige por la propiedad que necesitas, y las cuatro
propiedades siguientes **no** son intercambiables. Este módulo se divide por
garantía — no por familia de algoritmos, ni por época — de modo que la línea `mount`
en un punto de llamada ya declara en qué confía el llamador, y una elección
errónea es visible en la revisión sin abrir el archivo.

| módulo | garantía | usar para | no usar nunca para |
|---|---|---|---|
| `core.hash.checksum` | detecta corrupción ACCIDENTAL | integridad en red o almacenamiento frente a ruido | cualquier cosa que toque un atacante |
| `core.hash.fast` | rápido, bien distribuido, NO criptográfico | tablas hash, sketches, sharding, claves de caché | direccionamiento por contenido, deduplicación, firmas |
| `core.hash.crypto` | resistente a colisiones y preimagen | compromisos, firmas, derivación de claves, direccionamiento por contenido | — |
| `core.hash.legacy` | criptográfico por diseño, ROTO en la práctica | solo cuando un protocolo de red exige los bytes | cualquier propiedad de seguridad |

La autenticación con clave no es un hash — consulta [`core.mac`](/es/docs/stdlib/mac).

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

Las sumas de comprobación detectan inversiones de bits, escrituras truncadas y sectores defectuosos. No ofrecen
ninguna propiedad de seguridad: producir una segunda entrada con el mismo CRC
es un ejercicio de álgebra lineal, no un ataque. Úsalas cuando el adversario es el
ruido.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

Rápido, sin clave, no criptográfico. La opción predeterminada adecuada para tablas hash,
sketches de cardinalidad, sharding y claves de caché.

**El único peligro:** carecen de clave y sus aspectos internos son públicos, por lo que
un adversario que elija las entradas puede calcular colisiones y degradar una
tabla hash a una lista — una denegación de servicio por complejidad algorítmica. Cuando
las entradas cruzan una frontera de confianza, protege el hash con una clave mediante
[`core.mac.hmac`](/es/docs/stdlib/mac), o siembra el sketch desde
[`core.random.secure`](/es/docs/stdlib/random).

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

Aquí nada es una elección libre. La resistencia a colisiones de SHA-1 está muerta
(SHAttered, 2017; colisiones con prefijo elegido desde 2020). La resistencia a preimagen
sigue en pie, razón por la cual RFC 6455 puede seguir usándolo: la
clave de aceptación de WebSocket es un eco de handshake que no deriva ninguna propiedad
de seguridad del resumen. Nunca uses SHA-1 para firmas, certificados,
compromisos ni deduplicación.

## `core.hash.crypto` — los resúmenes resistentes a colisiones {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="La validación de SHA-256 es específica del backend"}

En macOS arm64, una llamada ordinaria al intérprete `Sha256.digest` se completa y
coincide con cada byte de resumen esperado para una entrada de respuesta conocida que abarca un bloque.
Esto ejercita las actualizaciones, la compresión, el relleno y la finalización en la
[implementación de `Sha256`](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr),
incluida su conversión de longitud inferida `UInt64.to_be_bytes()`.

Este resultado no establece la conformidad completa del algoritmo, otras implementaciones de hash
ni la ejecución nativa de resúmenes. Los consumidores nativos de arreglos mantienen
[límites de almacenamiento y flujo de control](/es/docs/architecture/codegen#storage-of-array-call-results).
Las comprobaciones enfocadas de conversión LLVM/JIT no validan un programa completo de resumen
AOT. Cada algoritmo y backend necesita su propia validación.

:::

Se incluyen dos familias de hash como primitivas de primer orden:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. El
  predeterminado de TLS 1.3, hash interno de ML-DSA-65 y el hash esperado
  por el ecosistema heredado de firmas.
* **BLAKE3** (`blake3`) — hash rápido moderno con tres modos
  (sin clave / con clave / KDF vinculado al contexto) y un modo XOF de
  salida extensible. Predeterminado para direccionamiento por contenido, compromiso
  Merkle moderno y streaming rápido.

| Variante | Tamaño de bloque | Tamaño de salida | Uso típico |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | HKDF predeterminado en TLS 1.3, la mayoría de firmas, sumas de comprobación, ID de entrada Rekor v1 |
| SHA-384 | 128 B | 48 B | conjunto `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | hash interno de Ed25519, HKDF-SHA512, variantes de salida ancha |
| BLAKE3 | 64 B | 32 B (predeterminado) / arbitrario (XOF) | direccionamiento por contenido, IPFS CIDv1, compromiso Merkle, streaming rápido |

Todas las variantes son nativamente de tiempo constante y dirigen la compresión en ruta
crítica a través de `@intrinsic` para que los backends SIMD / de aceleración por hardware
se activen en tiempo de enlazado (`@cfg(feature = "crypto-accel")`
vincula SHA-NI / ARMv8 SHA-2 Crypto Extensions para SHA-2; BLAKE3
selecciona entre los backends upstream del equipo BLAKE3 / NEON / AVX2 / AVX-512
según el conjunto de banderas de características en tiempo de ejecución).

## Superficie de la API {#api-surface}

### Tipo + constructores {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// Estado de streaming
let mut s: Sha256 = Sha256.new();

// En un solo paso
let digest: [Byte; 32] = Sha256.digest(data);
```

### Operaciones de streaming {#streaming-operations}

Usa `update` para alimentar bytes y `finalize` para consumir un estado de streaming.
Para SHA-256, `fork()` copia las palabras de encadenamiento, el conteo de bytes y el bloque parcial.
Cuando varios mensajes comparten un prefijo, absórbelo una vez y bifurca antes de añadir
cada sufijo. Finalizar una rama deja las demás disponibles.
El programa de respuesta conocida comprueba ambos resúmenes tras una bifurcación dentro de un bloque.
[Prueba de bifurcación SHA-256](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Constantes de tamaño {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (heredado de SHA-512)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Primitiva de compresión de bajo nivel (SHA-512) {#low-level-compression-primitive-sha-512}

Expuesta para SHA-384, SHA-512/256 y cualquier otro esquema basado en SHA-512
que comparta la función de compresión:

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Uso básico {#basic-usage}

### Hash en un solo paso {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Streaming (para entradas grandes) {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### SHA-512 para salidas más anchas {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // Supón que quieres una clave de 512 bits para derivar dos subclaves de 256 bits.
    Sha512.digest(&concat(password, salt))
}
```

## Detalles del algoritmo {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- Procesa bloques de 512 bits (64 bytes).
- 64 rondas por bloque.
- Ocho registros de trabajo de 32 bits (H[0..8]).
- Serialización big-endian para el resumen final.
- Valores iniciales de H — primeros 32 bits de las partes fraccionarias de las raíces
  cuadradas de los primeros 8 primos (2..19).
- Constantes de ronda K[0..64] — primeros 32 bits de las partes fraccionarias de las
  raíces cúbicas de los primeros 64 primos.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- Procesa bloques de 1024 bits (128 bytes).
- 80 rondas por bloque.
- Ocho registros de trabajo de 64 bits.
- Campo de longitud de 128 bits en el relleno (propagación de acarreo entre
  `length_hi` + `length_lo` en el estado del flujo).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

Compresión idéntica a SHA-512, difiriendo únicamente en:

- Los valores iniciales de H (FIPS §5.3.4, tomados de las partes fraccionarias de las
  raíces cuadradas de los primos 23..53).
- La salida final se trunca a H[0..6] (384 bits = 48 bytes).

Por ello, la implementación `sha384.vr` consta de ~180 líneas —
la mayor parte código repetitivo de flujo idéntico en forma al de SHA-512 — y
reutiliza `sha512.compress_block` directamente.

## Vectores de prueba {#test-vectors}

Las tablas siguientes muestran las salidas estándar esperadas para comprobar una
implementación. No establecen que cada variante y backend haya
superado una ejecución completa de conformidad FIPS o NIST CAVP.

| Entrada | Salida SHA-256 (hex) |
|---|---|
| `""` (vacía) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Entrada | Salida SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Entrada | Salida SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

Verificación en VCS: `vcs/specs/L1-core/security/sha2_kat.vr` (forma) y
ejecuciones guiadas por CAVP bajo `L1-core/security/run/` (exacto a nivel de byte).

---


## BLAKE3 {#blake3}

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020) es el
hash rápido moderno. Tres modos a partir de una única primitiva, compresión
en árbol paralelizable y XOF opcional para longitud de salida arbitraria.

### Cuándo elegir BLAKE3 frente a SHA-2 {#when-to-choose-blake3-over-sha-2}

| Propiedad | BLAKE3 | SHA-2 |
|---|---|---|
| Rendimiento (x86 moderno + AVX-512) | 2–4 GiB/s/núcleo | 0,5–1,5 GiB/s/núcleo (con SHA-NI) |
| Rendimiento (ARM NEON) | 1–2 GiB/s/núcleo | ~1 GiB/s/núcleo |
| Estructura en árbol (paralelo) | ✓ | ✗ |
| Modo hash con clave (sustituye a HMAC) | ✓ | necesita envoltorio HMAC |
| KDF vinculado al contexto | ✓ (`derive_key`) | necesita envoltorio HKDF |
| Salida extensible (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| ID de conjunto de cifrado TLS 1.3 | ✗ | ✓ |

Usa BLAKE3 para direccionamiento por contenido, compromiso Merkle moderno y
streaming rápido. Usa SHA-2 donde FIPS / NIST / TLS 1.3 lo exija.

### Superficie de la API {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hash en un solo paso sin clave.
let h: [Byte; 32] = blake3(b"hello world");

// Hash con clave (modo MAC) — sustituye a HMAC-BLAKE2.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF vinculado al contexto — subclaves independientes por etiqueta de uso.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app 2026-05-06 token-signing".into(),
    &master_key,
);

// Streaming.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — salida de longitud arbitraria.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Tres modos — separación de dominios {#three-modes-domain-separation}

Los tres modos comparten una única función de compresión y difieren únicamente
en el **byte de bandera** mezclado en el IV:

| Modo | Constructor | Bandera de dominio | Caso de uso |
|---|---|---|---|
| hash sin clave | `Blake3.new()` | (ninguna) | direccionamiento por contenido, resumen genérico |
| hash con clave | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; sustituye a HMAC-BLAKE2 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; sustituye a HKDF en esquemas fijados a BLAKE3 |

La separación por byte de bandera garantiza que
`blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` para cualquier
entrada — usar el modo incorrecto para una clave dada es estructuralmente
detectable.

### Estructura en árbol {#tree-structure}

La entrada se divide en **fragmentos** (*chunks*) de 1024 bytes. Cada fragmento procesa 16
bloques × 64 bytes mediante la función de compresión y produce un
chunk-CV (valor de encadenamiento) de 32 bytes. Los chunk-CV adyacentes se fusionan por pares mediante una
llamada de **compresión padre** en un parent-CV; el árbol está equilibrado
con la disposición canónica estilo Bao. `finalize` recorre el borde derecho
produciendo el resumen raíz de 32 bytes (o, en modo XOF, un flujo
indefinidamente largo).

Los árboles son *paralizables*: los fragmentos independientes se comprimen en paralelo,
y la pasada de fusión es un plegado logarítmico.

### Despacho de backends {#backend-dispatch}

Los bucles críticos pasan por `@intrinsic("verum.crypto.blake3_*")`:

* `verum.crypto.blake3_compress` — función de compresión de un solo
  bloque. La elección del backend (upstream del equipo BLAKE3 / NEON / AVX2 /
  AVX-512) se selecciona mediante el conjunto de banderas de características en tiempo de ejecución al enlazar.
* `verum.crypto.blake3_compress_chunks` — procesa N fragmentos
  consecutivos en paralelo (usa carriles SIMD para paralelismo a nivel de fragmento).
* `verum.crypto.blake3_compress_parents` — misma forma para la
  pasada de fusión.
* `verum.crypto.blake3_finalize_xof` — extrae `n` bytes del estado
  XOF.

Cuando no se selecciona ninguna bandera de backend, una ruta de referencia en Verum
puro (`compress_reference`) proporciona corrección. El rendimiento de referencia
es de ~150–400 MB/s en x86-64 moderno; suficiente para
handshakes o hashing por mensaje, pero no para hashing masivo.
Los despliegues en producción deberían habilitar siempre un backend acelerado.

### Constantes {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Tiempo constante / canales laterales {#constant-time-side-channels}

La compresión de BLAKE3 está libre por construcción de bifurcaciones y accesos a
memoria dependientes de datos secretos (mezcla puramente aritmética sobre UInt32). La
implementación respeta esta propiedad; empareja el punto de *comparación de salida*
con `core.subtle.constant_time_eq` cuando uses BLAKE3 como
MAC (`keyed_hash`).

### Referencias {#reference}

* Especificación de BLAKE3, "BLAKE3: one function, fast everywhere",
  O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09.
  [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* Borrador IETF draft-aumasson-blake3-01 (informativo).

## Rendimiento {#performance}

Rendimiento de referencia (Verum puro, sin aceleración):

| Plataforma | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4.5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

Acelerado (`@cfg(feature = "crypto-accel")`):

| Plataforma | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 con SHA-NI | ~3 GB/s | — (sin aceleración HW en SHA-NI) |
| x86_64 con AVX-512 | ~2.5 GB/s | ~2 GB/s |
| ARMv8 FEAT_SHA2 | ~4 GB/s | ~2 GB/s |

Usa `update` en streaming para entradas que no quepan cómodamente en
memoria; la utilidad `digest` en un solo paso no asigna búferes adicionales
más allá del slice de entrada.

## Notas sobre canales laterales {#side-channel-notes}

- **Seguridad temporal.** La implementación de referencia no tiene bifurcaciones
  sobre los bytes de entrada: el bucle de rondas tiene un número fijo de iteraciones,
  y ninguna consulta a tablas está indexada por datos secretos (todas son operaciones de bits y
  accesos con índice fijo a H[] / K[]).

- **Extensión de longitud.** SHA-256 y SHA-512 son hashes de Merkle-Damgård
  y, por tanto, vulnerables a ataques de extensión de longitud si se usan
  directamente como un MAC con clave (`hash(key || message)`). Esto NO es un
  defecto del hash — es un error de protocolo. Para autenticación,
  usa siempre [`core.mac.hmac`](/es/docs/stdlib/mac),
  que está diseñado para resistir la extensión de longitud.

- **Resistencia a colisiones.** SHA-256 sigue siendo criptográficamente
  resistente a colisiones; los ataques públicos de preimagen y segunda preimagen
  siguen fuera de alcance. SHA-1 está obsoleto para firmas, pero
  permanece disponible en `core.hash.legacy.sha1` para protocolos
  que lo exijan (Git SHA-1, HMAC-SHA1 heredado en TOTP, etc.).

## Relación con otros módulos {#relation-to-other-modules}

- [`core.mac.hmac`](/es/docs/stdlib/mac) usa SHA-2
  como función de compresión.
- [`core.security.kdf.hkdf`](/es/docs/stdlib/security/kdf) se apoya en
  HMAC-SHA-{256, 384, 512}.
- [`core.net.tls`](/es/docs/stdlib/net/tls/) usa SHA-256/SHA-384 en
  la derivación de claves de TLS 1.3 y en el hash de transcripción.

## Organización de archivos {#file-layout}

| Archivo | Rol |
|---|---|
| `core/hash/legacy/sha1.vr` | SHA-1 (solo legado) |
| `core/hash/crypto/sha256.vr` | SHA-256 |
| `core/hash/crypto/sha384.vr` | SHA-384 (comparte núcleo con sha512) |
| `core/hash/crypto/sha512.vr` | SHA-512 (expone `compress_block`) |
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — suma de comprobación **no criptográfica** |

## `crc32` — suma de comprobación no criptográfica {#crc32-non-cryptographic-checksum}

Empaquetada junto a la familia SHA-2 porque es un resumen orientado a
bytes, pero **no es un hash criptográfico** — los adversarios pueden
reproducir trivialmente cualquier suma de comprobación objetivo. Usa SHA-256 o HMAC cuando
la comprobación de integridad deba ser resistente a manipulaciones.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// en un solo paso
let digest: UInt32 = crc32(b"hello world");

// streaming
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Polinomio estándar IEEE 802.3 / RFC 1952 (gzip) 0xEDB88320 con
entrada reflejada, salida reflejada, pre-XOR `0xFFFFFFFF` y XOR
final `0xFFFFFFFF`. Coincide con `crc32` de zlib, la CLI `crc32`,
`binascii.crc32` de Python y `crc32fast.hash` de Rust.

## `crc32c` — polinomio Castagnoli {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Polinomio reflejado `0x82F63B78` (Castagnoli). Mejores propiedades de
detección de errores que CRC-32/IEEE en cargas útiles de 27..127 bits
(Koopman & Chakravarty 2004). Usado por SCTP (RFC 4960 §6.8),
resumen de datos iSCSI (RFC 7143 §10.4.3), sistemas de archivos ext4/btrfs/f2fs/XFS
y sumas de comprobación de objetos de Google Cloud Storage. Las instrucciones de hardware SSE4.2 /
ARMv8 CRC32C pueden acelerar ~10× tras un intrínseco posterior.

## `xxhash` — hash rápido no criptográfico XXH64 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

XXH64 de Yann Collet. El campeón de velocidad no criptográfico: ~3 GB/s en
Verum puro (acumulador paralelo de 4 carriles para entradas ≥ 32 bytes;
semilla + PRIME64_5 para entradas más pequeñas; avalancha final de 3 rondas).
La salida en streaming siempre coincide con la de un solo paso — la ruta `update` /
`finalize` almacena en búfer las colas de forma idéntica.

Usado por la integridad de archivos blob de Facebook RocksDB, sumas de comprobación
de contenido del formato de tramas LZ4, hashing de columnas analíticas de ClickHouse,
rax de Redis y Ceph. **No** es criptográfico — las entradas adversarias colisionan
trivialmente.

## `murmur3` — MurmurHash3 (32 bits + 128 bits) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Compatible a nivel de protocolo con
Murmur3Partitioner de Cassandra, `Hashing.murmur3_*` de Guava, particionado de
Apache Spark, Apache Commons Codec y `fastmurmur3` de Rust. Dos
variantes — 32 bits para tablas hash y 128 bits (variante x64) cuando
importan las colisiones de cumpleaños a gran escala.

La misma advertencia de «no criptográfico» que XXH64 — solo claves de partición,
huellas de BloomFilter y huellas de deduplicación. Usa SHA-256
o HMAC frente a pares no confiables.

## Referencias {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Estándar de Hash Seguro
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — SHA-2 informativo
- [Vectores de prueba NIST CAVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
