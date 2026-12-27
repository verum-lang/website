---
sidebar_position: 7
title: ecc — criptografía de curva elíptica
description: Firmas Ed25519, ECDH X25519, ECDSA/ECDH NIST P-256, ECVRF (RFC 9381) y firmas de umbral amigables con emparejamientos BLS12-381.
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementaciones en Verum puro de Ed25519, NIST P-256, X25519, ECVRF y BLS12-381. Las suites de conformidad en core-tests/security/ecc/* siguen sin verificar en el inventario; X25519 reproduce los vectores de RFC 7748 bajo el intérprete y BLS12-381 se ejecuta de forma nativa en Nivel 1 AOT."
locale: "es"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/es/docs/stdlib/security/ecc"
---

# `core.security.ecc` — criptografía de curva elíptica {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5 (`byte-primitive`) — Firmas de curva elíptica, intercambio de claves, VRF y emparejamientos en Verum puro**

:::info{title="Implementaciones de curvas en Verum puro"}

`core.security.ecc` incluye implementaciones en Verum puro de **Ed25519** (RFC 8032),
**NIST P-256** (FIPS 186-5), **ECVRF** (RFC 9381) y **BLS12-381** (firmas,
emparejamientos y agregación de umbral según el borrador-05 del IETF), además de
**X25519** (RFC 7748) respaldado por el intrínseco de VBC registrado
`verum.x25519.scalar_mult`, sin capas intermedias en C/C++ ni intrínsecos sin
registrar. La descompresión de
puntos, el emparejamiento Ate óptimo, el emparejamiento múltiple y la
bilinealidad de BLS12-381 en Verum puro se ejecutan de forma nativa en Nivel 1
AOT sin libc fuera de la ABI documentada del sistema operativo.

:::

El módulo declara cinco interfaces de curva.

| Primitiva | Curva | Caso de uso |
|---|---|---|
| **`ed25519`** | Edwards25519 | Esquema de firma moderno predeterminado — SSH, Signal, WireGuard, certificados modernos TLS 1.3, JWT EdDSA. Compacto (32 B pk / 64 B firma), rápido, determinista. |
| **`x25519`** | Curve25519 (Montgomery) | Primitiva ECDH predeterminada — intercambio de claves TLS 1.3 / QUIC, flujos triple-DH estilo X3DH. Se combina con `pq.ml_kem` para el híbrido postcuántico `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | Despliegues validados por FIPS, JWS ES256, suites ECDSA de TLS. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Función aleatoria verificable — elección de líder, sorteo (*sortition*), lotería, NSEC5. Reutiliza el par de claves Ed25519. |
| **`bls12_381`** | BLS12-381 (amigable con emparejamientos) | Firmas de umbral + multifirma + firmas agregadas, backend de emparejamientos ZK (Halo2 / KZG10). Adoptada por Eth2 PoS, Drand, Filecoin, Zcash Sapling, certificados compactos de Algorand y Chia. |

## Inicio rápido {#quick-start}

Deriva una clave pública Ed25519 a partir de una semilla de 32 bytes, firma un mensaje de forma determinista según RFC 8032 y verifica que cualquier manipulación falle la autenticación:

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519` implementa la firma determinista Ed25519 y la
verificación estricta según RFC 8032 §5.1.7 en Verum puro sobre GF(2^255 − 19).
Es la opción moderna de firma predeterminada para SSH, JWT (`EdDSA`), COSE,
certificados X.509 y firma de publicaciones.

### Superficie de la API {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| Elemento | Signatura | Notas |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | Extrae 32 bytes de `core.random.secure` |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | Derivación determinista de clave pública (`SHA-512(seed)`, ajuste, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | Entradas por slice validadas para longitud exacta de semilla de 32 bytes |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | Firma determinista según RFC 8032 §5.1.6 (sin RNG en tiempo de firma) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | Firma basada en slices que devuelve un arreglo fijo o `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | Verificación estricta según RFC 8032 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | Verificación estricta basada en slices |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | Produce la disposición de interoperabilidad de 64 bytes `seed \|\| public_key` |

### Semántica de validación estricta {#strict-validation-semantics}

`verify` y `verify_slices` rechazan codificaciones no canónicas y puntos de
orden pequeño antes de comprobar la ecuación de firma:

- Un escalar `S >= L` devuelve `Ed25519Error.Malformed`.
- Una clave pública comprimida o codificación de `R` no canónica, o cualquier
  clave pública / `R` de orden pequeño, devuelve `Ed25519Error.Malformed`.
- Una discrepancia de firma devuelve el error ciego al valor
  `Ed25519Error.VerificationFailed` (sin exponer detalles internos).

### Ejemplo rápido — firma y verificación Ed25519 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256` implementa NIST P-256 (`secp256r1`) en Verum puro con
aritmética de Montgomery CIOS 8×32 bits, suma proyectiva completa de
Renes–Costello–Batina, firma ECDSA determinista según RFC 6979, firma ECDSA no
determinista, acuerdo de claves ECDH y conversión ASN.1 DER `ECDSA-Sig-Value`
para interoperabilidad con X.509 / TLS / Sigstore.

### Superficie de la API {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B comprimida o 65 B sin comprimir SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // ancho fijo r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| Categoría | Métodos en `P256` / `P256PublicKey` | Notas |
|---|---|---|
| Generación e importación de claves | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | Valida escalares privados en `[1, n - 1]` y rechaza puntos SEC 1 fuera de la curva o identidad; `public_key` emite 65 bytes SEC 1 sin comprimir (`0x04 \|\| x \|\| y`) |
| Acuerdo de claves ECDH | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | Devuelve la coordenada `x` compartida en *big-endian* de 32 bytes; pásela por HKDF antes del uso simétrico |
| ECDSA determinista (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | Deriva el nonce `k` de forma determinista mediante HMAC-SHA-256 DRBG (eliminando la recuperación de clave por reutilización de nonce) |
| ECDSA aleatorizado | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | Extrae un nonce `k` nuevo del CSPRNG por firma |
| Verificación ECDSA | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | Comprobaciones estrictas de rango según FIPS 186-5 §6.4.2 (`r, s` en `[1, n - 1]`) y `VerificationFailed` ciego al valor |
| Interoperabilidad ASN.1 DER | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | Convierte entre `r \|\| s` de ancho fijo y DER estricto `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) |

### Ejemplo rápido — ECDSA P-256, codificación DER y ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // ECDSA determinista RFC 6979 + ida y vuelta DER para X.509 / TLS
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // Acuerdo de claves ECDH
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### ¿Qué es ECDH y por qué lo necesitamos? {#what-is-ecdh-and-why-do-we-need-it}

Dos partes desean acordar un secreto compartido sin enviarlo nunca
por la red. Solución clásica: [intercambio de claves
Diffie–Hellman](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice:                               Bob:
    a  ← random                        b  ← random
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Ambos terminan con S = g^(ab)
```

Un atacante que observa la red ve `A` y `B` pero, para derivar `S`,
necesita calcular `a` a partir de `g^a` (el **problema del logaritmo discreto**,
considerado difícil).

La construcción Diffie-Hellman funciona en cualquier grupo donde el logaritmo
discreto sea difícil. **Diffie-Hellman de curva elíptica** (ECDH) utiliza un grupo
de puntos sobre una curva elíptica en lugar de enteros módulo un primo —
claves más pequeñas para el mismo nivel de seguridad (32 bytes frente a ~400 bytes).

### ¿Por qué Curve25519? {#why-curve25519}

Daniel J. Bernstein diseñó Curve25519 en 2005 con una serie de decisiones brillantes
que la convierten hoy en la curva ECC más ampliamente desplegada:

1. **Ecuación:** `y^2 = x^3 + 486662 x^2 + x` sobre el cuerpo primo
   `2^255 - 19` (de ahí «25519»).
2. **Forma de Montgomery + escalera de Montgomery** — la estructura algorítmica
   dominante se ejecuta de forma natural en tiempo constante y sin ramificaciones. No
   se necesitan cuidados especiales para evitar canales laterales de temporización.
3. **Todos los escalares son válidos** — no hace falta comprobar que un escalar
   aleatorio de 32 bytes caiga en el rango válido. Basta con ajustarlo (*clamp*) y usarlo.
4. **Sin ataques de subgrupo de orden primo** — los puntos de subgrupo pequeño son
   exactamente los «puntos de orden bajo» que se asignan al secreto compartido
   todo ceros, el cual RFC 8446 / RFC 7748 recomiendan rechazar (lo que
   nuestra biblioteca hace automáticamente).
5. **Rápida en software.** ~50–100× más rápida que P-256 o P-384
   sin aceleración por hardware. Ideal para móviles y sistemas embebidos.

Adopción: predeterminada en TLS 1.3 (RFC 8446), QUIC (RFC 9001), SSH, Signal,
WireGuard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi —
prácticamente todo protocolo de seguridad moderno.

### Contexto postcuántico {#post-quantum-context}

ECDH clásico cae ante el algoritmo de Shor en un ordenador cuántico.
La solución híbrida postcuántica actual en TLS 1.3 / QUIC es el intercambio de claves
**combinado** `X25519MLKEM768` (Chrome 131+, ~36 % de HTTPS en Cloudflare,
Apple iMessage): ejecutar X25519 Y ML-KEM-768 simultáneamente y luego
pasar ambos secretos compartidos juntos por una KDF. El intercambio es seguro si
CUALQUIERA de los dos es seguro — una doble protección tanto frente a rupturas clásicas
de ML-KEM como frente a rupturas cuánticas de ECDH.

Una construcción híbrida necesita tanto multiplicación escalar X25519 como encapsulación de claves
ML-KEM. Verum declara ambas interfaces por separado. [Referencia de ML-KEM](/es/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Tipos
    X25519SecretKey,        // [Byte; 32] — escalar ajustado
    X25519PublicKey,        // [Byte; 32] — coordenada u
    X25519SharedSecret,     // [Byte; 32] — resultado de DH
    X25519Error,
    // Tamaños
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — punto base de RFC 7748 (u=9)
    // Operaciones
    X25519,                 // tipo de espacio de nombres
};

public type X25519Error is
    | AllZeroOutput         // el par remoto envió un punto de orden bajo (¡ataque!)
    | BackendNotReady;      // falta el backend intrínseco (error de compilación)

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

Los tres tipos de 32 bytes son alias de tipo semánticos de `[Byte; 32]` que
distinguen con claridad claves secretas, claves públicas y secretos compartidos
en las firmas de API.

## Inicio rápido — intercambio ECDH completo {#quick-start-full-ecdh-exchange}

### Configuración de ambos extremos {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice (en local)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (en local)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Intercambio en red: Alice envía alice_pk a Bob, Bob envía bob_pk a Alice ---

// Alice calcula el secreto compartido
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob calcula el secreto compartido
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Uso del secreto compartido — siempre mediante HKDF {#using-the-shared-secret-always-via-hkdf}

El secreto compartido sin procesar **no** es seguro para usarlo directamente como clave
AEAD. Páselo siempre por HKDF para obtener claves de sesión distribuidas
uniformemente:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... derivar mac_key, nonce_iv de forma similar ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Esta es la forma básica de la cadena «early secret» → «handshake
secret» → «master secret» de TLS 1.3.

### Vectores de prueba deterministas {#deterministic-test-vectors}

Para pruebas reproducibles, proporcione directamente un escalar ajustado:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes aplica el ajuste (clamping) automáticamente
```

Este es el escalar `alice` de RFC 7748 §6.1; combínelo con el escalar de Bob
de la misma RFC para realizar pruebas deterministas de ida y vuelta.

---

## Detalles del algoritmo — para profesionales {#algorithm-details-for-professionals}

### Ajuste escalar (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 exige que los escalares cumplan:

```
scalar[0]  &= 248     // limpiar los 3 bits inferiores
scalar[31] &= 127     // limpiar el bit superior
scalar[31] |=  64     // activar el segundo bit más alto
```

Efectos:

1. El bit superior es fijo → el número de iteraciones de la escalera de Montgomery
   es constante con independencia del escalar secreto. Crucial para el tiempo
   constante.
2. Limpiar los 3 bits inferiores garantiza que el escalar sea múltiplo del
   cofactor (8) → elimina cualquier contribución de la componente de torsión de orden
   pequeño.
3. Activar el bit 254 garantiza escalares ≥ 2^254 → bloquea una clase de
   ataques sobre escalares débiles.

Nuestros métodos `secret_key_from_bytes` y `generate_secret_key` aplican este
ajuste automáticamente. Los invocadores nunca ven un escalar sin ajustar.

### Escalera de Montgomery (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

La multiplicación escalar `k * P` sobre una curva de Montgomery utiliza la
**escalera de Montgomery**:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

En la práctica, las implementaciones usan un **intercambio condicional** (`cswap`)
para unificar ambas ramas en una única ruta de código en tiempo constante. Esto
es lo que hace a Curve25519 famosamente fácil de implementar de forma segura.

La API de X25519 delega la multiplicación escalar en Curve25519 a
`verum.x25519.scalar_mult`, que está registrada en el registro de intrínsecos
de VBC y respalda tanto la derivación de clave pública como ECDH.

### Punto base {#base-point}

El punto base de RFC 7748 es `u = 9`. Calcular `public_key(sk)` ejecuta
la escalera sobre el punto base:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # en representación de Montgomery
```

`BASE_POINT` se expone públicamente como `[Byte; 32]` (representación *little-endian*
de 9) para cualquiera que necesite calcular `sk * G`
explícitamente — p. ej., verificar por lotes múltiples claves públicas.

### Rechazo de salidas todo ceros {#all-zero-output-rejection}

Cuando el par remoto envía un «punto de orden bajo» (uno de los 12 puntos de
orden pequeño en Curve25519), el secreto compartido `sk * peer_pk` es
**el punto todo ceros**. Esto puede ocurrir:

- **Accidentalmente** — implementaciones defectuosas que generan claves basura.
- **Maliciosamente** — en ciertos escenarios de ataque sobre negociaciones TLS,
  un `all-zero shared secret` permite al atacante forzar las claves de sesión
  a un valor conocido.

RFC 8446 §7.4.2 y RFC 7748 §6.1 exigen rechazar los secretos compartidos
todo ceros. `diffie_hellman` de Verum lo hace automáticamente
y devuelve `Result.Err(X25519Error.AllZeroOutput)`. Los invocadores deben tratar
este error como un fallo fatal de la negociación.

### Tamaños y conversiones {#sizes-and-conversions}

Los tres tipos son `[Byte; 32]` en la transmisión:

- **Clave secreta**: escalar ajustado, bytes en *little-endian*. Nunca
  revelar.
- **Clave pública**: coordenada u (Montgomery-X) de `sk * G`. Segura para
  enviar en claro.
- **Secreto compartido**: coordenada u de `sk * peer_pk`. Pasar por
  HKDF antes de usar.

### Propiedad contributiva — por qué importa `AllZeroOutput` {#contributory-property-why-allzerooutput-matters}

RFC 7748 especifica que `X25519(k, u)` **es** la coordenada u de
`k * u`. NO especifica si esto debe rechazarse para
valores u «degenerados». La RFC denomina esta elección
«contributiva» frente a «no contributiva»:

- **Contributiva** (lo que hacen TLS 1.3 / QUIC): rechazar la salida
  todo ceros. Exige que ambas partes contribuyan de forma no trivial al
  secreto.
- **No contributiva** (lo que hace Signal): aceptar la salida todo
  ceros y derivar claves posteriores a partir de ella. Esto permite que un participante
  decida unilateralmente el secreto compartido.

Por defecto usamos el modo contributivo porque es lo que TLS 1.3 necesita. Si
necesita el modo no contributivo (Signal, algunas variantes de X3DH), capture
`AllZeroOutput` y continúe.

---

## Consideraciones de seguridad {#security-considerations}

`X25519.generate_secret_key()` rellena un arreglo fijo desde el sistema operativo.
Ambos constructores de clave secreta de X25519 limpian los tres bits inferiores del primer
byte, limpian el bit alto del último byte y activan su segundo bit más alto.
`X25519.diffie_hellman` comprueba los 32 bytes tras la multiplicación escalar y
devuelve `X25519Error.AllZeroOutput` ante un resultado todo ceros.

### Qué debe gestionar usted {#what-you-must-handle}

- **Almacenamiento de claves secretas.** Los escalares ajustados de 32 bytes son tan sensibles
  como las claves a largo plazo. Almacénelos en un almacén de claves seguro; ponga a cero la memoria al
  liberar (consulte [`core.subtle`](/es/docs/stdlib/subtle) para `core.subtle.zeroize.secure_zero`).
- **KDF posterior.** Nunca use el `X25519SharedSecret` sin procesar como una clave
  AEAD. Páselo por HKDF con una sal y un contexto `info` específicos del protocolo
  (consulte [`kdf`](/es/docs/stdlib/security/kdf)).
- **Prevención de repeticiones (*replay*).** ECDH por sí solo no evita repeticiones. Combínelo
  con un nonce o número de secuencia.
- **Autenticación.** ECDH efímero-efímero ofrece confidencialidad directa perfecta
  PERO ninguna autenticación. Combínelo con firmas
  (Ed25519 o ML-DSA) si necesita saber que está hablando con el par correcto.

### Ataque de punto de orden bajo en detalle {#low-order-point-attack-in-detail}

Si el par remoto envía:

- El punto identidad (`u = 0`),
- La coordenada `y` de un punto de 2-, 4- u 8-torsión, o
- Una de las 9 coordenadas u específicas de «orden pequeño» enumeradas en
  [Curve25519](https://cr.yp.to/ecdh.html),

entonces `sk * peer_pk` siempre equivale a la identidad, independientemente de su
clave secreta. Eso significa que el secreto compartido es idéntico para todos los
participantes — el atacante sabe cuál es.

Nuestro `diffie_hellman` calcula el resultado, lo comprueba frente al
patrón todo ceros y devuelve `AllZeroOutput` para que la negociación
falle de forma segura.

### DH sin autenticar — la mitad faltante {#unauthenticated-dh-the-missing-half}

X25519 proporciona **confidencialidad** (el atacante no puede conocer el
secreto compartido) pero NO **autenticación** (el atacante podría hacerse pasar
por el par remoto mediante un ataque de intermediario). Los protocolos reales emparejan
ECDH con:

- **Claves efímeras firmadas por certificado** (TLS 1.3 con
  `CertificateVerify`).
- **Claves de identidad precompartidas** (Signal, Noise).
- **TOFU / verificación de huella** (known-hosts de SSH).

La primitiva `X25519` por sí sola es una capa dentro de una pila de autenticación
mayor. No la use sin protección adicional salvo que ambos extremos ya dispongan de un
canal autenticado.

---

## Vectores de prueba — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Estos valores proceden de RFC 7748 y ofrecen los resultados esperados para la multiplicación
escalar. La operación de ajuste (*clamping*) disponible puede ejercitarse por separado.

---

## Estructura de archivos {#file-layout}

| Archivo | Rol |
|---|---|
| `core/security/ecc/ed25519.vr`   | Firmas Ed25519 en Verum puro (RFC 8032) |
| `core/security/ecc/p256.vr`      | ECDH y ECDSA NIST P-256 en Verum puro (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | ECDH Curve25519 / X25519 por escalera de Montgomery (RFC 7748) |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI en Verum puro según RFC 9381 |
| `core/security/ecc/bls12_381.vr` | Operaciones de grupo BLS12-381, emparejamiento Ate óptimo, firmas IETF y umbral en Verum puro |

## Módulos relacionados {#related-modules}

- [`core.security.pq.ml_kem`](/es/docs/stdlib/security/pq) — emparéjelo con
  X25519 para el híbrido PQ `X25519MLKEM768`.
- [`core.security.kdf.hkdf`](/es/docs/stdlib/security/kdf) — procese siempre
  el secreto compartido posteriormente mediante HKDF.
- [`core.subtle`](/es/docs/stdlib/subtle) — `core.subtle.zeroize.secure_zero`
  para limpiar la memoria de escalares; `core.subtle.constant_time.constant_time_eq` si compara
  claves públicas.
- [`core.net.tls`](/es/docs/stdlib/net/tls/) — consume X25519 en el
  `key_share` de la negociación TLS 1.3.

## Referencias {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — `key_share` de TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [The fiat-crypto project](https://github.com/mit-plv/fiat-crypto) — investigación sobre síntesis de aritmética de cuerpos verificada
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Recomendaciones para criptografía basada en logaritmo discreto

---

## ECVRF — Función aleatoria verificable (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

Una VRF es una función pseudoaleatoria «verificable»: el poseedor de la clave secreta
produce una salida única para cualquier entrada más una *prueba* de
corrección; cualquiera con la clave pública puede verificar la prueba. La
salida es infalsificable y pseudoaleatoria incluso respecto a la
clave pública.

### Dónde se usan las VRFs {#where-vrfs-are-used}

* **Elección justa de líder** — proponente de bloque seleccionado mediante VRF sobre
  una semilla de ronda. El liderazgo es verificable pero impredecible por
  adelantado.
* **Sorteo (*sortition*)** en comités ponderados por participación (*stake*) (Algorand, drand).
* **Anti-enumeración en DNS** — NSEC5 usa VRF para ocultar el conjunto de
  existencia de registros de zona.
* **Lotería / distribución de VRF-NFT** — aleatoriedad en cadena demostrablemente
  justa.

### Suite de cifrado {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — grupo Edwards25519
+ hash SHA-512 + *hash-to-curve* mediante probar e incrementar (*try-and-increment*). Es la suite de cifrado ECVRF estándar proporcionada por `core.security.ecc.vrf`.

### Tamaños de transmisión {#wire-sizes}

| Objeto | Tamaño |
|--------|--------|
| Clave secreta (= semilla Ed25519) | 32 B |
| Clave pública | 32 B |
| Prueba π (Γ‖c‖s = 32+16+32) | 80 B |
| Salida β (SHA-512 de la codificación canónica de Γ) | 64 B |

### Reutilización de claves con Ed25519 {#key-reuse-with-ed25519}

La clave secreta de 32 bytes **es** la semilla Ed25519 bit a bit; la clave pública de 32 bytes
**es** la clave pública Ed25519 bit a bit. La separación de dominio
proviene de la etiqueta de suite ECVRF (`0x03`) antepuesta en cada hash
interno, de modo que una sola clave de cuenta sirve para ambos protocolos sin
falsificación entre protocolos (RFC 9381 §3 respalda este uso dual).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Probar — determinista; mismo (sk, alpha) → mismo (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — pseudoaleatorio)

// Verificar — rechazo en modo estricto (s ≥ L, Γ fuera de curva, pk de orden bajo)
// se manifiesta como VrfError tipado.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Extracción numérica en [0, modulus) — sin sesgo mediante rechazo.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Determinismo {#determinism}

Al igual que la firma Ed25519, `prove` de ECVRF es **totalmente determinista**. Sin
aleatoriedad fresca en el momento de generar la prueba. El nonce determinista se deriva
de `sk` y `alpha` mediante SHA-512 (RFC 9381 §5.4.2.2).

### Referencias {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* Historial del borrador IRTF CFRG — `draft-irtf-cfrg-vrf-15` (convertido en RFC 9381 limpio de erratas).

---

## BLS12-381 — firmas de umbral amigables con emparejamientos {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 es la curva elíptica amigable con emparejamientos adoptada por
protocolos modernos que necesitan firmas cortas además de
composición de umbral y agregada: Eth2 PoS, Drand, Filecoin,
Zcash Sapling/Orchard, certificados compactos de Algorand y Chia.

### Resumen de la curva {#curve-summary}

* Cuerpo primo 𝔽_p con p ≈ 2³⁸¹ (~128 bits de seguridad clásica).
* G1: subgrupo de orden primo de E(𝔽_p) de orden r ≈ 2²⁵⁵.
  Punto comprimido: **48 B**.
* G2: subgrupo de orden primo de E'(𝔽_p²) del mismo orden r.
  Punto comprimido: **96 B**.
* GT: raíces r-ésimas de la unidad en 𝔽_p¹². Destino del emparejamiento. **576 B** (12 × 48 B).
* Emparejamiento e: G1 × G2 → GT (Ate óptimo, bucle de Miller de ~64 bits).

### Dos suites de cifrado {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // pubkey G1 (48 B), firma G2 (96 B) — predeterminado de Eth2 / Drand
    | MinSig;   // pubkey G2 (96 B), firma G1 (48 B) — Filecoin StorageMarket
```

El borrador del IETF fija ambas. `MinPk` es canónica para BFT de validadores con umbral y
multifirma (todas las cadenas modernas con conjuntos de validadores la usan).
`MinSig` es canónica donde predominan las firmas individuales.

Mezclar suites dentro de una agregación lanza `BlsError.AggregateMismatch`
en tiempo de ejecución — la regla fundamental que previene la mayoría de los
errores BLS en producción.

### Superficie de la API {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// Generación de claves.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Firmar + verificar.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Multifirma (todos firman el mismo m). Se requiere PoP primero.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Verificación agregada (cada firmante tiene su propio mensaje).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` implementa `Display`, `Debug`, `PartialEq` y `Eq`, lo que permite aserciones directas de igualdad (`==` / `!=`) y diagnósticos formateados en todas las ocho variantes de error.

### Umbral (Shamir t de n) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// Combinar ≥ t participaciones en una firma completa bajo la clave pública de grupo.
// Interpolación de Lagrange en 𝔽_r sobre IDs de participación distintos.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Hash a curva {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` y `G2Point.hash_to_curve(msg, dst)`
implementan RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256. Las etiquetas DST están
fijadas por `BlsCipherSuite.dst()` según el borrador del IETF §4.2.3.

### Implementación en Verum puro {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` es una implementación completa **100 % en Verum
puro** sin FFI, sin capas intermedias en C/C++ y sin intrínsecos sin registrar:

- **Aritmética de cuerpos y torre**: aritmética de Montgomery CIOS de extremidades de 32 bits sobre `UInt64` (12 extremidades para `F_p`, 8 extremidades para `F_r`) y la torre completa de extensiones `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Leyes de grupo y comprobaciones de subgrupo**: fórmulas proyectivas completas de suma en `E_1` / `E_2`, comprobaciones rápidas de pertenencia a los subgrupos `G1` / `G2` y hash a curva SSWU según RFC 9380 con mapas de 11-isogenia / 3-isogenia y limpieza de cofactor.
- **Emparejamientos y firmas**: emparejamiento Ate óptimo (`pairing`) y multiemparejamiento (`multi_pairing`) con exponenciación final óptima, firma y verificación BLS según el borrador-05 del IETF, pruebas de posesión (`prove_possession` / `verify_possession`), agregación de firmas y claves públicas, y reconstrucción por umbral Shamir `t` de `n` (`threshold_combine`).
- **Ejecución nativa en Nivel 1 AOT**: la descompresión de puntos (`G1Point.from_compressed` / `G2Point.from_compressed`), el emparejamiento Ate óptimo, el multiemparejamiento y la bilinealidad se ejecutan de forma nativa tanto en Nivel 1 AOT como en Nivel 0, sin libc fuera de la ABI documentada del sistema operativo.

### Referencias {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — Firmas BLS del IETF
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — Fijación de parámetros de BLS12-381
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Hashing a curvas elípticas
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — truco contra claves fraudulentas (*anti-rogue-key*)
