---
sidebar_position: 6
title: aead — Cifrados AEAD (AES-GCM, ChaCha20-Poly1305)
description: Cifrado autenticado con datos asociados. AES-128/256-GCM y ChaCha20-Poly1305. La capa AEAD utilizada por TLS 1.3 y QUIC.
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementaciones en Verum puro de AES-GCM y ChaCha20-Poly1305. Las suites siguen sin verificar en el inventario de conformidad; las pruebas de respuesta conocida del intérprete pasan mientras que AOT nativo comparte límites de descenso en campos de arreglos de bytes empaquetados."
locale: "es"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/es/docs/stdlib/security/aead"
---

# `core.security.aead` — cifrado autenticado {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — Cifrado autenticado con datos asociados en Verum puro**

## Inicio rápido {#quick-start}

Selle y abra un mensaje con `chacha20_poly1305_seal` / `chacha20_poly1305_open`, y compruebe que alterar los datos asociados (AAD) provoca un fallo de autenticación:

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // Alterar los AAD falla la autenticación limpiamente
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## ¿Qué es AEAD y por qué es importante? {#what-is-aead-and-why-does-it-matter}

**AEAD** son las siglas de **A**uthenticated **E**ncryption with
**A**ssociated **D**ata (cifrado autenticado con datos asociados). Es la forma moderna y
*no opcional* de cifrar datos que podrían ser manipulados en tránsito.

Un esquema AEAD realiza tres cosas en una sola llamada:

1. **Cifra** el texto plano → texto cifrado (utilizando una clave compartida + un
   nonce único).
2. **Autentica** el texto cifrado — produce una etiqueta corta (16 bytes)
   que el receptor comprueba.
3. **Autentica los datos asociados (AAD)** — bytes adicionales que *no*
   se cifran pero *sí* quedan cubiertos por la etiqueta (cabeceras de paquetes,
   metadatos de enrutamiento, …).

Si el texto cifrado o los AAD se modificaron en tránsito, el descifrado falla
limpiamente con un error `TagMismatch` — el texto plano nunca se expone.
Esto previene clases enteras de ataques:

- **Inversión de bits** en el texto cifrado (ataque clásico al modo CTR).
- Ataques de **oráculo de relleno** (ataque clásico al modo CBC).
- Ataques de **texto cifrado elegido** en general.

TLS 1.3 (RFC 8446) exige AEAD. QUIC (RFC 9001) exige AEAD.
Las antiguas suites de cifrado CBC «encrypt-then-MAC» de TLS 1.2 están
obsoletas porque son un añadido de tipo AEAD en el que muchas implementaciones
implementaban de forma sutilmente incorrecta la verificación del MAC.

Si va a cifrar datos que se almacenarán o transmitirán: utilice
un AEAD. No AES sin procesar + HMAC sin procesar. No CBC + HMAC-then-encrypt.
AEAD. Siempre.

## Dos AEAD, una misma forma de API {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                  API AEAD (misma forma para ambos)               │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Verum puro        │              │  Verum puro (ARX)        │
   │  Predet. TLS/QUIC  │              │  Software en t. constante│
   └────────────────────┘              └──────────────────────────┘
```

Ambos AEAD exponen el mismo contrato `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)`, devolviendo
`Result<(), GcmError>` para AES-GCM y `Result<(), AeadError>` para
ChaCha20-Poly1305.

## ¿Qué AEAD debo usar? {#which-aead-should-i-use}

| Escenario | Recomendación |
|---|---|
| Servidor con AES-NI, cifrado masivo | AES-128-GCM o AES-256-GCM |
| Cliente móvil, sensible a la batería | ChaCha20-Poly1305 |
| Embebido sin aceleración AES | ChaCha20-Poly1305 |
| Necesita seguridad a largo plazo (50+ años) | AES-256-GCM |
| Almacena datos en reposo | cualquiera — AES-256-GCM es habitual |
| Interoperabilidad con TLS 1.3 | negociado en el handshake |
| Interoperabilidad con QUIC | hereda la negociación de TLS 1.3 |

En caso de duda, **siga lo que recomienda la especificación del protocolo**. Para
nuevos diseños sin restricciones de protocolo, **AES-128-GCM en hosts
con AES-NI, ChaCha20-Poly1305 en hosts sin él** — que es lo que
TLS 1.3 negocia realmente en la práctica.

## Las tres reglas estrictas — léalas dos veces {#the-three-hard-rules-read-twice}

1. **Nunca reutilice un nonce con la misma clave.** Ni una sola vez. La
   reutilización de nonces rompe tanto AES-GCM como ChaCha20-Poly1305 de forma
   *catastrófica* — el atacante puede recuperar la clave de autenticación y falsificar
   mensajes arbitrarios. La biblioteca estándar proporciona AES-GCM y
   ChaCha20-Poly1305; los esquemas resistentes al mal uso de nonces como
   AES-GCM-SIV y XChaCha20-Poly1305 con nonce extendido no están disponibles
   actualmente. Para cada cifrado incluido, los nonces deben ser **únicos por
   (clave, mensaje)**.

2. **Nunca trunque la etiqueta.** La etiqueta completa de 16 bytes es la
   garantía de autenticación. Truncar a 8 o 12 bytes
   debilita drásticamente el límite de falsificación.

3. **Nunca exponga texto plano parcial tras un descifrado fallido.** La
   biblioteca ya garantiza esto: `decrypt` verifica la etiqueta *antes* de
   revelar cualquier texto plano. Si llama directamente a las primitivas de
   bajo nivel, debe preservar este invariante.

Estas no son peculiaridades específicas de Verum — son reglas universales de AEAD.
Todo despliegue AEAD seguro las obedece.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### ¿Qué es AES-GCM? {#what-is-aes-gcm}

AES-GCM combina AES en **modo Contador** (para confidencialidad) con
**GHASH** (un MAC de hash polinómico sobre GF(2^128)). Definido en
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D).
Estandarizado en TLS desde la versión 1.2 en adelante y obligatorio en TLS 1.3.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — forma idéntica; la clave es &AesKey256 (32 bytes)
```

### IV de 12 bytes — la convención de TLS/QUIC {#12-byte-iv-the-tls-quic-convention}

Nuestra API **solo** acepta IV de 12 bytes. NIST SP 800-38D también permite
IV de longitud arbitraria mediante una derivación interna `GHASH(IV || 0^s || len(IV))`,
pero:

- Los IV de 12 bytes usan la construcción directa `J_0 = IV || 0x00000001`
  (más rápida y sencilla).
- Todo protocolo moderno (TLS 1.3, QUIC, material fuente de GCM-SIV,
  IPsec ESP) estandariza en 12.
- Las longitudes de IV no estándar son una trampa de mal uso: la derivación GHASH
  alternativa cuesta un bloque AES-ECB adicional y confunde el
  modelo de unicidad del nonce.

Al exponer únicamente la ruta de 12 bytes hacemos que sea más difícil escribir
por accidente una reutilización de nonce.

### Ejemplo rápido {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // Sellar
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … enviar ct + tag (y aad) por la red …

    // Abrir
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 bytes, desde su almacén de claves
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// API de encrypt/decrypt idéntica a Aes128Gcm
```

### Algoritmo — para profesionales {#algorithm-for-professionals}

#### Inicialización {#setup}

```
H    = E_K(0^128)                    # "subclave hash" — clave GHASH
J_0  = IV || 0x00 0x00 0x00 0x01     # contador inicial (caso IV de 96 bits)
```

#### Cifrado {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # modo contador comenzando en J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # la etiqueta de autenticación
```

- `GCTR_K(counter, plain)` aplica XOR a `plain` con `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` es el hash polinómico en GF(2^128) con clave H;
  polinomio de reducción `x^128 + x^7 + x^2 + x + 1`.

#### Descifrado {#decrypt}

Verifique la etiqueta *primero*:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

La comparación de etiquetas utiliza
[`constant_time_eq`](/es/docs/stdlib/subtle) — esencial para
prevenir ataques de temporización que de otro modo permitirían a un atacante falsificar
etiquetas byte a byte.

### Funcionamiento interno e implementación de GHASH {#ghash-internals-and-implementation}

GHASH es un hash universal de Wegman-Carter en GF(2^128). Para cada
bloque de 16 bytes, le aplica XOR sobre el acumulador y luego multiplica el
acumulador por `H` en GF(2^128). El polinomio de reducción se
representa con bits invertidos como `0xE1` en el byte alto de un bloque de 16
bytes — consulte `core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` es una implementación en **Verum puro** sin
capas intermedias en C FFI ni indicadores separados de aceleración por hardware.
Dado que el cifrado de bloques AES en Verum puro subyacente utiliza tablas de
búsqueda S-box, prefiera `ChaCha20Poly1305` cuando se requiera ejecución en
tiempo constante por software puro en hardware compartido.

Para entramado en transmisión de una sola llamada (`ciphertext || tag`), el módulo
también proporciona `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal` y
`aes256_gcm_open`.

---


## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### ¿Qué es? {#what-is-it}

La construcción AEAD de RFC 8439 que combina ChaCha20 con Poly1305. La
ventaja de este diseño:

- **Poly1305 es un MAC de un solo uso** — pero la construcción deriva una
  clave Poly1305 nueva por mensaje a partir de `ChaCha20(key, counter=0, nonce)`.
- Cada par único (clave, nonce) obtiene su propia clave Poly1305
  independiente. La disciplina de clave de un solo uso es automática — no tiene que
  preocuparse por ella.
- Los datos se cifran con `ChaCha20(key, counter=1..N, nonce)`.
- Todo se ejecuta únicamente con ADD, XOR y multiplicación entera en las
  primitivas subyacentes. **Naturalmente en tiempo constante por software.**

Esto es lo que lo convierte en el AEAD predilecto para entornos móviles y embebidos.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Alias de tipo para el nonce: `ChaChaNonce` de `cipher/chacha20.vr` también es
`[Byte; 12]`, por lo que puede usarse de forma intercambiable con el
tipo `[Byte; 12]` de los parámetros de AEAD.

### Ejemplo rápido {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### Algoritmo — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# Derivar clave Poly1305 de un solo uso a partir del primer bloque ChaCha20.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Cifrar el texto plano comenzando en counter=1.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# Construir la entrada del MAC.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Calcular la etiqueta.
tag = Poly1305(poly_key, mac_data)
```

Verificación: recalcular `tag` a partir del texto cifrado+AAD recibido,
comparar con la etiqueta recibida mediante `constant_time_eq`, y entonces y solo
entonces descifrar con `ChaCha20_XOR`.

### Notas de implementación {#implementation-notes}

`core.security.aead.chacha20_poly1305` se ejecuta íntegramente en Verum puro
sobre `core.security.cipher.chacha20` y `core.mac.poly1305`, sin búsquedas en
tablas ni indicadores separados de aceleración por hardware.
Para entramado de una sola llamada `ciphertext || tag`, utilice
`chacha20_poly1305_seal` y `chacha20_poly1305_open`.

### Vectores de prueba — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## Consideraciones de seguridad — compartidas por ambos AEAD {#security-considerations-shared-by-both-aeads}

### Unicidad del nonce — la regla n.º 1 {#nonce-uniqueness-the-1-rule}

Tanto AES-GCM como ChaCha20-Poly1305 se **rompen catastróficamente** si un
par (clave, nonce) cifra dos mensajes diferentes:

- El atacante aplica XOR entre ambos textos cifrados y obtiene el XOR de ambos
  textos planos — ruptura clásica de cifrado de flujo.
- Peor aún, el atacante puede recuperar la clave de autenticación y falsificar
  mensajes arbitrarios para ese par (clave, nonce).

Estrategias para garantizar la unicidad:

1. **Nonces basados en contador** — mantener un contador de 64 bits por clave,
   serializado en los 8 bytes bajos del nonce de 12 bytes. La construcción más
   común en TLS / QUIC.
2. **Nonces aleatorios de 96 bits** — ~2^48 nonces antes de una colisión
   por cota del cumpleaños. Aceptable para unos pocos miles de millones de mensajes por clave.
3. **XOR con un número de secuencia** — TLS 1.3 de hecho aplica XOR entre su
   número de secuencia de registro y un IV estático fijo por clave. Esto es
   determinista y garantiza la unicidad mientras el número de secuencia
   no desborde.

La API de Verum **no** impone la unicidad del nonce — esa es responsabilidad
del llamador. Si no está seguro, consulte cómo lo hace su protocolo
objetivo.

### Límites de longitud de mensaje {#message-length-limits}

- **AES-GCM**: máximo `2^36 - 32 = ~64 GiB` por mensaje. El límite
  proviene del contador de 32 bits + el tamaño de bloque de 128 bits. Rote las claves
  antes de acercarse a este límite.
- **ChaCha20-Poly1305**: máximo `2^38 - 64 = 274_877_906_880` bytes (~256 GiB) por mensaje (`(2^32 - 1) × 64`, ya que el contador `0` deriva la clave Poly1305 de un solo uso).

En la práctica, TLS 1.3 rota las claves *muy* por debajo de estos límites
(cada 2^24 ≈ 16 M de registros).

### Falsificación de etiquetas {#tag-forgery}

Ambos AEAD tienen etiquetas de 128 bits. La falsificación requiere 2^128 intentos en
promedio — computacionalmente inviable. No las trunque.

### Semántica de los datos asociados autenticados (AAD) {#authenticated-associated-data-aad-semantics}

- Los AAD están autenticados pero **no cifrados**. Viajan en
  claro.
- Uso típico: cabeceras de protocolo (tipo de registro TLS, número de paquete
  QUIC, metadatos de enrutamiento).
- AAD + texto plano están vinculados criptográficamente. Modificar cualquiera
  sin la clave → `TagMismatch`.

NO coloque secretos en AAD. Es texto plano.

### Cuándo es ligeramente más seguro ChaCha20-Poly1305 {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 tiene una ventaja arquitectónica sobre AES-GCM:
NO necesita una implementación de AES en tiempo constante (lo cual es difícil
en software). En plataformas sin AES-NI, el AES de referencia se
convierte en la ruta vulnerable a ataques de temporización de caché; ChaCha20 es naturalmente
seguro frente a temporización.

Por esta razón, AWS recomienda ChaCha20-Poly1305 para cifrado del lado
del cliente en dispositivos móviles, y Google lo prefirió decididamente para
QUIC en Android.

---

## Organización de archivos {#file-layout}

| Archivo | Función |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | AEAD ChaCha20-Poly1305 |

## Módulos relacionados {#related-modules}

- [`core.security.cipher.aes`](/es/docs/stdlib/security/cipher#aes) — el cifrado de bloques subyacente.
- [`core.security.cipher.chacha20`](/es/docs/stdlib/security/cipher#chacha20) — el cifrado de flujo subyacente.
- [`core.mac.poly1305`](/es/docs/stdlib/mac#poly1305) — el MAC de un solo uso dentro de ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/es/docs/stdlib/subtle) — verificación de etiquetas en tiempo constante.
- [`core.security.kdf.hkdf`](/es/docs/stdlib/security/kdf) — utilizado habitualmente para derivar la clave AEAD a partir de un secreto compartido.

## Referencias {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — AEAD ChaCha20-Poly1305
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — la interfaz AEAD
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — suite de cifrado TLS ChaCha20-Poly1305
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — uso de AEAD en TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — protección de paquetes QUIC
- Rogaway, «Authenticated encryption and the GCM security proof» (2004)
