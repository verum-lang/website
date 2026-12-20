---
title: Primitivas de autenticación
description: JWT, COSE, TOTP/HOTP, hashing de contraseñas, generación de tokens y árboles de Merkle
locale: "es"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/es/docs/stdlib/security/auth-primitives"
---

# Primitivas de autenticación de `core.security` {#core-security-auth-primitives}

Primitivas de autenticación y autorización de alto nivel construidas sobre
la criptografía de bajo nivel. Todo servicio web, aplicación móvil y
flujo de 2FA recurre a alguna de ellas.

## De un vistazo {#at-a-glance}

| Módulo | Formato | Uso habitual |
| ------ | ------- | ------------ |
| `jwt` | Basado en JSON | Tokens portadores de API, OAuth/OIDC |
| `cose` | Basado en CBOR | Llaves de acceso WebAuthn, CWT, mDoc |
| `otp` | Cadena de dígitos | Códigos 2FA / de verificación por correo electrónico |
| `password_hash` | Cadena PHC | Almacenamiento de contraseñas de cuentas de usuario |
| `token` | Texto/bytes | IDs de sesión, tokens CSRF, claves de API |
| `hpke` | Sobre binario | ECH, MLS, Privacy Pass |
| `merkle` | Árbol de hashes | Registros de transparencia, Sigstore, TUF |

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Firmar {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Verificar {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### Algoritmos admitidos {#supported-algorithms}

| ID | Tipo | Clave |
| -- | ---- | ----- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Postura de seguridad {#security-posture}

- **`"alg":"none"`** se rechaza de forma incondicional (la omisión CVE-2015-2951
  no puede volver a habilitarse).
- **Confusión de algoritmos** bloqueada mediante la enumeración tipada `JwtKey` —
  un secreto HMAC no puede pasar donde se espera una clave
  asimétrica.
- **`allowed_algorithms`** es obligatorio al verificar — el comodín
  de «aceptar lo que declare el token» no es una postura aceptable.
- **Comparación de firmas** mediante `constant_time_eq`.
- **Validación de notificaciones (*claims*)** — `exp` / `nbf` con margen configurable
  de desfase horario, comprobación opcional de igualdad para `iss` / `aud`.

## `cose` — Firma de objetos CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

El sobre de firma basado en CBOR detrás de las llaves de acceso WebAuthn, CWT
(CBOR Web Token, RFC 8392), licencias de conducir móviles mDoc
(ISO 18013-5) y tokens vinculados a DPoP en OAuth.

### Sign1 (firmante único) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Verificar en el par remoto.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC de destinatario único) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Formato de transmisión {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Las cabeceras protegidas ({1: alg, [4: kid]}) se serializan mediante
`cbor.encode_canonical` para que verificador y firmante reciban entradas
idénticas byte a byte sin importar el orden de inserción de las claves en el mapa CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Generar y verificar {#generate-verify}

```verum
// Secreto compartido de 32 bytes.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Paso clásico de 30 s, código de 6 dígitos, SHA-256 (recomendado frente a SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Verificar con tolerancia de desfase horario de ±1 paso.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

La verificación utiliza `constant_time_eq` — el tiempo de respuesta ante un código erróneo es
indistinguible del tiempo ante un código correcto.

### Código QR de registro {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password consumen este
URI directamente al escanear el código QR.

### Uniformidad de dígitos {#digit-uniformity}

`generate_numeric(digits)` utiliza muestreo por rechazo sobre una extracción uniforme de
32 bits para eliminar el sesgo de módulo — cada dígito en cada
posición es igualmente probable, incluso para alfabetos que no son potencia de 10.

## `password_hash` — Formato modular PHC {#passwordhash-phc-modular-format}

El protocolo `PasswordHasher` expone `hash` y `verify`. Elija la
implementación explícitamente. Una cadena PHC almacena el identificador del algoritmo,
los parámetros, la sal y la etiqueta.

### Soporte de Argon2id {#argon2id-support}

**Verum no puede producir ni verificar hashes Argon2id.** La biblioteca expone
`Argon2idHasher` y valida su configuración. La función de derivación
devuelve `PasswordHashError.UnsupportedBackend` para entradas válidas.
Construir un hasher o validar un perfil no dice nada, por tanto, sobre
la disponibilidad del algoritmo de derivación. Trate el error como una
operación no disponible. Una falta de coincidencia de contraseña devolvería `Result.Ok(false)`.

`Argon2idHasher.from_profile` valida los siguientes parámetros.

| Perfil | Memoria (KiB) | Iteraciones | Paralelismo |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Un perfil `Custom` toma `memory_kib`, `iterations` y `parallelism`.
El validador acepta de 12,288 a 4,194,304 KiB de memoria, de 2 a 2,147,483,647
iteraciones y de 1 a 64 carriles. La memoria también debe ser de al menos ocho KiB por
carril. Los valores fuera de rango producen `PasswordHashError.WeakParameters`.
Una cadena PHC mal formada puede fallar durante el análisis sintáctico antes de que se ejecute la derivación.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| Límite | Mínimo / Tope | Acción por debajo |
| ------ | ------------- | ----------------- |
| Iteraciones | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| Bytes de sal | 8 | `WeakParameters` |
| Bytes de salida | 16 | `WeakParameters` |
| Techo de iteraciones | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

Seleccionar `Pbkdf2Sha256Hasher` usa explícitamente la implementación PBKDF2.
Una operación Argon2id nunca cambia de algoritmo en caso de error.

Cualquier configuración por debajo del mínimo se rechaza en el momento de calcular el hash — sin
respaldo silencioso. La cadena PHC transporta cada parámetro, por lo que
la verificación no necesita conocimiento por canal lateral de cómo fue
configurado el hasher.

## `token` — Tokens de sesión / CSRF / OTP {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// Valor predeterminado de OWASP — base64 seguro para URL, 256 bits de entropía.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Hexadecimal es más amigable en registros.
let api_key = token.generate_hex(16);

// Comprobación de verificación en tiempo independiente de coincidencias de bytes iniciales.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Todos los constructores pasan por `fill_secure` (CSPRNG); sin
respaldo a un PRNG débil. `MIN_TOKEN_BYTES = 16` eleva cualquier solicitud accidental
de token corto hasta 128 bits de entropía.

## `hpke` — Cifrado híbrido de clave pública (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Implementación de una sola suite — el perfil común de HPKE que todo
despliegue admite:

| Rol | ID | Valor |
| --- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Modo | 0 | Base |

Utilizado por ECH (Encrypted ClientHello, TLS 1.3), mensajería MLS,
Privacy Pass y Oblivious DoH.

### Emisor {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Receptor {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Los números de secuencia se incrementan monótonamente; el desbordamiento es fatal
conforme a RFC 9180 §5.2. El texto plano nunca se expone en caso de fallo
al abrir el AEAD.

## `merkle` — Árbol de Merkle binario (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Cada hoja compromete sus bytes originales y su posición. Un verificador usa la
raíz autenticada y el tamaño del árbol para comprobar una prueba de inclusión.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Para transmitir una prueba, invoque `proof.into_siblings()`. El resultado contiene los
hashes hermanos SHA-256 de 32 bytes en orden de hoja a raíz. Reconstruya la prueba
con `InclusionProof.from_siblings(siblings)` y verifíquela frente a la
raíz autenticada, el tamaño del árbol, el índice de la hoja y los bytes originales de la hoja. Un
hermano adicional o faltante hace que la verificación falle.

Para un registro de solo adición, `core.security.transparency_log.consistency_proof`
produce una ruta entre dos tamaños de prefijo, incluida una cabecera histórica.
`verify_consistency` comprueba esa ruta frente a ambas cabeceras de árbol suministradas.
Rechaza longitudes de hash mal formadas, raíces modificadas para prefijos no vacíos
y hermanos adicionales. Verifique la firma de cada cabecera frente a la clave
de operador esperada antes de confiar en ella. [RFC 9162, pruebas de consistencia de Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Hashing con separación de dominio {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Los bytes de prefijo 0x00 / 0x01 evitan colisiones de segunda preimagen
entre hojas y nodos internos (Halevi-Krawczyk 1997).

Para entradas Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse`
acepta un hash de hoja hexadecimal de 64 caracteres con un prefijo opcional de ID de árbol
hexadecimal de 16 caracteres. Su método `decode_body` devuelve los bytes decodificados cuando su hash
de hoja coincide. Para establecer la inclusión, verifique la ruta de auditoría frente a un
punto de control (*checkpoint*) autenticado.

### Manejo de hojas impares {#odd-leaf-handling}

Cuando un nivel tiene un número impar de entradas, la última entrada se
promueve sin cambios al siguiente nivel — coincide con RFC 6962 y
evita la colisión por duplicación de la familia Bitcoin CVE-2012-2459,
donde dos árboles distintos podían producir el mismo hash raíz.

## Respuestas de Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` toma un *slice* de bytes
que contiene una respuesta Fulcio v2. Acepta una variante SCT incrustada o
desacoplada y devuelve cada certificado PEM como DER, en el orden suministrado.
La variante desacoplada también devuelve los bytes decodificados de `signedCertificateTimestamp`
en `scts_raw`. Las marcas de tiempo incrustadas permanecen en el certificado. El analizador
comprueba el límite de 256 KiB, UTF-8, claves JSON duplicadas y la etiqueta y el número
de bloques PEM en cada elemento del arreglo. Un `P256PublicKey` proporciona su codificación SEC 1 mediante
`into_bytes()`. Las funciones auxiliares de clave pública y prueba de posesión de Fulcio devuelven un
`Result` para que los invocadores puedan propagar un fallo de operación de clave P-256.

`core.security.sigstore.rekor.parse_log_entry_response` toma una lista de bytes
que contiene una única entrada Rekor v1. Comprueba el UUID frente al cuerpo
decodificado exacto y conserva el cuerpo Base64 original y la marca de tiempo de entrada firmada.
Decodifica hashedrekord 0.0.1, intoto 0.0.2 y dsse 0.0.1. Otros tipos
y versiones transportan su JSON original en `EntryBody.Raw`. El resumen analizado
proporciona su algoritmo y cadena hexadecimal mediante `algorithm()` y `hex()`.
`EntryBody` implementa `PartialEq`. Su variante `Raw` compara el
JSON preservado estructuralmente.

`core.security.sigstore.rekor.verify_inclusion_proof` comprueba la pertenencia en
el índice local al fragmento (*shard*) de la prueba. La entrada también transporta su índice virtual
de registro firmado. Autentique el punto de control (*checkpoint*) y el SET para usar el resultado como
evidencia de registro firmada.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
construye un punto de control Rekor a partir de metadatos de fragmento autenticados. Un registro sin fragmentar
comienza en cero. Una prueba en la posición 2 de un fragmento que empieza en 1000 debe
acompañar a una entrada firmada en el índice 1002. El verificador exige el mismo registro,
tamaño de árbol y raíz, verifica la marca de tiempo de entrada firmada y recalcula la
ruta de Merkle. Los hashes inválidos y los rangos de índice no representables devuelven `None`.

`IdentityMatcher.matches(subject)` comprueba un sujeto exacto, un patrón *glob* o un dominio.
Un `?` en un *glob* coincide con un escalar Unicode. Un dominio coincide con el host de un
URI de sujeto HTTP o HTTPS, o con el dominio de un sujeto de correo electrónico. La información de usuario de la URL,
las rutas, las consultas y los fragmentos no proporcionan el host. La extensión actual de emisor OIDC de Fulcio
codifica un DER UTF8String. Cuando un certificado
también lleva la extensión de emisor heredada, su texto debe coincidir.

Cree las entradas del verificador con `ExpectedIdentity.new(issuer, matcher)` y
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Un `RekorClientConfig.new(base_url, public_key, log_id_hex)` toma la clave P-256
y el identificador de registro de los metadatos confiables del invocador y comprueba la
codificación del identificador de 32 bytes. El ID de registro y el SET usan los bytes exactos registrados.

Un `X509Certificate` analizado expone los bytes originales mediante *slices*
inmutables. `der_bytes()` devuelve el certificado completo, `tbs_der_bytes()`
devuelve el TBSCertificate codificado en DER completo que firmó el emisor y
`signature_bytes()` devuelve los octetos de firma después del recuento de bits no usados del
BIT STRING. Cada *slice* toma prestado su certificado. Los verificadores pueden comparar
o calcular el hash de los bytes originales sin volver a codificar el certificado.

`validate_chain` toma primero el certificado de entidad final, seguido de los
intermedios y opcionalmente el ancla de confianza. Una ruta vacía o una ruta
que contenga solo el ancla de confianza devuelve `ChainError.EmptyChain`.
`TrustStore.contains` compara el nombre de sujeto codificado y la clave pública.
Un emisor desconocido, una hoja anterior a su ventana de validez y una hoja expirada
producen errores distintos.

Las restricciones de nombre DNS usan los campos `GeneralSubtrees` permitidos y excluidos
en el certificado. La coincidencia no distingue mayúsculas de minúsculas en ASCII y respeta
los límites de etiqueta. Un subárbol excluido también excluye a sus descendientes.
Las firmas de certificados Ed25519 se verifican directamente mediante la
implementación de RFC 8032 en Verum puro de `core.security.ecc.ed25519`
(aritmética en GF(2^255 − 19) al estilo ref10 con comprobaciones estrictas de
codificación canónica y subgrupos de orden pequeño), sin requerir ninguna
biblioteca externa ni intrínseco de host separado.

## Lecturas adicionales {#further-reading}

- [`hash`](/es/docs/stdlib/hash) — primitivas subyacentes de SHA / CRC /
  huellas no criptográficas.
- [`ecc`](/es/docs/stdlib/security/ecc) — curvas Ed25519 / X25519 / P-256
  sobre las que se construyen estas primitivas.
- [encoding/cbor](/es/docs/stdlib/encoding) + [encoding/jcs](/es/docs/stdlib/encoding)
  — las capas de serialización sobre las que operan COSE y JSON firmado con JCS.
