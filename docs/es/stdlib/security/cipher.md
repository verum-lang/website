---
sidebar_position: 5
title: cipher — AES + ChaCha20
description: Primitivas de cifrado por bloques (AES) y cifrado en flujo (ChaCha20). Utilizadas internamente por las construcciones AEAD; rara vez se usan de forma directa.
locale: "es"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "a4d2d9c38557dbd6"
slug: "/es/docs/stdlib/security/cipher"
---

# `core.security.cipher` — cifrados simétricos {#core-security-cipher-symmetric-ciphers}

## Dos cifrados, ambos usados a través de AEAD {#two-ciphers-both-used-through-aead}

Verum incluye dos cifrados simétricos, cada uno de una *familia* distinta:

- **AES** — un *cifrado por bloques*. Cifra un bloque de tamaño fijo
  (16 bytes) a la vez. Los cifrados por bloques se convierten en esquemas de cifrado útiles
  solo cuando se envuelven en un *modo* (CTR, GCM, CBC, ECB, …).
- **ChaCha20** — un *cifrado en flujo*. Produce un flujo de claves que se combina con
  XOR sobre el texto plano. Cifra de forma natural cualquier longitud; sin bloques, sin
  relleno (*padding*).

En código Verum de producción casi nunca los usará directamente —
utilizará la capa [`aead`](/es/docs/stdlib/security/aead), que
empareja cada cifrado con un autenticador y proporciona la API completa de
sellado y apertura que necesitan TLS 1.3 y QUIC.

Este módulo existe porque:

1. Las construcciones AEAD necesitan un núcleo de cifrado limpio, aislado y auditable.
   Separar el cifrado de la autenticación hace más clara la
   traza de auditoría.
2. Algunos protocolos usan legítimamente cifrados sin procesar — p. ej., la **protección de
   cabecera** de QUIC utiliza AES-ECB (bloque único, sin modo) para
   enmascarar números de paquete. Eso se construye directamente a partir de `aes.vr`,
   omitiendo la capa AEAD.
3. En raras ocasiones, una aplicación requiere un uso personalizado de XOR con flujo de claves
   (p. ej., protocolos personalizados basados en flujo).

Si desea cifrar datos de aplicación, **omita esta página y use
[`aead`](/es/docs/stdlib/security/aead).**

## ¿Qué cifrado hay debajo? {#which-cipher-underneath}

La elección solo aparece en la capa AEAD:

| AEAD | Cifrado subyacente | Ideal en |
|---|---|---|
| AES-128-GCM | AES-128 | x86_64 con AES-NI, ARMv8 con AES Crypto Ext |
| AES-256-GCM | AES-256 | lo mismo — mayor margen de seguridad |
| ChaCha20-Poly1305 | ChaCha20 | equipos sin hardware AES (móviles, embebidos, CPUs antiguas) |

Recomendación para producción:

- Prefiera **AES-128-GCM** cuando el AES por hardware esté disponible en toda
  su flota.
- Prefiera **ChaCha20-Poly1305** cuando despliegue en hardware heterogéneo,
  dispositivos móviles o cuando desee un comportamiento en tiempo constante
  predecible en software puro.
- **AES-256-GCM** — úselo cuando necesite un margen de seguridad de 256 bits
  (datos de larga duración, modelo de amenazas paranoico). Ligeramente más lento, mismo
  soporte de hardware.

La mayoría de los navegadores prefieren ChaCha20-Poly1305 en móviles y AES-GCM en
escritorio. TLS 1.3 permite al servidor negociar en función de las preferencias del
cliente.

---

## AES — `core.security.cipher.aes` {#aes}

### ¿Qué es AES? {#what-is-aes}

AES (Advanced Encryption Standard) es el cifrado simétrico más ampliamente
desplegado del mundo. NIST FIPS 197, 2001. Tamaño de bloque de 128 bits,
tamaños de clave de 128/192/256 bits. Verum admite 128 y 256 — AES-192 se
omite intencionadamente porque ningún protocolo moderno lo negocia.

AES por sí solo no es un esquema de cifrado — es una permutación
pseudoaleatoria (PRP). Se le entrega un bloque de 16 bytes + una clave y devuelve
un bloque cifrado de 16 bytes. Para cifrar datos más largos se combina
con un **modo de operación** — CTR para AEAD, CBC para sistemas heredados,
ECB únicamente para usos especializados muy poco frecuentes (protección de cabecera en QUIC).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Constantes fijas
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — número de rondas
    AES128_NK,                   // 4  — longitud de clave en palabras u32
    AES128_RK_WORDS,             // 44 — total de palabras u32 de claves de ronda

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Claves tipadas y estado de claves de ronda
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Operaciones
    aes128_encrypt_block,
    aes256_encrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Conceptos — claves de ronda, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES procesa cada bloque de 16 bytes mediante:

1. Una **adición inicial de clave** (XOR del bloque con la clave de ronda 0).
2. Un número de **rondas completas** (9 para AES-128, 13 para AES-256),
   cada una compuesta por:
   - **SubBytes** — sustituye cada byte mediante la S-box fija de 256
     entradas.
   - **ShiftRows** — rota las posiciones de los bytes en la matriz de estado.
   - **MixColumns** — multiplica cada columna por un polinomio fijo
     en GF(2^8). Difunde cada byte a través de una columna.
   - **AddRoundKey** — XOR con la siguiente clave de ronda.
3. Una **ronda final** idéntica a la ronda completa pero sin
   MixColumns.

La secuencia de claves de ronda (44 `UInt32` para AES-128, 60 para
AES-256) se expande una sola vez a partir de la clave de cifrado mediante `RoundKeys*.expand`.
Almacenarlas permite que `encrypt_block` omita la rederivación — se invoca
millones de veces en cada negociación TLS.

### Ejemplo rápido — cifrar un bloque {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Apéndice C.1 — el vector de prueba canónico de AES-128.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### ¿Por qué no hay función de descifrado? {#why-no-decrypt-function}

Por una buena razón. Los modos AEAD que admite esta biblioteca (GCM) están
**basados en modo contador** — nunca necesitan `aes_decrypt_block`
porque el descifrado ejecuta el mismo flujo de claves CTR combinado con XOR sobre el
texto cifrado. Todo AEAD moderno funciona así; las rondas de descifrado de AES
(InvSubBytes / InvShiftRows / InvMixColumns) son una reliquia del modo CBC,
el cual no distribuimos.

Si necesita descifrado AES (para CBC heredado), abra un *issue* — es
una extensión de unas 100 líneas, pero declinamos incluirla por defecto porque
orienta a los usuarios a alejarse de CBC en favor de AEAD.

### ¿Por qué no hay AES-192? {#why-no-aes-192}

AES-192 ofrece una seguridad intermedia entre AES-128 y AES-256 a costa de
un tamaño de clave incómodo (24 bytes) que resulta costoso en hardware y
poco habitual en protocolos. TLS 1.3 no negocia AES-192; QUIC tampoco;
nadie lo solicita. Excluirlo mantiene más reducida la superficie de auditoría.

### Análisis en profundidad del algoritmo — para profesionales {#algorithm-deep-dive-for-professionals}

#### Expansión de clave (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Para AES-128 (Nk = 4, Nr = 10, total `Nk × (Nr+1) = 44` palabras u32):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Para AES-256 (Nk = 8, Nr = 14, total `4 * 15 = 60` palabras) el bucle
también realiza `if i mod Nk == 4: temp = SubWord(temp)` para cumplir con la
especificación — esta operación SubWord adicional cada 4 palabras compensa la planificación
de claves más larga.

`RoundKeys*.expand` de Verum es una traducción directa.

#### Función de ronda (FIPS 197 §5.1) {#round-function-fips-197-5-1}

Verum combina **SubBytes + ShiftRows** en una sola lectura indexada de
S-box (las posiciones desplazadas se conocen en tiempo de emisión de código,
por lo que leemos directamente el desplazamiento correcto).

**MixColumns** se codifica como multiplicación por el polinomio
`{03}x^3 + {01}x^2 + {01}x + {02}` en GF(2^8). La función auxiliar `xtime`
implementa la multiplicación por `{02}` (desplazamiento a la izquierda con XOR
condicional del polinomio de reducción `{1b}`); `xtime(x) ^ x` da `{03}x`.
La transformación completa de columna solo necesita, por tanto, XOR y unas cuantas
llamadas a xtime por byte.

#### Aritmética de cuerpos {#field-arithmetic}

Los elementos de GF(2^8) se representan como `Byte` (entero de 8 bits sin signo). El
polinomio de reducción para AES es `x^8 + x^4 + x^3 + x + 1` (= 0x11b
como valor de 9 bits, que `xtime` aplica implícitamente). Toda la aritmética
se basa en XOR excepto la reducción condicional, que carece de
ramificaciones mediante la máscara del bit más significativo (MSB).

### Canales laterales {#side-channels}

El AES de referencia de Verum utiliza la S-box estándar de 256 bytes. **Esto es
susceptible a ataques por temporización de caché en hardware compartido** — un atacante
colocado en la misma CPU física puede observar qué líneas de caché de la S-box
se accedieron en cada cifrado y recuperar bytes de la clave
estadísticamente.

Para producción, habilite `@cfg(feature = "crypto-accel")` — esto
sustituye `aes{128,256}_encrypt_block` y `RoundKeys*.expand`
por primitivas de hardware:

- **Intel AES-NI** — `aesenc`, `aesdec`, `aeskeygenassist`. En tiempo constante
  de forma nativa; rendimiento de ciclo único en CPUs modernas.
- **Intel VAES (AVX-512)** — AES paralelo de 4 vías; ~4× más rápido que
  AES-NI escalar para operaciones masivas.
- **Extensiones criptográficas AES de ARMv8** — `aese`, `aesd`, `aesmc`, `aesimc`
  — garantías equivalentes en Apple Silicon moderno, Neoverse, etc.

Todas ellas se ejecutan en tiempo constante por diseño de hardware. La
implementación de referencia se conserva como la implementación «dorada» canónica
frente a la cual se prueban diferencialmente las rutas aceleradas mediante
pruebas basadas en propiedades en `vcs/specs/L1-core/security/run/`.

### Rendimiento {#performance}

| Plataforma | Referencia (Verum puro) | Acelerado |
|---|---|---|
| x86_64 Zen 4 + AES-NI | ~80 MiB/s | ~8 GiB/s |
| x86_64 Zen 4 + VAES-512 | ~80 MiB/s | ~20 GiB/s |
| ARMv8 Neoverse N1 + AES Ext | ~50 MiB/s | ~6 GiB/s |
| ARMv8 Apple M2 Ext | ~60 MiB/s | ~10 GiB/s |

Para operaciones de bloque único (protección de cabecera en QUIC, 8–12 bloques
por paquete), incluso la implementación de referencia es adecuada — la sobrecarga es
despreciable. Para procesamiento masivo (AEAD cifrando megabytes), la ruta acelerada
es obligatoria en rutas críticas.

### Vectores de prueba — FIPS 197 Apéndice C {#test-vectors-fips-197-appendix-c}

Las comprobaciones puntuales pasan de forma exacta byte a byte. Consulte `vcs/specs/L1-core/security/aes_gcm.vr`
para pruebas de superficie y las ejecuciones dirigidas por KAT en `run/`.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### ¿Qué es ChaCha20? {#what-is-chacha20}

ChaCha20 es un cifrado en flujo de Daniel J. Bernstein, estandarizado
en [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439).
Características clave:

- Clave de 256 bits, nonce de 96 bits (variante IETF), contador de 32 bits.
- Produce un bloque de flujo de claves de 64 bytes por (clave, contador, nonce).
- Cifrado = texto plano XOR flujo de claves. El descifrado es idéntico.
- **Naturalmente en tiempo constante en software.** Sin tablas, sin
  ramificaciones dependientes de datos. Solo ADD / XOR / ROT sobre palabras de 32 bits.

Opción preferida para:

- Plataformas sin hardware AES (la mayoría de los móviles, algunos embebidos, x86
  antiguos).
- Situaciones donde importa un comportamiento predecible en tiempo constante.
- La suite de cifrado `TLS_CHACHA20_POLY1305_SHA256` de TLS 1.3.

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### Ejemplo rápido — flujo de claves sin procesar {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Ejemplo rápido — cifrar un mensaje {#quick-example-encrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn encrypt(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let mut ct = List.with_capacity(pt.len());
    chacha20_xor(key, 1, nonce, pt, &mut ct);   // counter=1 según RFC 8439
    ct
}

// el descifrado es idéntico — XOR es su propio inverso
let pt_again = encrypt(&key, &nonce, &ct);
```

### Valor inicial del contador {#counter-starting-value}

- El contador **0** se reserva para derivar la clave Poly1305 de un solo
  uso en el AEAD ChaCha20-Poly1305.
- El contador **1** es donde comienza el cifrado del cuerpo.

Si utiliza ChaCha20 sin procesar fuera del AEAD, empiece en
counter=0 si necesita el flujo de claves completo; empiece en counter=1 si
sigue las convenciones de RFC 8439 para interoperabilidad.

### Algoritmo — para profesionales {#algorithm-for-professionals}

#### La matriz de estado (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 opera sobre una matriz 4×4 de `UInt32`:

```
row 0:  c   c   c   c       constantes "expand 32-byte k" en little-endian
row 1:  k0  k1  k2  k3      palabras de clave 0..4
row 2:  k4  k5  k6  k7      palabras de clave 4..8
row 3:  n0  n1  n2  n3      n0 = contador, n1..n3 = nonce
```

#### Ronda de cuarto (*quarter-round*) {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Una ronda aplica el *quarter-round* a:

- Cuatro cuartetos de columna: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Cuatro cuartetos diagonales: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

En total 20 rondas (= 10 de columna + 10 diagonales). Tras las rondas, se suma
de nuevo el estado inicial y se serializa en *little-endian* → 64 bytes.

#### Evolución del contador y del nonce {#counter-and-nonce-evolution}

Por cada bloque, se incrementa `counter` en 1 (con desbordamiento modular; un despliegue que
alcance 2^32 bloques con el mismo nonce rompe el protocolo). El
nonce permanece fijo durante todo el mensaje.

### Rendimiento {#performance-1}

| Plataforma | Referencia (Verum puro) | Acelerado |
|---|---|---|
| x86_64 AVX2 | ~300 MiB/s | ~2.5 GiB/s |
| x86_64 AVX-512 | ~300 MiB/s | ~5 GiB/s |
| ARMv8 NEON | ~250 MiB/s | ~2 GiB/s |

ChaCha20 se vectoriza de forma natural — 4 columnas caben en registros SIMD
y se procesan en paralelo. La sustitución `@cfg(feature = "crypto-accel")`
se enlaza con las implementaciones estándar SSE3 / AVX2 / AVX-512 / NEON.

### Canales laterales {#side-channels-1}

ChaCha20 es nativamente en tiempo constante en software — sin búsquedas en tablas,
sin ramificaciones sobre secretos. La implementación de referencia preserva esto.
No se necesita hardware especial; incluso las variantes vectorizadas siguen siendo
en tiempo constante.

### Vectores de prueba — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```
key   = 00010203040506070809...1f (32 bytes, ascendente)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Estructura de archivos {#file-layout}

| Archivo | Rol |
|---|---|
| `core/security/cipher/aes.vr` | Núcleo de AES-128 + AES-256 |
| `core/security/cipher/chacha20.vr` | Bloque ChaCha20 + flujo XOR |

## Módulos relacionados {#related-modules}

- [`core.security.aead.aes_gcm`](/es/docs/stdlib/security/aead#aes-gcm)
  — AES en modo GCM, con autenticación.
- [`core.security.aead.chacha20_poly1305`](/es/docs/stdlib/security/aead#chacha20-poly1305)
  — ChaCha20 emparejado con Poly1305.
- [`core.mac.poly1305`](/es/docs/stdlib/mac#poly1305)
  — el autenticador de un solo uso emparejado con ChaCha20 en el AEAD.

## Referencias {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — Especificación de ChaCha20
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — el libro de diseño de AES.
