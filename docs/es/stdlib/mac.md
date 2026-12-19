---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: Códigos de autenticación de mensajes con clave — familia HMAC-SHA-2 y autenticador de un solo uso Poly1305.
status: unverified
locale: "es"
canonicalId: "stdlib/mac"
canonicalSha256: "a0971a9da5da4c8e"
slug: "/es/docs/stdlib/mac"
---

# `core.mac` — códigos de autenticación de mensajes (con clave) {#core-mac-message-authentication-codes-keyed}

## ¿Qué es un MAC y por qué lo necesitamos? {#what-is-a-mac-and-why-do-we-need-one}

Un **código de autenticación de mensajes** (MAC, *Message Authentication Code*) es una etiqueta de tamaño fijo
calculada a partir de:

- un **mensaje** (cualquier secuencia de bytes), y
- una **clave secreta** (compartida entre el emisor y el receptor).

La etiqueta demuestra dos propiedades a quien posea la misma clave:

1. **Autenticidad**: el mensaje procede realmente de alguien que posee la clave.
2. **Integridad**: el mensaje no fue alterado durante el tránsito.

Sin un MAC, un atacante que pueda modificar bytes en la red puede
falsificar o manipular mensajes. TLS, QUIC, las cookies HTTP, los tokens de API y
las actualizaciones de software dependen de los MAC internamente.

### MAC frente a hash y firma {#mac-vs-hash-vs-signature}

Quienes se inician suelen confundir estos conceptos. La diferencia importa:

| Esquema | ¿Secreto? | ¿Verificador público? | Uso |
|---|---|---|---|
| Hash (SHA-256) | ❌ Sin clave | Cualquiera puede calcularlo | Sumas de verificación, identidad de archivos |
| MAC (HMAC) | ✅ Secreto compartido | Solo quienes tienen la clave | Integridad de registros TLS, cookies |
| Firma (Ed25519) | ✅ Clave privada (firmante), clave pública (verificador) | Cualquiera con la clave pública | Firmas de certificados, firma de software |

Usa un MAC cuando **ambas** partes compartan un secreto. Usa una firma cuando
**solo el firmante** deba poder producir etiquetas.

### Dos MAC disponibles aquí {#two-macs-ship-here}

La biblioteca estándar de Verum incluye dos MAC, cada uno óptimo para un trabajo distinto:

- **[HMAC](#hmac)**: el hash con clave de propósito general. Construido sobre
  SHA-2. Funciona con cualquier tamaño de clave y cualquier tamaño de mensaje. Se utiliza en
  HKDF de TLS 1.3, JWT HS256/384/512, firma de cookies y prácticamente en todo lo demás.
- **[Poly1305](#poly1305)**: un autenticador **de un solo uso**.
  Extremadamente rápido, pero la clave solo puede usarse **exactamente una vez**. Combínalo
  con un cifrado de flujo (ChaCha20) para obtener un AEAD completo. Se utiliza
  dentro de `chacha20_poly1305`.

Si no sabes cuál elegir: usa **HMAC-SHA-256**. Es la
respuesta correcta el 95 % de las veces.

---

## HMAC {#hmac}

### Reutilización de una clave entre mensajes {#reuse-a-key-across-messages}

Importa `core.mac.hmac.PreparedHmacSha256` cuando varios mensajes utilicen la misma
clave. `PreparedHmacSha256.new(key)` absorbe una sola vez las almohadillas interna y externa con clave.
Cada llamada a `mac(data)` toma prestado este estado y devuelve una nueva etiqueta de 32 bytes.
Trata el estado preparado como material de clave secreta. PBKDF2-HMAC-SHA-256 utiliza
esta operación para las rondas sucesivas.

La prueba de respuesta conocida de VBC verifica las etiquetas para distintos mensajes bajo una misma clave,
una clave más larga que el bloque de SHA-256 y un resultado PBKDF2 de varios bloques.
La ejecución nativa requiere una validación independiente para su manejo de arreglos.
[Programa de respuesta conocida en Verum](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Almacenamiento nativo de arreglos](/es/docs/architecture/codegen#storage-of-array-call-results).

### ¿Qué es HMAC? {#what-is-hmac}

HMAC, definido en [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
es una construcción que convierte cualquier función hash (SHA-256, SHA-384,
SHA-512, ...) en un MAC. Es el estándar industrial de facto para
autenticar mensajes con una clave compartida.

El algoritmo (para intuirlo):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

donde `H` es el hash subyacente. El doble cálculo de hash con distinto
relleno XOR neutraliza los ataques de extensión de longitud que de otro modo
romperían una construcción ingenua `H(key || message)`.

### API {#api}

El módulo `core.mac` de Verum incluye tres tipos HMAC en flujo (uno
por cada variante de SHA-2) además de tres funciones auxiliares de un solo paso:

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### Streaming — para mensajes grandes {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize devuelve [Byte; 48]
// HmacSha512 — finalize devuelve [Byte; 64]
```

#### De un solo paso — comodidad para mensajes pequeños {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Inicio rápido — firma de una cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// cargada desde secretos, NO codificada de forma fija
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec` no forma parte del vocabulario de Verum
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ constant_time_eq, NO `==`. Consulta la sección «Consideraciones de seguridad» más abajo.
    constant_time_eq(&expected, tag)
}
```

### Streaming — para mensajes grandes {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### ¿Qué variante de HMAC elegir? {#which-hmac-variant}

| Estás implementando... | Usa |
|---|---|
| Negociación TLS 1.3 AES-128-GCM-SHA256 | HMAC-SHA-256 |
| Negociación TLS 1.3 AES-256-GCM-SHA384 | HMAC-SHA-384 |
| JWT con HS256 | HMAC-SHA-256 |
| JWT con HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Token de API genérico | HMAC-SHA-256 (etiqueta más corta aún adecuada) |
| Protocolo personalizado, margen para el futuro | HMAC-SHA-512 (margen de seguridad a largo plazo) |

### Algoritmo — para especialistas {#algorithm-for-professionals}

RFC 2104 §2. Dado un tamaño de bloque `B` (dependiente del hash: 64 para SHA-256,
128 para SHA-384/512) y un tamaño de salida `L`:

```
1. If len(key) > B:   key' = H(key)         # aplica hash previo a la clave
   else if len(key) < B:  key' = key || 0x00...0   # rellena con ceros hasta B
   else:                 key' = key

2. ipad = 0x36...0x36 (B bytes)
   opad = 0x5C...0x5C (B bytes)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

`HmacSha256.new` en Verum precalcula `(key' XOR ipad)` y
precarga el estado interno del hash en el momento de la construcción, de modo que las llamadas a `update`
alimentan directamente la compresión interna: sin trabajo adicional
por byte frente a SHA-256 simple.

### Vectores de prueba — RFC 4231 {#test-vectors-rfc-4231}

Las tres variantes superan todos los vectores de
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Comprobación puntual:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Consideraciones de seguridad {#security-considerations}

- **La comparación en tiempo constante es obligatoria.** Comparar etiquetas con `==`
  abre un canal lateral de temporización: el atacante puede determinar la etiqueta
  byte a byte midiendo el tiempo de respuesta. Usa siempre
  [`constant_time_eq`](/es/docs/stdlib/subtle).

- **Longitud de clave.** RFC 2104 recomienda claves ≥ L (tamaño de salida) bytes.
  Las claves más cortas funcionan, pero reducen el margen frente a fuerza bruta. Las claves más largas que
  B (tamaño de bloque) reciben un hash previo hasta L bytes.

- **HMAC frente a `hash(key || msg)`.** Esta última está rota para
  hashes de Merkle-Damgård (SHA-2) debido a la extensión de longitud.
  Nunca improvises un MAC por tu cuenta. Usa HMAC.

- **Hash subyacente en tiempo constante.** Las tres variantes de SHA-2 son
  nativamente de tiempo constante (sin saltos condicionales dependientes de los bytes de entrada). Por tanto, HMAC
  hereda esta propiedad.

- **Agilidad algorítmica.** Los protocolos de nivel superior (TLS 1.3, JWT, etc.)
  negocian la variante de HMAC en tiempo de ejecución. Tu código debe aceptar
  la variante que corresponda al conjunto de cifrado negociado.

### Errores comunes {#common-mistakes}

1. **Usar HMAC sobre datos no confiables sin verificar primero.** Si el
   analizador de carga útil falla con una entrada malformada, la comprobación de la etiqueta nunca
   se ejecuta. Siempre: analiza la longitud → verifica la etiqueta → analiza el cuerpo.

2. **Reutilizar una clave entre protocolos.** Las claves HMAC deben estar
   *separadas por dominio*: una clave por protocolo, derivada mediante HKDF a partir de una
   clave maestra si es necesario.

3. **Truncar la etiqueta.** Algunos protocolos truncan HMAC-SHA-256 a
   16 bytes («HMAC-SHA-256-128»). Esto debilita el nivel de seguridad
   de 128 bits a 64 bits (límite del cumpleaños). No trunques a menos que
   una especificación lo exija explícitamente (TLS 1.3 para JWT JWS es válido; tu
   protocolo ad hoc, no).

---

## Poly1305 {#poly1305}

### ¿Qué es Poly1305? {#what-is-poly1305}

Poly1305, definido en [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
es un **autenticador de un solo uso de Wegman-Carter**. Produce una etiqueta de 16 bytes
a partir de una clave de 32 bytes y un mensaje de longitud arbitraria, y es:

- **Muy rápido**: ~10× más rápido que HMAC-SHA-256 en software.
- **De un solo uso**: la clave debe usarse **exactamente una vez**. Nunca más. Reutilizar
  una clave permite al atacante recuperarla a partir de dos etiquetas.

La restricción de «un solo uso» suena intimidante, pero es fácil de cumplir: combina
Poly1305 con un cifrado de flujo que derive una clave nueva a partir de un par
(clave, nonce) en cada mensaje. Eso es exactamente lo que hace el AEAD
ChaCha20-Poly1305: la clave de Poly1305 son los primeros 32
bytes de `ChaCha20(key, counter=0, nonce)`.

### Cuándo usar Poly1305 directamente {#when-to-use-poly1305-directly}

Prácticamente nunca. Usa en su lugar el [AEAD `chacha20_poly1305`](/es/docs/stdlib/security/aead):
gestiona la derivación de clave por mensaje automáticamente y combina autenticación con
cifrado.

El tipo `Poly1305` se expone públicamente porque:

- Podrías estar implementando un **AEAD personalizado** que utilice Poly1305
  de otro modo (por ejemplo, la capa interna de un esquema de autenticación
  anidado, o una variante para investigación académica).
- Podrías estar integrando un protocolo (por ejemplo, los campos `mac1` /
  `mac2` de WireGuard) que use Poly1305 directamente con una clave efímera.

Si no se da ninguno de estos casos: recurre a `chacha20_poly1305` o HMAC.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Streaming
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// De un solo paso
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Ejemplo rápido {#quick-example}

```verum
// ⚠ NO uses la misma clave dos veces con Poly1305.
// Uso real: deriva `poly_key` mediante ChaCha20(master_key, counter=0, nonce).
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... el receptor recalcula la misma etiqueta y la compara con constant_time_eq ...
```

### Algoritmo — para especialistas {#algorithm-for-professionals-1}

RFC 8439 §2.5. Opera en el cuerpo primo GF(2^130 − 5):

```
1. Divide la clave de 32 bytes en r (16 B bajos) y s (16 B altos).
2. Ajusta r (clamp): limpia los 4 bits superiores de los bytes 3,7,11,15 y los 2 bits inferiores de 4,8,12.
3. Acumulador a = 0.
4. Para cada bloque m de 16 bytes de la entrada (el último bloque se rellena con ceros
   y un byte 0x01 colocado tras el último byte de contenido):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (serializar en little-endian)
```

El término `2^128` del paso 4 es el bit «1» implícito añadido a cada
bloque completo; en los bloques finales cortos, ese bit se coloca explícitamente dentro
del bloque rellenado.

La implementación de referencia de Verum almacena `a` como cinco extremidades de 26 bits en `UInt32`, realiza
la multiplicación con reducción perezosa clásica en intermedios de `UInt64`
y propaga el acarreo una vez por bloque. La reducción final
emplea una resta condicional en tiempo constante mediante una máscara de acarreo
(sin saltos dependientes de secretos).

`@cfg(feature = "crypto-accel")` sustituye la multiplicación interna por
variantes vectorizadas AVX2 / NEON con reducción perezosa — rendimiento típico de
2–4 GiB/s frente a ~100 MiB/s en la versión de referencia.

### Justificación del ajuste de bits (clamping) {#clamping-rationale}

El ajuste de `r` (enmascarar ciertos bits a 0) es lo que hace que Poly1305 sea
seguro en sentido teórico de la información para un solo uso. El ajuste garantiza que
la distribución de `r * (a + m + 2^128) mod p` sobre valores de `r` ajustados uniformemente
al azar sea casi uniforme — por lo que se aplica la cota estándar de hashing universal
de Wegman-Carter.

Omitir o modificar el ajuste **destruye el argumento de seguridad**.
`Poly1305.new` realiza el ajuste automáticamente; no lo evites.

### Consideraciones de seguridad {#security-considerations-1}

- **Clave de un solo uso, sin excepciones.** Reutilizar el mismo `(r, s)` con
  dos mensajes distintos permite al atacante recuperar `r` y falsificar
  etiquetas arbitrarias. La construcción AEAD existe precisamente para
  evitarlo derivando una clave nueva por cada nonce.

- **La longitud de etiqueta es de 16 bytes.** No la trunques. Una etiqueta de 128 bits es la
  salida estándar de Poly1305; etiquetas más cortas reducen la seguridad por debajo del
  umbral aceptable.

- **Verificación en tiempo constante.** La misma regla que en HMAC: compara etiquetas
  con [`constant_time_eq`](/es/docs/stdlib/subtle), no con `==`.

- **Poly1305 no es un hash.** La clave `(r, s)` es parte integral de la
  seguridad; Poly1305 sin clave carece de sentido.

### Vectores de prueba — RFC 8439 {#test-vectors-rfc-8439}

Comprobación puntual (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = ya incluido en la prueba; clave completa de 32 bytes:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Distribución de archivos {#file-layout}

| Archivo | Función |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Módulos relacionados {#related-modules}

- [`core.hash.crypto`](/es/docs/stdlib/hash): la primitiva SHA-2
  sobre la que se construye HMAC.
- [`core.security.kdf.hkdf`](/es/docs/stdlib/security/kdf): utiliza HMAC
  como su PRF subyacente.
- [`core.security.aead`](/es/docs/stdlib/security/aead): el AEAD
  ChaCha20-Poly1305, que es la forma en que se utiliza realmente Poly1305 en
  TLS / QUIC.
- [`core.subtle.constant_time`](/es/docs/stdlib/subtle):
  comparación de etiquetas en tiempo constante (obligatoria).

## Referencias {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identificadores y vectores de prueba para HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 para protocolos del IETF](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, «Keying Hash Functions for Message Authentication» (1996) — la demostración de seguridad de HMAC.
- Bernstein, «The Poly1305-AES message-authentication code» (2005).
