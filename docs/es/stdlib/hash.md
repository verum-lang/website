---
sidebar_position: 6
title: "hash — resúmenes, agrupados por garantía"
description: "checksum / fast / crypto / legacy. Los cuatro no son intercambiables, y la línea mount indica en cuál confía."
status: partial
status_detail: "Las implementaciones en Verum puro de los submódulos checksum, fast, crypto y legacy están cubiertas bajo el intérprete en core-tests/hash/{checksum,fast,legacy,crypto} con vectores de respuesta conocida para IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE y BLAKE3; la paridad AOT nativa en consumidores de arreglos fijos sigue en seguimiento."
locale: "es"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/es/docs/stdlib/hash"
---

# `core.hash` — funciones hash, agrupadas por la garantía que ofrecen {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Anillo 1.5 (`byte-primitive`) — Resúmenes de bytes en Verum puro sin dependencias de plataforma ni llamadas al sistema**

Una función hash se elige por la propiedad que necesita, y las cuatro
propiedades siguientes **no** son intercambiables. `core.hash` se divide por
garantía —no por familia de algoritmos ni por época— para que la línea `mount` en un
sitio de llamada indique en qué confía el llamador, y una sustitución insegura
sea visible en la revisión de código sin abrir la implementación.

## Cómo elegir una familia hash {#choosing-a-hash-family}

| Submódulo | Garantía | Usar para | No usar nunca para |
|---|---|---|---|
| `core.hash.checksum` | Detecta corrupción accidental | Integridad en transmisión y almacenamiento frente al ruido | Cualquier cosa que toque un adversario |
| `core.hash.fast` | Rápido, bien distribuido, no criptográfico | Tablas hash, bocetos, particionado, claves de caché | Direccionamiento por contenido, deduplicación, firmas |
| `core.hash.crypto` | Resistente a colisiones y preimagen | Compromisos, firmas, esquemas de claves, direccionamiento por contenido | — |
| `core.hash.legacy` | Criptográfico por diseño, roto en la práctica | Solo cuando un protocolo de transmisión exige el resumen exacto | Cualquier propiedad de seguridad |
| [`core.mac`](/es/docs/stdlib/mac) | Autenticación de mensajes con clave | Verificación de autenticidad e integridad con una clave secreta (HMAC, Poly1305, SipHash) | Direccionamiento por contenido sin clave o sumas de comprobación |

## Inicio rápido {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`, `crc32c` {#core-hash-checksum-crc32-crc32c}

Las sumas de comprobación detectan inversiones de bits, escrituras truncadas y corrupción de medios.
No ofrecen ninguna propiedad de seguridad: calcular una segunda entrada con el
mismo CRC es álgebra lineal directa. Úselas únicamente cuando el modelo de amenazas
sea el ruido accidental.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Polinomio reflejado estándar `0xEDB88320` (`POLY`) con pre-XOR
`0xFFFFFFFF` y XOR final `0xFFFFFFFF`, coincidiendo con zlib, gzip y PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// De una sola pasada
let digest: UInt32 = crc32(b"hello world");

// En flujo con lectura no destructiva (peek) y continuación
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Continuar desde un resumen previamente finalizado
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Elemento | Firma | Notas |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Polinomio reflejado IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Inicializa el estado pre-XOR `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Inicializa el estado interno sin procesar (previo al XOR final) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Absorbe bytes en el CRC en curso |
| `Crc32.peek` | `fn(&self) -> UInt32` | Devuelve el valor finalizado con XOR sin consumir el acumulador |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Devuelve el resumen final de 32 bits (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | CRC-32 de una sola pasada |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Reanuda desde un valor CRC-32 previamente finalizado |

### `crc32c` — Polinomio Castagnoli {#crc32c-castagnoli-polynomial}

Polinomio reflejado `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Ofrece una
detección de errores por distancia de Hamming más fuerte que CRC-32 IEEE en tramas
cortas; utilizado por SCTP (RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS
y sumas de comprobación de objetos en la nube.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Elemento | Firma | Notas |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Polinomio reflejado Castagnoli |
| `Crc32c.new` | `fn() -> Crc32c` | Inicializa el estado pre-XOR (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Inicializa el estado interno sin procesar (previo al XOR final) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Absorbe bytes |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Lectura no destructiva de la suma de comprobación finalizada en curso |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Finalización sin consumo |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Finalización consumiendo |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | CRC-32C de una sola pasada |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Reanuda desde un valor CRC-32C previamente finalizado |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Hashes rápidos, sin clave y no criptográficos para tablas hash, bocetos de
cardinalidad, particionado y claves de caché.

:::warning{title="Riesgo de inundación de hash"}
Como estos hashes carecen de clave y son públicos, un adversario que controle
las claves puede provocar colisiones deliberadas y degradar las búsquedas en tablas
hash a tiempo lineal. A través de fronteras no confiables, use un hash con clave mediante
[`core.mac.hmac`](/es/docs/stdlib/mac) o inicialice la semilla desde
[`core.random.secure`](/es/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Hash de 64 bits de Yann Collet que utiliza un acumulador de 4 carriles para entradas de al
menos 32 bytes y un finalizador de avalancha de 3 rondas. Las rutas en flujo y de
una sola pasada producen resúmenes idénticos.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32 bits y 128 bits x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Compatible a nivel de cable con `Murmur3Partitioner` de Cassandra, Guava y el
particionado de Apache Spark.

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128` almacena `high: UInt64` y `low: UInt64`, accesibles
mediante `high(&self) -> UInt64` y `low(&self) -> UInt64`, e implementa
`Clone`, `PartialEq`, `Eq` y `Debug`. `Crc32`, `Crc32c`, `Fnv1a32` y
`Fnv1a64` implementan `Default`, `Clone`, `PartialEq`, `Eq` y `Debug`;
`XxHash64` implementa `Default` (semilla `0`), `Clone` y `Debug`.

### `fnv` — FNV-1 y FNV-1a (32 bits y 64 bits) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Hashes Fowler–Noll–Vo sin tablas con estado mínimo, adecuados para claves
cortas. Prefiera FNV-1a (XOR y luego multiplicación) sobre FNV-1 salvo que un
formato de cable exija específicamente FNV-1.

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| Elemento | Firma | Notas |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | Constantes `UInt32` (`0x811C9DC5`, `0x01000193`) | Base y primo estándar de FNV de 32 bits |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | Constantes `UInt64` (`0xCBF29CE484222325`, `0x100000001B3`) | Base y primo estándar de FNV de 64 bits |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | FNV-1 / FNV-1a de 32 bits en una pasada |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | FNV-1 / FNV-1a de 64 bits en una pasada |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Calculadores FNV-1a en flujo |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Criptográficamente roto en resistencia a colisiones"}
La resistencia a colisiones de SHA-1 está rota en la práctica (incluidas
colisiones de prefijo elegido). Nunca use `core.hash.legacy.sha1` para firmas
digitales, certificados, compromisos o deduplicación por contenido. Úselo
únicamente donde un protocolo de cable externo exija bytes SHA-1 (como el apretón
de manos `Sec-WebSocket-Accept` de WebSocket según RFC 6455 o la interoperabilidad
con objetos Git heredados).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Elemento | Firma | Notas |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | Tamaño de resumen de 160 bits |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | Tamaño de bloque de 512 bits |
| `Sha1.new` | `fn() -> Sha1` | Crea un nuevo estado en flujo (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Clona el estado a mitad de flujo para compartir prefijo |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Absorbe bytes de entrada |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Consume el estado y devuelve un resumen de 20 bytes |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | SHA-1 de una sola pasada |

## `core.hash.crypto` — los resúmenes resistentes a colisiones {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Alcance de verificación por backend"}
Bajo el intérprete VBC, `core-tests/hash/{checksum,fast,legacy,crypto}`
verifican CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 y BLAKE3 (sin clave, árbol de
múltiples fragmentos, MAC con clave, KDF y XOF) frente a vectores de referencia.

Esto no establece una certificación CAVP completa ni paridad AOT nativa en
todos los consumidores; los consumidores nativos de arreglos fijos conservan
[límites de almacenamiento y flujo de control](/es/docs/architecture/codegen#storage-of-array-call-results).
Valide cada algoritmo y backend de destino por separado.
:::

Tres familias de hash resistentes a colisiones se distribuyen en Verum puro usando
aritmética entera sin ramificaciones y sin dependencias externas en C:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Predeterminado
  para TLS 1.3, firmas y resúmenes de cable estándar.
- **SHA-3 y SHAKE** (`sha3`) — Esponja Keccak-f[1600] según FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Utilizado por
  esquemas poscuánticos (ML-KEM, ML-DSA, SLH-DSA) y cargas de trabajo XOF.
- **BLAKE3** (`blake3`) — Hash rápido estructurado en árbol con modos sin clave,
  MAC con clave, KDF con vinculación de contexto y XOF.

| Algoritmo | Bloque / tasa | Salida | Uso típico |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | HKDF predeterminado de TLS 1.3, firmas, IDs de entrada Rekor |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Hash interno de Ed25519, HKDF-SHA512 |
| SHA3-256 | 136 B (tasa) | 32 B | Resumen de esponja FIPS 202, esquemas de claves poscuánticos |
| SHA3-512 | 72 B (tasa) | 64 B | Resumen de esponja ancho FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (tasa) | Arbitraria (XOF) | Expansión de matrices y semillas de ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B / arbitraria (XOF) | Direccionamiento por contenido, compromisos Merkle, flujo rápido |

### Superficie de API SHA-2 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Estado en flujo
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// fork copia palabras de encadenamiento, conteo de bytes y bloque parcial para compartir prefijo
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// De una sola pasada
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Módulo | Constantes | Métodos en flujo | De una pasada / auxiliares |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, función libre `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, función libre `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, función libre `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` reutiliza los auxiliares internos `compress_words_buf` y
`compress_words_slice` de `core.hash.crypto.sha512` con los valores iniciales de
FIPS 180-4 §5.3.4 y trunca la salida a 48 bytes.

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### Vectores de prueba estándar de SHA-2 {#standard-sha-2-test-vectors}

Salidas esperadas de referencia de FIPS 180-4 para autocomprobación (no constituyen
afirmación de certificación CAVP completa en todos los backends):

| Entrada | Salida SHA-256 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

---

## SHA-3 y SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implementa la esponja Keccak-f[1600] en Verum puro
para resúmenes de longitud fija (`Sha3_256`, `Sha3_512`) y funciones de
salida extensible (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Resúmenes de longitud fija en una pasada (arreglo o List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// SHA3-256 en flujo
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Salida extensible (XOF) mediante SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// XOF de una sola pasada
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Tipo / Función | API | Notas |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Tasa `SHA3_256_RATE` (136 B), salida `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | Misma superficie con salida `[Byte; 64]` | Tasa `SHA3_512_RATE` (72 B), salida `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Tasas `SHAKE128_RATE` (168 B) y `SHAKE256_RATE` (136 B) |
| Abreviaturas libres | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Envoltorios a nivel de módulo sobre `.digest` y `.xof` |

Llamar a `update` o `update_byte` sobre una instancia de `Shake128` o `Shake256`
después de haber comenzado a exprimir (`squeeze`) provoca un pánico.

---

## BLAKE3 {#blake3}

BLAKE3 proporciona una única primitiva de compresión estructurada en árbol de 7 rondas
que admite tres modos separados por dominio (resumen sin clave, MAC con clave y
KDF con vinculación de contexto) además de salida XOF de longitud arbitraria.

### Elegir BLAKE3 frente a SHA-2 {#choosing-blake3-vs-sha-2}

| Propiedad | BLAKE3 | SHA-2 |
|---|---|---|
| Compresión estructurada en árbol | Sí | No |
| Modo MAC con clave nativo | Sí (`blake3_keyed`) | Requiere envoltorio HMAC |
| KDF con vinculación de contexto nativo | Sí (`blake3_derive_key`) | Requiere envoltorio HKDF |
| Salida extensible (XOF) | Sí (`finalize_xof`) | No |
| Suites de cifrado FIPS 180-4 / TLS 1.3 | No | Sí |

### Superficie de API {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hash sin clave en una pasada
let h: [Byte; 32] = blake3(b"hello world");

// Hash con clave (modo MAC)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF con vinculación de contexto
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// En flujo
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — salida de longitud arbitraria en un slice o en un List<Byte> recién asignado
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Modo | Constructor | Separación de dominio | Caso de uso |
|---|---|---|---|
| Resumen sin clave | `Blake3.new()` | IV predeterminado | Direccionamiento por contenido, árboles Merkle, resumen genérico |
| MAC con clave | `Blake3.new_keyed(key: &[Byte; 32])` | Bandera `KEYED_HASH` | Etiquetas autenticadas |
| Derivación de claves | `Blake3.new_derive_key(context: &Text)` | Banderas `DERIVE_KEY_*` | Subclaves independientes por cadena de contexto |

Constantes: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. La función de compresión de bajo nivel también se expone como
`compress_reference`.

### Implementación {#backend-dispatch}

`core.hash.crypto.blake3` ejecuta una única implementación secuencial en Verum puro
sobre fragmentos de 1024 bytes y fusiones de padres equilibradas usando
aritmética `UInt32` en tiempo constante. Se ejecuta el mismo código en Verum puro
tanto bajo el intérprete VBC como en el backend nativo AOT sin dependencias de
bibliotecas externas en C o SIMD.

### Notas sobre canales laterales {#side-channel-notes}

- **Verificación de etiquetas MAC:** al usar `blake3_keyed` como MAC, compare
  siempre las etiquetas con
  [`core.subtle.constant_time.constant_time_eq`](/es/docs/stdlib/subtle),
  nunca con `==`.
- **Extensión de longitud:** SHA-256 y SHA-512 son hashes Merkle–Damgård
  y son vulnerables a extensión de longitud si se usan incorrectamente como
  `hash(key || msg)`. Use siempre [`core.mac.hmac`](/es/docs/stdlib/mac)
  para la autenticación SHA-2 con clave. (SHA-3, SHAKE y BLAKE3 son inmunes
  a la extensión de longitud por construcción.)

## Estado y estructura de archivos {#status-file-layout}

| Archivo | Estado | Rol |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — suma de comprobación CRC-32 / IEEE 802.3 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — suma de comprobación CRC-32C / Castagnoli (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 y FNV-1a (32 y 64 bits, una pasada y en flujo) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32 bits y 128 bits x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — hash rápido no criptográfico XXH64 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, comparte `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, expone `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (sin clave, con clave, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (únicamente compatibilidad de cable heredada) |

## Véase también {#see-also}

- [`core.mac`](/es/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} con clave y Poly1305
- [`core.subtle`](/es/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` y borrado volátil
- [`core.security.kdf`](/es/docs/stdlib/security/kdf) — derivación de claves HKDF, PBKDF2 y Argon2id
- [`core.random`](/es/docs/stdlib/random) — generadores CSPRNG y PRNG con semilla
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) y [especificación de BLAKE3](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
