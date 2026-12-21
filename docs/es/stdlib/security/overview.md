---
sidebar_position: 1
title: "security — visión general"
description: "Primitivas de seguridad de Verum — criptografía, etiquetas de clasificación en tiempo de ejecución, regiones, capacidades, identidad y secretos. Biblioteca estándar unificada de nivel industrial."
locale: "es"
canonicalId: "stdlib/security/overview"
canonicalSha256: "3caaa60273ceff8b"
slug: "/es/docs/stdlib/security/overview"
---

# `core.security` — visión general {#core-security-overview}

El subárbol `core.security` es la capa de seguridad consolidada de Verum.
Incluye etiquetas de clasificación en tiempo de ejecución y comparaciones explícitas de flujo;
las aplicaciones deciden cómo aplicar dichas comparaciones. No existen pilas criptográficas paralelas
ni envoltorios FFI de atajo — la capa debajo de TLS, QUIC, SPIFFE,
los tokens gRPC y los tokens AEAD a nivel de aplicación es el **mismo código**.

## Principios de diseño {#design-principles}

### 1. Capa horizontal única, cero duplicación {#1-single-horizontal-layer-zero-duplication}

La decisión arquitectónica rectora: las primitivas criptográficas viven una sola vez, en
`core.security`, y son consumidas por cada protocolo. Cuando un paquete QUIC
necesita AEAD, llama al mismo `aead.chacha20_poly1305` que
usa la capa de registro de TLS 1.3, y al mismo que la propia aplicación
puede usar para sellar una cookie.

Si se encuentra queriendo envolver una biblioteca criptográfica diferente para
«solo este caso de uso», es un error. Abra una incidencia.

### 2. Claves y nonces con tipos de refinamiento {#2-refinement-typed-keys-and-nonces}

Todos los tipos de clave y nonce son arreglos de bytes de tamaño fijo. `AesKey128` es
`[Byte; 16]`, `AesKey256` es `[Byte; 32]`, `ChaChaKey` es `[Byte; 32]`,
y todo nonce AEAD es `[Byte; 12]` (convención RFC 8446 / RFC 9001).
Las claves o nonces de tamaño incorrecto son un **error de tipos**, no una condición en tiempo de
ejecución. Los errores de reutilización de nonce que acechan a las APIs de cifrado en otros
ecosistemas se vuelven estructuralmente más difíciles de escribir.

### 3. Tiempo constante por construcción — con aceleración por hardware para rendimiento {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Cada primitiva en esta capa es de tiempo constante a nivel de
algoritmo. Las implementaciones de referencia utilizan:

- ninguna ramificación dependiente de datos sobre datos secretos;
- ningún acceso a memoria indexado por bytes secretos (con la excepción señalada
  de AES, que utiliza búsquedas en S-box — consulte
  [`cipher`](/es/docs/stdlib/security/cipher#side-channels));
- iteraciones de conteo fijo;
- comparaciones en tiempo constante mediante
  [`core.subtle.constant_time.constant_time_eq`](/es/docs/stdlib/subtle).

Para el rendimiento en producción, cada ruta crítica tiene un punto de sustitución
`@cfg(feature = "crypto-accel")` que se vincula a
primitivas de hardware (AES-NI, VAES-512, SHA-NI, PCLMULQDQ, ARMv8
Crypto Extensions). El código de referencia permanece disponible y se
prueba diferencialmente contra la ruta acelerada mediante pruebas de
propiedades en `vcs/specs/L1-core/security/`.

### 4. Orientada a producción, alineada con estándares {#4-production-first-standards-aligned}

Los estándares de algoritmos definen el comportamiento esperado y los vectores de prueba.
Cumplir con esos vectores en Verum requiere una ejecución exitosa de la
API y el backend específicos; consulte el [estado en tiempo de ejecución](#runtime-status) para conocer las
limitaciones conocidas.

- FIPS 180-4 (familia SHA-2)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA poscuánticos)
- RFC 2104 (HMAC), 4231 (vectores de prueba HMAC)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — Función Aleatoria Verificable)
- IETF draft-irtf-cfrg-bls-signature (firmas BLS12-381 + agregación por umbral)
- IETF draft-irtf-cfrg-pairing-friendly-curves (fijación de parámetros BLS12-381)
- Especificación BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Especificación Halo2 (Zcash Foundation, basada en Bowe / Grigg / Hopwood 2019)
- Ben-Sasson et al. STARK + FRI (2018)

## Mapa de módulos {#module-map}

El siguiente árbol corresponde exactamente a `core/security/` — cada nombre de archivo
está enlazado a una página de documentación dedicada.

```
# Los resúmenes (digests), MACs, entropía y primitivas de tiempo constante NO están aquí:
# son cómputo sobre bytes, dependen únicamente de `core` y viven
# debajo de este módulo para que un filtro de Bloom pueda obtener un hash sin
# depender de la pila criptográfica.
#
#   core/hash/    — checksum / rápido / cripto / legado  (ver: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                       (ver: stdlib/mac)
#   core/random/  — seguro frente a determinista         (ver: stdlib/random)
#   core/subtle/  — comparación en tiempo constante, puesta a cero (ver: stdlib/subtle)
#
# Lo que queda abajo es lo que genuinamente razona sobre confianza.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — cifrador de bloques AES-128 / AES-256
│   └── chacha20.vr     — cifrador de flujo ChaCha20
├── aead/
│   ├── aes_gcm.vr      — AEAD AES-128-GCM / AES-256-GCM
│   └── chacha20_poly1305.vr — AEAD ChaCha20-Poly1305
├── ecc/
│   ├── ed25519.vr      — firmas Ed25519 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — ECDH Curve25519 (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — curva de emparejamiento BLS12-381, firmas de umbral + agregadas
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 conjuntos de parámetros
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (estilo Plonk sobre BLS12-381)
│   │   ├── circuit.vr  —   DSL de circuitos (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   SRS universal + ceremonia
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (seguro contra PQ, configuración transparente)
│       ├── air.vr      —   DSL de AIR (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — análisis sintáctico de URI SPIFFE
│   ├── svid.vr         — tipos X.509-SVID + JWT-SVID
│   └── workload_api.vr — cliente SPIRE
├── secrets/
│   ├── core_protocol.vr — abstracción de backends de secretos
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — etiquetas de clasificación en tiempo de ejecución
└── regions.vr          — aislamiento basado en regiones
```

## Mapa de documentación {#documentation-map}

### Primitivas criptográficas {#cryptographic-primitives}

- [**`kdf`**](/es/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/es/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/es/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/es/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (emparejamiento + firmas de umbral)
- [**`pq`**](/es/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ poscuánticos
- [**`zk`**](/es/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) y STARK + FRI (seguro contra PQ)

### Debajo de este módulo — primitivas de bytes, no política de seguridad {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/es/docs/stdlib/hash) — resúmenes agrupados por garantía: checksum / rápido / cripto / legado
- [**`core.mac`**](/es/docs/stdlib/mac) — familia HMAC-SHA + Poly1305
- [**`core.random`**](/es/docs/stdlib/random) — seguro (CSPRNG) frente a determinista (reproducible)
- [**`core.subtle`**](/es/docs/stdlib/subtle) — comparación en tiempo constante, puesta a cero

### Identidad, secretos, política {#identity-secrets-policy}

- [**`spiffe`**](/es/docs/stdlib/security/spiffe) — identidad de cargas de trabajo (SPIFFE/SPIRE)
- [**`secrets`**](/es/docs/stdlib/security/secrets) — backends de secretos en la nube / Vault
- [**`labels`**](/es/docs/stdlib/security/labels) — etiquetas en tiempo de ejecución y comparaciones de flujo
- [**`regions`**](/es/docs/stdlib/security/regions) — aislamiento basado en regiones
- [**`capabilities`**](/es/docs/stdlib/security/capabilities) — restricciones de capacidades y limitaciones de anotaciones

## Cobertura de conjuntos de cifrado TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Esta matriz es la justificación concreta de la afirmación de «capa horizontal
única». Cada conjunto de cifrado TLS 1.3 que negocia QUIC
es implementable únicamente con módulos de este subárbol.

| Conjunto de cifrado | Hash | KDF | AEAD | KEX |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/es/docs/stdlib/hash) | [`hkdf_sha256`](/es/docs/stdlib/security/kdf) | [`aes_gcm-128`](/es/docs/stdlib/security/aead) | [`x25519`](/es/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/es/docs/stdlib/hash) | [`hkdf_sha384`](/es/docs/stdlib/security/kdf) | [`aes_gcm-256`](/es/docs/stdlib/security/aead) | [`x25519`](/es/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/es/docs/stdlib/hash) | [`hkdf_sha256`](/es/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/es/docs/stdlib/security/aead) | [`x25519`](/es/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (híbrido PQ) | — | — | — | [`x25519`](/es/docs/stdlib/security/ecc) + [`ml_kem-768`](/es/docs/stdlib/security/pq) |

:::caution{title="Qué afirma esta matriz y qué no"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` y `STARK` están
implementados en Verum puro sin capas intermedias en C ni intrínsecos sin
registrar. La conformidad de protocolo de extremo a extremo sigue requiriendo
validación independiente por algoritmo y nivel de ejecución; consulte la tabla
siguiente para el estado actual por primitiva y nivel.

:::

## Modelo de amenazas y lo que la capa NO cubre {#threat-model-and-what-the-layer-does-not-cover}

- **Compromiso del punto final (*endpoint*).** Si el proceso ha sido comprometido,
  nada de lo que haga esta biblioteca impide el robo de claves. Use almacenes de claves
  respaldados por hardware para claves de alto valor (KMS de plataforma, HSM mediante
  [`secrets`](/es/docs/stdlib/security/secrets)).

- **Canales laterales físicos.** El análisis de potencia, las emanaciones
  electromagnéticas y los ataques acústicos están fuera de alcance. Si necesita
  resistencia frente a ellos, ejecute sus secretos dentro de un TEE (Intel
  SGX / TDX, AMD SEV-SNP, ARM CCA). La disciplina de tiempo constante de la biblioteca
  protege únicamente contra canales laterales *de temporización*.

- **Rupturas criptoanalíticas.** Cuando una primitiva se rompe, la
  mitigación de la biblioteca consiste en señalar su obsolescencia mediante una advertencia
  en tiempo de compilación en la siguiente versión y ofrecer una ruta de migración.
  Los protocolos posteriores con configuraciones públicas (negociación de conjuntos de
  cifrado TLS 1.3) eliminan la primitiva rota de sus valores predeterminados,
  dejándola disponible bajo una bandera explícita de inclusión voluntaria (*opt-in*).

- **Uso indebido de claves de un solo uso.** La seguridad de Poly1305 depende de que la
  clave MAC se utilice **exactamente una vez**. La construcción
  [`aead`](/es/docs/stdlib/security/aead) deriva una clave Poly1305 fresca
  a partir de ChaCha20 para cada mensaje — siga el mismo
  patrón si está construyendo un esquema a medida.

- **RNG débil.** Toda la aleatoriedad en esta biblioteca proviene del
  CSPRNG de la plataforma (`getrandom(2)`, `arc4random_buf`,
  `BCryptGenRandom`). NO suministre sus propios bytes «aleatorios»
  a menos que procedan de un CSPRNG auditado.

## Relación con otra documentación de Verum {#relationship-to-other-verum-docs}

- **[guides/security](/es/docs/guides/security)** — la guía de alto nivel
  para profesionales: qué previene Verum por construcción y
  qué requiere disciplina del programador.
- **[language/cbgr](/es/docs/language/cbgr)** — seguridad de memoria.
- **[verification/contracts](/es/docs/verification/contracts)** —
  contratos formales sobre funciones criptográficas (refinamiento de tiempo constante,
  invariantes de no reutilización de nonce en curso).
- **[stdlib/net](/es/docs/stdlib/net)** — la capa de registro TLS 1.3,
  QUIC y HTTP/3 consumen las primitivas aquí definidas.

## Estado en tiempo de ejecución {#runtime-status}

| Primitiva | Estado | Notas |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | ⚠️ Parcial | La finalización de SHA-256 en el intérprete falla al indexar un resultado de bytes big-endian inferido. La ejecución nativa de resúmenes también presenta limitaciones de representación de arreglos. Cada algoritmo y backend necesita validación por separado; consulte las [limitaciones de hash en tiempo de ejecución](/es/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-1 (legado) | ⚠️ Solo intérprete | Misma forma y el mismo fallo: `abc` produce `a9993e36…` bajo el intérprete y `0x0` dentro de `Sha1.update` bajo AOT. |
| BLAKE3 | ⚠️ Solo intérprete | Misma forma y el mismo fallo: `abc` produce `6437b3ac…` bajo el intérprete y `0x0` dentro de `Blake3.update` bajo AOT. |
| HMAC-SHA-{256,384,512} | ⚠️ Parcial | HMAC-SHA-256 finaliza los estados afectados de SHA-256. Esta dependencia impide afirmar un soporte general en el intérprete; la ejecución nativa también tiene limitaciones de acceso a arreglos. Consulte [HMAC](/es/docs/stdlib/mac#hmac) para conocer el alcance. |
| HKDF-SHA-{256,384,512} | ⚠️ Parcial | HKDF-SHA-256 depende de HMAC-SHA-256 y del finalizador afectado de SHA-256. Una derivación exitosa requiere comprobaciones de ejecución separadas para cada variante y backend; consulte [HKDF](/es/docs/stdlib/security/kdf). |
| AES-128 (cifrador de bloques) | ✅ Producción | Referencia + gancho AES-NI / ARMv8. Verificado contra el vector FIPS-197 C.1 en AMBOS niveles, byte a byte: clave `2b7e151628aed2a6abf7158809cf4f3c`, texto plano `3243f6a8885a308d313198a2e0370734`, texto cifrado `3925841d02dc09fbdc118597196a0b32`. Comprobado contra el vector publicado y no contra «ya no falla» — un cifrador de bloques resuelto pero incorrecto produce una etiqueta cero y nunca falla. |
| AES-256 (cifrador de bloques) | ✅ Producción | Verificado contra el vector FIPS-197 C.3 en AMBOS niveles, byte a byte: clave `000102…1f`, texto plano `00112233445566778899aabbccddeeff`, texto cifrado `8ea2b7ca516745bfeafc49904b496089`. Medido por separado de AES-128 — la planificación de claves de 60 palabras tiene su propia ruta de código y el vector de 128 bits no responde por ella. |
| AES-GCM | ⚠️ Solo intérprete | La ruta de IV de 12 bytes usada por TLS/QUIC tiene un control de intérprete con un texto cifrado de 4 bytes y una etiqueta de 16 bytes. El control AOT registrado completa `Aes128Gcm.new`, pero falla en `gcm_encrypt_common` al leer la subclave GHASH mediante `h: &[Byte; 16]`, una referencia a un campo de bytes empaquetado. |
| ChaCha20 | ⚠️ Solo intérprete | RFC 8439. Correcto bajo el intérprete — `chacha20_xor` sobre 8 bytes cero devuelve 8 bytes de flujo de clave distintos de cero — y el binario AOT falla en `0x7a385155bee7079f`. Esa dirección es el propio flujo de clave usado como puntero: `chacha20_block` DEVUELVE un `[Byte; 64]` empaquetado, e indexarlo alcanza el mismo clasificador de contenedores en tiempo de ejecución descrito en los resúmenes. Comprobado tanto mediante la función de bloque de bajo nivel como mediante la API `chacha20_xor`, que fallan en la dirección idéntica. |
| Poly1305 | ⚠️ Solo intérprete | 5 × extremidades de 26 bits. Correcto bajo el intérprete — `poly1305_mac` devuelve una etiqueta de 16 bytes totalmente distinta de cero — y el binario AOT falla en `0x0` dentro de `Poly1305.update`, con la misma forma que los resúmenes: un campo de búfer `[Byte; N]` leído a través del clasificador de contenedores en tiempo de ejecución. Comprobado. |
| ChaCha20-Poly1305 AEAD | ⚠️ Solo intérprete | RFC 8439. Correcto bajo el intérprete: un texto plano de 4 bytes produce un texto cifrado de 4 bytes y una etiqueta de 16 bytes totalmente distinta de cero. El binario AOT falla en `0x0` dentro de `chacha20_block` — ambas mitades de esta construcción están afectadas por sí solas (véanse las dos filas anteriores), y muere primero en la mitad del cifrador. Comprobado. |
| X25519 | Intérprete | La derivación de clave pública y el acuerdo de claves reproducen los vectores RFC 7748 desde código fuente y bytecode serializado. La operación escalar nativa implementa la escalera de Montgomery. Una compilación nativa de los métodos públicos puede detenerse durante la reducción (*lowering*) de arreglos fijos. |
| ML-KEM | ✅ Verum puro | FIPS 203 ML-KEM-512 / 768 / 1024 implementado en Verum puro (`core/security/pq/ml_kem.vr`) sobre SHA-3 / SHAKE con aritmética NTT y desencapsulación con rechazo implícito. |
| ML-DSA | ✅ Verum puro | FIPS 204 ML-DSA-44 / 65 / 87 implementado en Verum puro (`core/security/pq/ml_dsa.vr`) con firma protegida (*hedged*) y verificación. |
| SLH-DSA (SPHINCS+) | ✅ Verum puro | FIPS 205 con los 12 conjuntos de parámetros (SHA-2 y SHAKE, `s`/`f`) implementados en Verum puro (`core/security/pq/sphincs_plus.vr`) con *treehash* iterativo. |
| BLS12-381 | ✅ Verum puro | Aritmética de Montgomery CIOS de extremidades de 32 bits, torre `F_{p^2} -> F_{p^6} -> F_{p^12}`, descompresión de puntos, emparejamiento Ate óptimo, emparejamiento múltiple, bilinealidad, hash a curva SSWU según RFC 9380, firmas del borrador-05 del IETF, agregación y combinación por umbral Shamir (`core/security/ecc/bls12_381.vr`); se ejecuta de forma nativa en Nivel 1 AOT y Nivel 0 sin libc fuera de la ABI documentada del sistema operativo. |
| Halo2 + KZG10 y STARK + FRI | ✅ Verum puro | Motor Plonkish + KZG10 en Verum puro sobre BLS12-381 (`core/security/zk/halo2/engine.vr`) y motor STARK + FRI sobre cuerpos Goldilocks/BabyBear/Mersenne31/personalizados (`core/security/zk/stark/engine.vr`). |
| Ed25519 | ✅ Verum puro | Firmas RFC 8032 en `core/security/ecc/ed25519.vr` (compartido con ECVRF). |
| P-256 (ECDSA + ECDHE) | ✅ Verum puro | Aritmética de curva NIST P-256 FIPS 186-4, ECDH y ECDSA en `core/security/ecc/p256.vr`. |
| RSA-PSS (solo verificación) | ⚠️ Parcial | Cadenas de certificados heredadas |
| AES-GCM-SIV | ⚠️ Parcial | Resistente al uso indebido de nonce |

## Citas {#citations}

Al citar esta biblioteca en un artículo o informe de auditoría, utilice:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Las implementaciones se alinean con:

- NIST FIPS 180-4 (Estándar de Hash Seguro)
- NIST FIPS 197 (Estándar de Cifrado Avanzado)
- NIST FIPS 203 (Encapsulación de Claves Basada en Retículos Modulares)
- NIST FIPS 204 (Firma Digital Basada en Retículos Modulares)
- NIST SP 800-38D (Modo Galois/Contador)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
