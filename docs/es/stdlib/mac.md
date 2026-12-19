---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Códigos de autenticación de mensajes con clave: familia HMAC-SHA-2 y autenticador de un solo uso Poly1305."
locale: "es"
canonicalId: "stdlib/mac"
canonicalSha256: "192120d0b561beed"
slug: "/es/docs/stdlib/mac"
---

# `core.mac` — códigos de autenticación de mensajes (con clave) {#core-mac-message-authentication-codes-keyed}

## ¿Qué es un MAC y por qué lo necesitamos? {#what-is-a-mac-and-why-do-we-need-one}

Un **Código de Autenticación de Mensajes** (MAC, *Message Authentication Code*)
es una etiqueta de tamaño fijo calculada a partir de:

- un **mensaje** (cualquier secuencia de bytes), y
- una **clave secreta** (compartida entre emisor y receptor).

La etiqueta demuestra dos propiedades a quien posea la misma clave:

1. **Autenticidad** — el mensaje proviene realmente de alguien que conoce la clave.
2. **Integridad** — el mensaje no fue alterado en tránsito.

Sin un MAC, un atacante capaz de modificar bytes en la red puede falsificar o
manipular mensajes. TLS, QUIC, cookies HTTP, tokens de API y actualizaciones de
software dependen de los MAC internamente.

### MAC vs. hash vs. firma {#mac-vs-hash-vs-signature}

Quienes comienzan suelen confundir estos conceptos. La diferencia importa:

| Esquema | ¿Secreto? | ¿Verificador público? | Uso |
|---|---|---|---|
| Hash (SHA-256) | ❌ Sin clave | Cualquiera puede calcularlo | Sumas de comprobación, identidad de archivos |
| MAC (HMAC) | ✅ Secreto compartido | Solo quienes tienen la clave | Integridad de registros TLS, cookies |
| Firma (Ed25519) | ✅ Clave privada (firmante), clave pública (verificador) | Cualquiera con la clave pública | Firmas de certificados, firma de software |

Use un MAC cuando **ambos** lados compartan un secreto. Use una firma cuando
**solo el firmante** deba poder producir etiquetas.

### Dos MAC incluidos aquí {#two-macs-ship-here}

La biblioteca estándar de Verum incluye dos, cada uno óptimo para un cometido distinto:

- **[HMAC](#hmac)** — el hash con clave de propósito general. Construido sobre
  SHA-2. Funciona con cualquier tamaño de clave y cualquier tamaño de mensaje.
  Utilizado por HKDF de TLS 1.3, JWT HS256/384/512, firma de cookies y casi todo
  lo demás.
- **[Poly1305](#poly1305)** — un autenticador **de un solo uso**.
  Extremadamente rápido, pero la clave puede usarse **exactamente una vez**.
  Combínelo con un cifrador de flujo (ChaCha20) para obtener un AEAD completo.
  Utilizado dentro de `chacha20_poly1305`.

Si no está seguro de cuál elegir: use **HMAC-SHA-256**. Es la respuesta correcta
el 95 % de las veces.

---

## HMAC {#hmac}

### Reutilización de una clave entre mensajes {#reuse-a-key-across-messages}

Monte `core.mac.hmac.PreparedHmacSha256` cuando varios mensajes utilicen la
misma clave. `PreparedHmacSha256.new(key)` absorbe una sola vez los rellenos
interno y externo con clave. Cada llamada a `mac(data)` toma prestado este
estado y devuelve una nueva etiqueta de 32 bytes. Trate el estado preparado como
material de clave secreta. PBKDF2-HMAC-SHA-256 emplea esta operación para
rondas sucesivas.

La prueba de respuesta conocida de VBC verifica etiquetas para mensajes distintos
bajo una misma clave, una clave más larga que el bloque de SHA-256 y un
resultado PBKDF2 multibloque. La ejecución nativa requiere validación separada
para su manejo de arreglos.
[Programa Verum de respuesta conocida](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Almacenamiento nativo de arreglos](/es/docs/architecture/codegen#storage-of-array-call-results).

### ¿Qué es HMAC? {#what-is-hmac}

HMAC, definido en el [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
es una construcción que convierte cualquier función hash (SHA-256, SHA-384,
SHA-512, ...) en un MAC. Es el estándar de facto de la industria para autenticar
mensajes con una clave compartida.

El algoritmo (para intuición):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

donde `H` es el hash subyacente. El doble hash con distinto relleno XOR frustra
los ataques de extensión de longitud que de otro modo romperían una
construcción ingenua `H(key || message)`.

### API {#api}

El módulo `core.mac` de Verum incluye tres tipos HMAC en flujo (uno por
variante SHA-2) más tres funciones auxiliares de un solo paso:

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### En flujo — para mensajes grandes {#streaming-for-large-messages}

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

#### Un solo paso — comodidad para mensajes pequeños {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Inicio rápido — firma de una cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// cargada desde secretos, NO escrita en el código
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec` no es vocabulario de Verum
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ constant_time_eq, NO `==`. Véase la sección "Seguridad" más abajo.
    constant_time_eq(&expected, tag)
}
```

### En flujo — para mensajes grandes {#streaming-for-large-messages-1}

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

| Si está implementando... | Use |
|---|---|
| Negociación TLS 1.3 AES-128-GCM-SHA256 | HMAC-SHA-256 |
| Negociación TLS 1.3 AES-256-GCM-SHA384 | HMAC-SHA-384 |
| JWT con HS256 | HMAC-SHA-256 |
| JWT con HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Token de API genérico | HMAC-SHA-256 (etiqueta más corta aún adecuada) |
| Protocolo personalizado, margen a futuro | HMAC-SHA-512 (margen de seguridad a largo plazo) |

### Algoritmo — para profesionales {#algorithm-for-professionals}

RFC 2104 §2. Dado un tamaño de bloque `B` (dependiente del hash: 64 para
SHA-256, 128 para SHA-384/512) y tamaño de salida `L`:

```
1. If len(key) > B:   key' = H(key)         # aplica hash previo a la clave
   else if len(key) < B:  key' = key || 0x00...0   # rellena con ceros hasta B
   else:                 key' = key

2. ipad = 0x36...0x36 (B bytes)
   opad = 0x5C...0x5C (B bytes)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

`HmacSha256.new` de Verum precalcula `(key' XOR ipad)` y preinicializa el estado
del hash interno en el momento de la construcción, de modo que las llamadas a
`update` alimentan directamente la compresión interna sin trabajo adicional por
byte respecto a SHA-256 simple.

### Vectores de prueba — RFC 4231 {#test-vectors-rfc-4231}

Las tres variantes superan todos los vectores del
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Comprobación puntual:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Consideraciones de seguridad {#security-considerations}

- **La comparación en tiempo constante es obligatoria.** Comparar etiquetas con
  `==` abre un canal lateral de temporización: el atacante puede determinar la
  etiqueta byte a byte midiendo el tiempo de respuesta. Use siempre
  [`constant_time_eq`](/es/docs/stdlib/subtle).

- **Longitud de la clave.** El RFC 2104 recomienda claves ≥ L (tamaño de salida)
  bytes. Claves más cortas funcionan pero reducen el margen frente a fuerza
  bruta. Las claves más largas que B (tamaño de bloque) reciben un hash previo
  a L bytes.

- **HMAC vs. `hash(key || msg)`.** Esto último es vulnerable en hashes
  Merkle-Damgård (SHA-2) debido a la extensión de longitud. Nunca implemente un
  MAC artesanal. Use HMAC.

- **Hash en tiempo constante subyacente.** Las tres variantes de SHA-2 son
  nativamente en tiempo constante (sin bifurcaciones dependientes de los bytes
  de entrada). Por ello, HMAC hereda esta propiedad.

- **Agilidad de algoritmos.** Los protocolos descendentes (TLS 1.3, JWT, etc.)
  negocian la variante de HMAC en tiempo de ejecución. Su código debe aceptar
  la variante que corresponda al conjunto de cifrado negociado.

### Errores comunes {#common-mistakes}

1. **Usar HMAC sobre datos no confiables sin verificar antes.** Si el analizador
   de la carga útil falla ante una entrada mal formada, la comprobación de la
   etiqueta nunca llega a ejecutarse. Siempre: analizar longitud → verificar
   etiqueta → analizar cuerpo.

2. **Reutilizar una clave entre protocolos.** Las claves HMAC deben estar
   *separadas por dominio*: una clave por protocolo, derivada mediante HKDF a
   partir de una clave maestra si es necesario.

3. **Truncar la etiqueta.** Algunos protocolos truncan HMAC-SHA-256 a 16 bytes
   («HMAC-SHA-256-128»). Esto debilita el nivel de seguridad de 128 bits a 64 bits
   (cota de cumpleaños). No trunque salvo que una especificación lo exija
   explícitamente (TLS 1.3 para JWT JWS es válido; su protocolo ad hoc no lo es).

---

## Poly1305 {#poly1305}

### ¿Qué es Poly1305? {#what-is-poly1305}

Poly1305, definido en el [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
es un **autenticador de un solo uso de Wegman-Carter**. Produce una etiqueta de
16 bytes a partir de una clave de 32 bytes y un mensaje de longitud arbitraria,
y es:

- **Muy rápido** — ~10× más rápido que HMAC-SHA-256 en software.
- **De un solo uso** — la clave debe usarse **exactamente una vez**. Jamás más.
  Reutilizar una clave permite al atacante recuperarla a partir de dos etiquetas.

La restricción de «un solo uso» suena intimidante, pero es fácil de satisfacer:
combine Poly1305 con un cifrador de flujo que derive una clave nueva a partir
de un par (clave, nonce) en cada mensaje. Eso es exactamente lo que hace el
AEAD ChaCha20-Poly1305: la clave de Poly1305 son los primeros 32 bytes de
`ChaCha20(key, counter=0, nonce)`.

### Cuándo usar Poly1305 directamente {#when-to-use-poly1305-directly}

Prácticamente nunca. Use el [AEAD `chacha20_poly1305`](/es/docs/stdlib/security/aead)
en su lugar: gestiona la derivación de clave por mensaje por usted y combina la
autenticación con el cifrado.

El tipo `Poly1305` se expone públicamente porque:

- Podría estar implementando un **AEAD personalizado** que use Poly1305 de otra
  manera (por ejemplo, la capa interna de un esquema de autenticación anidado o
  una variante para investigación académica).
- Podría estar integrando un protocolo (por ejemplo, los campos `mac1` / `mac2`
  de WireGuard) que usa Poly1305 directamente con una clave transitoria.

Si ninguno de estos casos aplica: recurra a `chacha20_poly1305` o HMAC.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// En flujo
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// Un solo paso
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Ejemplo rápido {#quick-example}

```verum
// ⚠ NO use la misma clave dos veces con Poly1305.
// Uso real: derivar `poly_key` mediante ChaCha20(master_key, counter=0, nonce).
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... el receptor recalcula la misma etiqueta y compara con constant_time_eq ...
```

### Algoritmo — para profesionales {#algorithm-for-professionals-1}

RFC 8439 §2.5. Operando en el cuerpo primo GF(2^130 − 5):

```
1. Dividir la clave de 32 bytes en r (16 B bajos) y s (16 B altos).
2. Aplicar clamp a r: limpiar los 4 bits superiores de los bytes 3,7,11,15 y los 2 bits inferiores de 4,8,12.
3. Acumulador a = 0.
4. Para cada bloque m de 16 bytes de la entrada (el último bloque se rellena con ceros
   colocando un 0x01 final tras el último byte de contenido):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (serializar en little-endian)
```

El término `2^128` en el paso 4 es el bit «1» implícito añadido a cada bloque
completo; los bloques finales cortos reciben el bit colocado explícitamente
dentro del bloque rellenado.

La implementación de referencia de Verum almacena `a` como cinco extremidades
(*limbs*) de 26 bits en `UInt32`, realiza la multiplicación con reducción
perezosa escolar hacia intermedios `UInt64` y propaga el acarreo una vez por
bloque. La reducción final usa una resta condicional en tiempo constante
mediante una máscara de acarreo (sin bifurcaciones dependientes de secretos).

`@cfg(feature = "crypto-accel")` sustituye la multiplicación interna por
variantes vectorizadas AVX2 / NEON con reducción perezosa: rendimiento típico
de 2–4 GiB/s frente a ~100 MiB/s en la versión de referencia.

### Justificación del clamping {#clamping-rationale}

Aplicar *clamping* a `r` (enmascarar ciertos bits a 0) es lo que hace que
Poly1305 sea seguro en teoría de la información para un solo uso. El *clamp*
garantiza que la distribución de `r * (a + m + 2^128) mod p` sobre valores de
`r` uniformemente aleatorios con *clamp* sea casi uniforme, de modo que aplica
la cota estándar de hash universal de Wegman-Carter.

Omitir o modificar el *clamp* **destruye el argumento de seguridad**.
`Poly1305.new` aplica el *clamp* automáticamente: no lo eluda.

### Consideraciones de seguridad {#security-considerations-1}

- **Clave de un solo uso, sin excepciones.** Reutilizar el mismo par `(r, s)`
  con dos mensajes distintos permite al atacante recuperar `r` y falsificar
  etiquetas arbitrarias. La construcción AEAD existe específicamente para
  evitar esto derivando una clave nueva por nonce.

- **La longitud de etiqueta es de 16 bytes.** No la trunque. Una etiqueta de
  128 bits es la salida estándar de Poly1305; etiquetas más cortas reducen la
  seguridad por debajo del umbral aceptable.

- **Verificación en tiempo constante.** La misma regla que en HMAC: compare
  etiquetas con [`constant_time_eq`](/es/docs/stdlib/subtle), no con `==`.

- **Poly1305 no es un hash.** La clave `(r, s)` es parte integral de la
  seguridad; un Poly1305 sin clave carece de sentido.

### Vectores de prueba — RFC 8439 {#test-vectors-rfc-8439}

Comprobación puntual (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = ya incrustado en la prueba; clave completa de 32 bytes:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Disposición de archivos {#file-layout}

| Archivo | Función |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Módulos relacionados {#related-modules}

- [`core.hash.crypto`](/es/docs/stdlib/hash) — la primitiva SHA-2 sobre la que
  se construye HMAC.
- [`core.security.kdf.hkdf`](/es/docs/stdlib/security/kdf) — usa HMAC como su
  PRF subyacente.
- [`core.security.aead`](/es/docs/stdlib/security/aead) — el AEAD
  ChaCha20-Poly1305, que es la forma en que se utiliza realmente Poly1305 en
  TLS y QUIC.
- [`core.subtle.constant_time`](/es/docs/stdlib/subtle) — comparación de
  etiquetas en tiempo constante (obligatoria).

## Referencias {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message
  Authentication" (1996) — la demostración de seguridad de HMAC.
- Bernstein, "The Poly1305-AES message-authentication code" (2005).