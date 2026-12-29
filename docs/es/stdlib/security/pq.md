---
sidebar_position: 8
title: "pq — poscuántica (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM y firmas poscuánticas."
status: partial
status_detail: "Anillo 5 (dominio). Implementaciones en Verum puro de FIPS 203 ML-KEM, FIPS 204 ML-DSA y FIPS 205 SLH-DSA; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} pasan bajo el intérprete, con la paridad con AOT nativo seguida por separado."
locale: "es"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/es/docs/stdlib/security/pq"
---

# `core.security.pq` — criptografía poscuántica {#core-security-pq-post-quantum-cryptography}

**Anillo 5 (`domain`) — Encapsulación de claves y firmas poscuánticas del NIST en Verum puro**

:::info{title="Implementación en Verum puro"}

Los tres estándares poscuánticos del NIST —**ML-KEM** (FIPS 203), **ML-DSA**
(FIPS 204) y **SLH-DSA / SPHINCS+** (FIPS 205, con los 12 conjuntos de
parámetros SHA-2 y SHAKE)— están implementados directamente en Verum puro
dentro de `core/security/pq/` sobre los módulos SHA-2, SHA-3, SHAKE y CSPRNG de
Verum, sin capas intermedias en C/C++ ni intrínsecos en tiempo de ejecución sin
registrar.

:::


## Inicio rápido {#quick-start}

Ejecuta un ciclo completo determinista de generación de claves, encapsulación y desencapsulación FIPS 203 ML-KEM-768 en Verum puro:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## ¿Por qué poscuántica ahora? {#why-post-quantum-now}

La criptografía clásica de clave pública (RSA, ECDH, ECDSA) está asegurada por
la dificultad de la factorización de enteros y el logaritmo discreto.
El **algoritmo de Shor**, ejecutándose en una computadora cuántica suficientemente grande,
resuelve ambos en tiempo polinómico. No existe ninguna computadora cuántica de este tipo
hoy en día, pero:

- «Grabar ahora, descifrar después» — un adversario que grabe los apretones de manos (*handshakes*) TLS de hoy
  puede descifrarlos una vez que llegue una computadora cuántica.
  Los datos con una larga vida útil de confidencialidad (historiales médicos, secretos
  de estado) ya están en riesgo *hoy*.
- El NIST finalizó tres estándares PQ en agosto de 2024. Los navegadores y
  las principales CDNs los han desplegado en producción:
  - Chrome 131+ (predeterminado X25519MLKEM768).
  - Cloudflare (despliegue amplio en el tráfico HTTPS).
  - Apple iMessage (despliegue de PQ3).

Verum incluye los tres estándares PQ del NIST finalizados en agosto de 2024:

| Estándar | Propósito | Rol |
|---|---|---|
| **FIPS 203 — ML-KEM** (KEM de retículos modulares, antes Kyber) | Mecanismo de Encapsulación de Claves | Reemplazo / híbrido de ECDH clásico |
| **FIPS 204 — ML-DSA** (DSA de retículos modulares, antes Dilithium) | Firma Digital | Reemplazo de RSA / ECDSA clásicos |
| **FIPS 205 — SLH-DSA** (DSA sin estado basado en hash, antes SPHINCS+) | Firma Digital | Respaldo frente a rupturas de estructura algebraica de ML-DSA — la seguridad descansa únicamente en la resistencia a colisiones del hash |

## ¿Cuándo necesito criptografía PQ? {#when-do-i-need-pq-crypto}

Ahora mismo, para protocolos que requieran protección frente a «grabar ahora,
descifrar después»: componga un intercambio de claves **híbrido**
`X25519 + ML-KEM-768` usando `core.security.ecc.x25519`,
`core.security.pq.ml_kem` y `core.security.kdf.hkdf` (nota:
`core.net.tls` / `core.net.tls13` negocia actualmente `X25519` y
`Secp256r1` clásicos y aún no conecta `X25519MLKEM768` en los apretones de
manos TLS 1.3).

Híbrido significa: ejecutar X25519 Y ML-KEM-768 simultáneamente y combinar los
dos secretos compartidos mediante HKDF. Seguro siempre que CUALQUIERA de los dos esquemas se mantenga —
doble protección frente a ambos riesgos:

- Una ruptura clásica de ML-KEM (el esquema PQ es más reciente y menos estudiado).
- Una ruptura cuántica de X25519 (la amenaza a largo plazo).

Para firmas en certificados / actualizaciones de software: el ecosistema
todavía está en transición. ML-DSA está aprobado por FIPS, pero muy pocas cadenas X.509
lo usan hoy (la compresión / tamaño del certificado es un obstáculo de
despliegue). Úselo para autenticación interna servicio a servicio donde
controle ambos extremos; postérguelo para PKI pública hasta que el ecosistema de CAs se ponga al día.

## Arquitectura: Verum puro {#architecture-pure-verum}

Los tres módulos poscuánticos están implementados directamente en Verum puro sin
capas intermedias en C/C++ ni dependencias FFI externas:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 con aritmética de polinomios NTT sobre `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) y `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 con aritmética NTT, muestreo por rechazo, firma protegida (*hedged*) / determinista y firma/verificación ligada a contexto.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA en los 12 conjuntos de parámetros (SHA-2 y SHAKE, `s`/`f`) utilizando una construcción *treehash* estrictamente iterativa y sin recursión.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### ¿Qué es ML-KEM? {#what-is-ml-kem}

Un **Mecanismo de Encapsulación de Claves** (KEM) es una variante de dos mensajes del
cifrado de clave pública:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   uses pk_A,   │
                                  │   produces     │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  uses sk_A,  │
   │  recovers ss │
   └──────────────┘
```

`ss` es el secreto compartido (32 bytes para ML-KEM). Tras una ronda de
PKs y una ronda de CTs, ambas partes tienen `ss`. A diferencia de ECDH, esto
es asimétrico — solo el titular de `sk_A` puede desencapsular.

### Conjuntos de parámetros {#parameter-sets}

FIPS 203 §8 define tres conjuntos de parámetros:

| Variante | Categoría NIST | Seguridad | PK | SK | CT | Uso |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Categoría 1 | ~128 bits | 800 B | 1632 B | 768 B | Restringido por tamaño |
| ML-KEM-768 | Categoría 3 | ~192 bits | 1184 B | 2400 B | 1088 B | **Predeterminado recomendado** (TLS) |
| ML-KEM-1024 | Categoría 5 | ~256 bits | 1568 B | 3168 B | 1568 B | Margen de alta seguridad |

El híbrido TLS 1.3 / QUIC `X25519MLKEM768` utiliza la variante intermedia
porque equilibra el margen de seguridad frente al ancho de banda del apretón de manos.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Constantes de longitud
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Operaciones
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // length = variant.public_key_len()
    public secret_key: List<Byte>,    // length = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // length = variant.ciphertext_len()
    public shared_secret: List<Byte>, // length = 32 always
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Puntos de entrada internos deterministas de FIPS 203 (para pruebas de respuesta conocida):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Métodos auxiliares en la variante:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // siempre 32
}
```

### Errores {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // poco frecuente — solo para entradas mal formadas
```

Nota: en despliegues correctos, **la desencapsulación nunca falla ante un
texto cifrado genuinamente inválido**. ML-KEM es seguro IND-CCA2 mediante la
transformación de Fujisaki-Okamoto; el texto cifrado de un atacante produce un
secreto compartido determinista de «rechazo implícito» que el par utilizará,
dando lugar a un desajuste de autenticación posterior en lugar de
un error observable. Esto protege contra oráculos de texto cifrado elegido.

### Inicio rápido — recorrido completo PQ-KEM {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice genera un par de claves.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice publica alice.public_key; Bob la obtiene.
    // … transmisión …

    // 3. Bob encapsula contra la PK de Alice.
    //    Obtiene: un texto cifrado para enviar y un secreto compartido para conservar.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … enviar bob_enc.ciphertext a Alice …

    // 4. Alice desencapsula con su clave secreta.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### KEX híbrido PQ con X25519 {#pq-hybrid-kex-with-x25519}

El patrón canónico de TLS 1.3 / QUIC:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// El cliente anuncia TANTO una parte clásica como una parte PQ.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// El `key_share` del cliente enviado por la red = ecdh_pk || pq_kp.public_key

// El servidor recibe, encapsula y devuelve ambas partes:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Combinar: el secreto compartido «híbrido» es ecdh_ss || pq_ss, luego pasado por HKDF.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Las aplicaciones que necesiten un acuerdo de claves poscuántico híbrido pueden
conectar esta composición directamente sobre `X25519`, `ml_kem` y
`hkdf_sha256` (los apretones de manos TLS 1.3 integrados en `core.net.tls`
negocian actualmente `X25519` y `Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### ¿Qué es ML-DSA? {#what-is-ml-dsa}

Un esquema de firma digital. Alice firma un mensaje con su clave
secreta; cualquiera que posea su clave pública puede verificar la firma. A diferencia de
ECDH/ML-KEM (secreto compartido entre dos partes), las firmas ofrecen
*verificabilidad pública*.

### Conjuntos de parámetros {#parameter-sets-1}

FIPS 204 §3.6:

| Variante | Categoría NIST | Seguridad | PK | SK | Firma | Uso |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Categoría 2 | ~128 bits | 1312 B | 2560 B | 2420 B | Restringido por tamaño |
| ML-DSA-65 | Categoría 3 | ~192 bits | 1952 B | 4032 B | 3309 B | **Predeterminado recomendado** |
| ML-DSA-87 | Categoría 5 | ~256 bits | 2592 B | 4896 B | 4627 B | Margen de alta seguridad |

Las firmas son mucho más grandes que las clásicas (firma ECDSA P-256 = 64
bytes). Las cadenas de certificados suponen un costo de ancho de banda notable — este
es el principal obstáculo de adopción en PKI pública hoy en día.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Constantes
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Operaciones
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Observe que `ml_dsa_verify` devuelve `Result<Bool, PqError>`:

- `Result.Ok(true)` — firma válida.
- `Result.Ok(false)` — firma inválida (incluida una longitud de firma incorrecta o un contexto de más de 255 bytes).
- `Result.Err(PqError.InvalidKeyLength { ... })` — longitud de clave pública incorrecta.

### Ejemplo rápido {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Firmante
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Verificador (parte independiente, ya posee kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Firma protegida (*hedged signing*) {#hedged-signing}

FIPS 204 §6 define tanto firmas **deterministas** como **protegidas** (*hedged*).
`ml_dsa_sign` de Verum utiliza firma protegida: cada
firma toma aleatoriedad fresca del CSPRNG en tiempo de ejecución,
combinada con el hash del mensaje. Esto protege contra ataques de inyección
de fallos sobre firmas deterministas, conservando al mismo tiempo las
propiedades de seguridad de ambos modos.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### ¿Qué es SPHINCS+? {#what-is-sphincs}

Un esquema de firma digital *basado en hash sin estado*. La seguridad descansa
en la **resistencia a colisiones + resistencia a segunda preimagen** de la
función hash subyacente — y en nada más. Sin estructura algebraica,
sin supuestos de retículos, sin problemas de teoría de números.

Esto convierte a SPHINCS+ en la opción PQ más conservadora disponible:
los algoritmos cuánticos conocidos (Grover y la variante de Brassard) acotan el
ataque a un factor de trabajo genérico O(2^(n/2)), que es el mismo
piso que enfrenta toda primitiva basada en hash. Si el criptoanálisis de retículos
avanza más rápido de lo esperado y ML-DSA cae, SPHINCS+ es el
respaldo que no comparte el mismo modo de fallo.

### Compromisos frente a ML-DSA {#trade-offs-vs-ml-dsa}

| Propiedad | SPHINCS+ | ML-DSA |
|---|---|---|
| Clave pública | 32–64 B | 1.3–2.6 KB |
| Clave secreta | 64–128 B | 2.5–4.9 KB |
| Firma | 7.8–49.9 KB | 2.4–4.6 KB |
| Rendimiento de firma | lento (~3–100 ms) | rápido (~0.5–2 ms) |
| Rendimiento de verificación | rápido (~30–200 µs) | rápido (~50–200 µs) |
| Supuesto de seguridad | solo resistencia a colisiones del hash | retículos (M-LWE / M-SIS) |

La mayoría de los despliegues en producción utilizan ML-DSA como firma principal
y SPHINCS+ como cobertura — por ejemplo, certificados híbridos X.509
que realizan firma cruzada con ambos esquemas. La aplicación puede
confiar en la unión; un atacante tendría que romper ambos.

### Doce conjuntos de parámetros {#twelve-parameter-sets}

Doce conjuntos de parámetros estandarizados (FIPS 205 §10.1 Tabla 2):

* **Familia de hash** — SHA-2 o SHAKE.
* **Nivel de seguridad** — 128 / 192 / 256 bits PQ.
* **Variante** — `s` (firma pequeña, firma más lenta) o `f` (firma rápida, firma más grande).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Los accesores de tamaño por variante reflejan los de ML-DSA:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 o 5
    public fn is_fast(&self) -> Bool;          // true para variantes `f`
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Firma protegida (*hedged signing*, predeterminada) {#hedged-signing-default}

`slh_dsa_sign` es protegida según FIPS 205 Alg. 19/22: se extrae aleatoriedad
fresca de `n` bytes (`opt_rand`) de `core.random.secure.secure_random_bytes(n)`
y se introduce directamente en `PRF_msg(SK.prf, opt_rand, M')`. Si el CSPRNG
devuelve menos de `n` bytes, recurre a `PK.seed` (modo determinista) — la
firma sigue siendo válida; la única pérdida es la resistencia a inyección de
fallos. También se exportan los puntos de entrada deterministas
(`slh_dsa_sign_deterministic`) y ligados a contexto
(`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`).

### Cuándo elegir cada variante {#when-to-choose-which-variant}

| Escenario | Recomendada |
|---|---|
| Presupuesto diminuto de clave pública en cadena; firmar una vez | `SlhDsaSha2_128s` |
| Firma rápida para flujo de registros de alto rendimiento | `SlhDsaSha2_128f` |
| Piso PQ máximo de 256 bits; firmar una vez y verificar muchas | `SlhDsaSha2_256s` |
| Pila criptográfica íntegramente SHAKE | la correspondiente `SlhDsaShake_*` |

---

## Consideraciones de seguridad {#security-considerations}

### Rechazo implícito en ML-KEM {#implicit-rejection-in-ml-kem}

`decapsulate` de ML-KEM **nunca** devuelve un error limpio de «texto
cifrado inválido» ante una entrada bien formada de la longitud correcta.
Un atacante que envíe un texto cifrado basura recibe de vuelta un
secreto compartido determinista — específicamente, `Hash(sk, ct)` — que
no puede predecir sin `sk`.

Esta es la propiedad clave de la transformación de Fujisaki-Okamoto: el uso
posterior del secreto compartido «incorrecto» provoca fallos de autenticación
lejos de la desencapsulación, sin darle nada que aprender al atacante.

Su protocolo debe continuar usando el secreto compartido devuelto y
dejar que falle la autenticación AEAD normal. **No** trate como caso especial
un texto cifrado que «parezca incorrecto» rechazándolo antes — eso filtra
información.

### Almacenamiento de claves {#key-storage}

- Las claves secretas ML-KEM miden 1.6–3.2 KiB — no son un único valor denso como
  un escalar ECDH de 32 bytes. Almacénelas con cuidado; no intercambie fragmentos
  con otras claves.
- Las claves secretas ML-DSA miden 2.5–4.9 KiB.
- Limpie la memoria al liberar (*drop*); prefiera almacenes de claves por hardware para claves de largo plazo.

### Canales laterales {#side-channels}

- Los tres esquemas están implementados en Verum puro con disciplina de
  tiempo constante; las operaciones de retículos y árboles hash evitan
  ramificar según bits secretos.
- La multiplicación de polinomios (la ruta crítica) utiliza transformadas numéricas
  teóricas (NTT) que son nativamente de tiempo constante.
- Cero tablas indexadas por bits secretos.

### Híbrido con clásico — recomendado {#hybrid-with-classical-recommended}

Ninguno de los esquemas PQ ha tenido las décadas de escrutinio criptoanalítico
que han tenido RSA / ECC. El consenso de la comunidad (NIST, IETF, Chrome,
Cloudflare, …) es desplegar **híbridos** en el futuro previsible.
Incluso si se descubre una ruptura de ML-KEM, la rama clásica X25519
mantiene seguro el apretón de manos.

Componga `X25519` + `ml_kem` + `hkdf_sha256` siempre que un protocolo
requiera intercambio de claves híbrido (`core.net.tls` negocia actualmente
`X25519` y `Secp256r1` clásicos).

### Repetición de firmas {#signature-replay}

ML-DSA proporciona *no repudio* de quién firmó un mensaje, pero NO
prevención contra repetición. Incluya siempre un identificador único (nonce,
marca de tiempo, número de secuencia) en el mensaje firmado si la repetición es una
preocupación.

---

## Características de rendimiento {#performance-characteristics}

Los tres esquemas se ejecutan mediante implementaciones en Verum puro de NTT, SHA-2
y SHA-3/SHAKE sin bibliotecas externas en C. Las operaciones de ML-KEM son de
submilisegundo en código nativo (varias veces más lentas que ECDH X25519); la firma
con ML-DSA presenta latencia variable debido al bucle de muestreo por rechazo; las
variantes `f` de SLH-DSA optimizan la latencia de firma a costa de firmas más
grandes, mientras que las variantes `s` minimizan el tamaño de la firma.

## Vectores de prueba {#test-vectors}

Los vectores de respuesta conocida NIST ACVP publicados cubren ML-KEM, ML-DSA y
SLH-DSA:

- [Criptografía poscuántica NIST ACVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Los directorios de pruebas de conformidad se encuentran en `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa` y `core-tests/security/pq/sphincs_plus`
(pasan bajo el intérprete; la paridad con AOT nativo se sigue por separado).

---

## Disposición de archivos {#file-layout}

| Archivo | Función |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 conjuntos de parámetros |
| `core/security/pq/mod.vr`          | Reexportaciones públicas |

## Módulos relacionados {#related-modules}

- [`core.security.ecc.x25519`](/es/docs/stdlib/security/ecc) — emparejar
  con ML-KEM para KEX híbrido PQ.
- [`core.security.kdf.hkdf`](/es/docs/stdlib/security/kdf) — combinar
  secretos compartidos híbridos mediante HKDF.
- [`core.net.tls`](/es/docs/stdlib/net/tls/) — transporte TLS 1.3 (negocia actualmente `X25519` y `Secp256r1`).

## Referencias {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — diseño híbrido TLS
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, «Post-quantum cryptography» (2017), *Nature*
