---
sidebar_position: 15
title: Primitivas de autenticación
description: "JWT, COSE, TOTP/HOTP, hashing de contraseñas (Argon2id y PBKDF2), generación de tokens, HPKE y árboles de Merkle."
status: partial
status_detail: "Ring 5 (domain) y Ring 5.5 (verificadores de cadena de suministro). Las suites de conformidad del intérprete pasan en core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} y submódulos de x509; la paridad con AOT nativo se sigue por separado."
locale: "es"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/es/docs/stdlib/security/auth-primitives"
---

# Primitivas de autenticación de `core.security` {#core-security-auth-primitives}

**Ring 5 (`domain`) — Primitivas de alto nivel para autenticación, firma, hashing de contraseñas y compromiso criptográfico**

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

## Inicio rápido {#quick-start}

Firma y verifica un JWT compacto HS256 con una lista explícita de algoritmos permitidos:

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### Firmar {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Verificar {#verify}

`VerifyOptions` expone públicamente sus cinco campos de configuración
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) junto con constructores ergonómicos: constrúyelo con
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` —
pasando los segundos de la época Unix como `Int` — y encadena `.with_iss(...)` y
`.with_aud(...)` según sea necesario:

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

Usa `decode_header_only(&token)` cuando necesites inspeccionar `header.key_id()`
o `header.algorithm()` para seleccionar una clave de verificación antes de llamar a
`verify_compact` (nunca confíes en un encabezado sin verificar). Accede a los reclamos
verificados mediante `parsed.claims()`. Los tokens que superan `MAX_JWT_TOKEN_BYTES`
(64 KiB) se rechazan con `JwtError.TokenTooLong` antes de analizarse.

### Algoritmos soportados {#supported-algorithms}

| ID | Clase | Clave |
| -- | ---- | --- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` también declara variantes JOSE (`RS256`..`ES512`, `None`);
actualmente `parse_header` (utilizado tanto por `verify_compact` como por
`decode_header_only`) reconoce `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"` y `"none"` (rechazando `"none"` con `JwtError.AlgNone`
y los encabezados `"RS256"`..`"ES512"` no reconocidos con
`JwtError.AlgorithmMismatch`), mientras que `sign_compact` rechaza `None` y
las variantes RSA/ECDSA no implementadas con `JwtError.WrongKeyKind`.

### Postura de seguridad {#security-posture}

- **`"alg":"none"`** rechazado incondicionalmente (`JwtError.AlgNone`).
- **Confusión de algoritmos** bloqueada mediante el tipo suma tipado `JwtKey`:
  un secreto HMAC no puede pasar donde se espera una clave asimétrica.
- **`allowed_algorithms`** es obligatorio al verificar: no se permite la
  aceptación de algoritmos mediante comodín.
- **Comparación de firmas** mediante `constant_time_eq`.
- **Validación de reclamos** — `exp` / `nbf` con `clock_skew_sec`
  configurable frente a la época Unix `now_unix: Int`, además de comprobaciones
  opcionales de igualdad para `iss` / `aud`.

## `cose` — Firma de objetos CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

El sobre de firma basado en CBOR detrás de llaves de acceso WebAuthn, CWT
(CBOR Web Token, RFC 8392), licencias de conducir móviles mDoc
(ISO 18013-5) y tokens vinculados a DPoP de OAuth. Los campos de `CoseHeaders` son
privados; construye los encabezados con `CoseHeaders.new(alg)` y adjunta un
ID de clave opcional con `.with_kid(kid_bytes)`.

### Sign1 (un solo firmante) {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0 (MAC de un solo destinatario) {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### Disposición en el cable {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Los encabezados protegidos (`{1: alg, [4: kid]}`) se serializan mediante
`core.encoding.cbor.encode_canonical` para que el verificador y el firmante vean
entradas idénticas byte a byte con independencia del orden de inserción de las claves del mapa CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Generar + verificar {#generate-verify}

`totp` y `totp_verify` reciben segundos de la época Unix como `UInt64` (no
`Instant.now()`). `step_sec == 0` devuelve `OtpError.InvalidStep`, y
`totp_verify` rechaza ventanas de desfase negativas o ventanas superiores a
`MAX_TOTP_WINDOW` (`100` pasos).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // Secreto compartido CSPRNG de 32 bytes (elevado a >= MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // Paso de 30 segundos, código de 6 dígitos, HMAC-SHA-256 (recomendado sobre SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Verificar con tolerancia de desfase de reloj de ±1 paso (comparación en tiempo constante)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### QR de inscripción {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP y 1Password consumen este URI
directamente mediante escaneo QR. `OtpHash.Sha1` está disponible para compatibilidad
con autenticadores heredados junto con `OtpHash.Sha256` y `OtpHash.Sha512`.

## `password_hash` — Formato modular PHC {#passwordhash-phc-modular-format}

El protocolo `PasswordHasher` expone `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`
y `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`.
Cada cadena PHC transporta su identificador de algoritmo, parámetros validados,
sal y etiqueta, y la verificación compara las etiquetas en tiempo constante.

### Soporte de Argon2id {#argon2id-support}

**Argon2id** RFC 9106 en Verum puro (versión `0x13`) respaldado por BLAKE2b
RFC 7693 está implementado en `core.security.kdf.argon2` y reexportado por
`core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Para derivación de
claves en bruto con secreto opcional (pimienta) y datos asociados, llama a
`core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Valores predeterminados OWASP Sensitive: 19,456 KiB, 2 iteraciones, 1 carril, sal de 16 B, etiqueta de 32 B
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` valida los parámetros del perfil
frente a los mínimos de OWASP y construye un *hasher* con una sal CSPRNG de 16 bytes
y una etiqueta de 32 bytes:

| Perfil | Memoria (KiB) | Iteraciones | Paralelismo |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (o
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) se
valida frente a los mismos límites: `12_288..=4_194_304` KiB de memoria,
`2..=2_147_483_647` iteraciones, `1..=64` carriles y
`memory_kib >= 8 * parallelism`. Los valores fuera de rango devuelven
`PasswordHashError.WeakParameters`. Consulta
[`core.security.kdf`](/es/docs/stdlib/security/kdf) para `derive_raw` y las
constantes completas de parámetros.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| Cota | Límite | Acción fuera de rango |
| ----- | ----- | -------------------- |
| Mínimo de iteraciones | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Máximo de iteraciones | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (aplicado durante `verify` de PHC; `pbkdf2_hmac_sha256` asigna la infracción del límite máximo durante `hash` a `EncodingError`) |
| Bytes de sal | `>= 8` (predeterminado `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Bytes de salida | `>= 16` (predeterminado `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` y `Pbkdf2Sha256Hasher` nunca degradan ni cambian de algoritmo
silenciosamente: una cadena PHC con un identificador de algoritmo diferente
devuelve `PasswordHashError.UnsupportedBackend` cuando coinciden los recuentos
de segmentos, o `PasswordHashError.MalformedHash` cuando el recuento de
segmentos `$` difiere (`6` segmentos para Argon2id frente a `5` segmentos para PBKDF2-SHA256).

## `token` — tokens de sesión / CSRF / verificación numérica {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// Valor predeterminado de OWASP — Base64 seguro para URL, 256 bits de entropía (32 bytes)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Token hexadecimal en minúsculas (128 bits de entropía = 16 bytes)
let api_key = generate_hex(16);

// Código de verificación decimal uniforme (muestreo por rechazo para eliminar el sesgo de módulo)
let email_code = generate_numeric(6);

// Comparación en tiempo constante
let ok = compare_tokens(&incoming, &stored_in_db);
```

Todos los constructores obtienen su entropía de `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` eleva las solicitudes de longitud corta a 128 bits
de entropía. `generate_numeric(digits)` utiliza muestreo por rechazo sobre una
extracción uniforme de 32 bits para que cada dígito decimal en cada posición sea
igualmente probable sin sesgo de módulo.

## `hpke` — Cifrado híbrido de clave pública (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Implementación de una sola suite — el perfil común de HPKE que todo
despliegue admite:

| Rol | ID | Valor |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Modo | `0` | Base |

Utilizado por ECH (Encrypted ClientHello, TLS 1.3), mensajería MLS,
Privacy Pass y Oblivious DoH.

### Emisor {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Receptor {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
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

Para transmitir una prueba, llama a `proof.into_siblings()`. El resultado contiene los
hashes hermanos SHA-256 de 32 bytes en orden de hoja a raíz. Reconstruye la prueba
con `InclusionProof.from_siblings(siblings)` y verifícala frente a la
raíz autenticada, el tamaño del árbol, el índice de la hoja y los bytes originales de la hoja. Un
hermano adicional o faltante hace que la verificación falle.

Para un registro de solo adición, `core.security.transparency_log.consistency_proof`
produce una ruta entre dos tamaños de prefijo, incluida una cabecera histórica.
`verify_consistency` comprueba esa ruta frente a ambas cabeceras de árbol suministradas.
Rechaza longitudes de hash mal formadas, raíces modificadas para prefijos no vacíos
y hermanos adicionales. Verifica la firma de cada cabecera frente a la clave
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
de hoja coincide. Para establecer la inclusión, verifica la ruta de auditoría frente a un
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
de registro firmado. Autentica el punto de control (*checkpoint*) y el SET para usar el resultado como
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

Crea las entradas del verificador con `ExpectedIdentity.new(issuer, matcher)` y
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
