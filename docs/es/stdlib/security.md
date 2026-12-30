---
sidebar_position: 2
title: security
description: La biblioteca estándar de seguridad — primitivas criptográficas, etiquetas de clasificación en tiempo de ejecución, identidad de cargas de trabajo, secretos y regiones.
status: partial
status_detail: "Las primitivas criptográficas (KDF incluido Argon2id, cifrados, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (tipos, claves COSE, datos del autenticador, atestación, registro y autenticación Ed25519 de extremo a extremo), etiquetas de seguridad, capacidades, secretos, regiones, SPIFFE, X.509, TUF, Sigstore y las utilidades de tiempo constante y puesta a cero cuentan con cobertura parcial en el intérprete en core-tests/security/*; los puntos finales externos KMS/OIDC en vivo y la paridad AOT nativa se rastrean por separado."
locale: "es"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/es/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` abarca construcciones criptográficas, credenciales, PKI,
verificación de la cadena de suministro, identidad de cargas de trabajo,
almacenes de secretos, etiquetas de clasificación en tiempo de ejecución y
aislamiento basado en regiones:

- **Construcciones criptográficas** — KDF (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), cifrados
  simétricos (`cipher`: AES, ChaCha20), AEAD (`aead`: AES-GCM,
  ChaCha20-Poly1305), criptografía de curva elíptica (`ecc`: Ed25519,
  X25519, P-256, ECVRF, emparejamiento BLS12-381), firmas y cifrado RSA
  (`sig`, `encrypt`), criptografía poscuántica (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180) y sistemas de pruebas de conocimiento
  cero (`zk`: Halo2 + KZG10, STARK + FRI).
- **Primitivas de autenticación y credenciales de alto nivel** — JWT
  (`jwt`, RFC 7519/7515), COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), hash de
  contraseñas con formato modular PHC (`password_hash`), tokens de sesión/CSRF/OTP (`token`), WebAuthn/FIDO2 (`webauthn`),
  OIDC (`oidc`) y credenciales de AWS (`aws_credentials`).
- **Integridad, PKI y procedencia** — Árboles de Merkle (`merkle`, RFC 6962),
  registros de transparencia (`transparency_log`), procedencia SLSA/DSSE/in-toto (`provenance`), TUF (`tuf`), Sigstore (`sigstore`)
  y verificación de identidad de servidor X.509 (`x509`) + RFC 6125.
- **Etiquetas de clasificación en tiempo de ejecución** (`labels`) y
  comparaciones explícitas de flujo.
- **Identidad de cargas de trabajo** (`spiffe` — SPIFFE / SPIRE).
- **Almacenes de secretos** (`secrets` — HashiCorp Vault, AWS Secrets
  Manager, GCP Secret Manager).
- **Aislamiento basado en regiones** (`regions`) y control de capacidades en
  tiempo de ejecución (`permission`).

## Inicio rápido {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## Cómo elegir un submódulo de seguridad {#choosing-a-security-submodule}

| Objetivo | Submódulo | Guía |
|---|---|---|
| Derivar claves o aplicar hash a contraseñas | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Cifrado autenticado (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Firmas digitales e intercambio de claves | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Tokens web / de API y autenticación | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Secretos en la nube e identidad de cargas de trabajo | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, registros de Merkle, cadena de suministro | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Cubierto abajo |
| Etiquetas en tiempo de ejecución, regiones, permisos | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| Comparación en tiempo constante y puesta a cero | `core.subtle.{constant_time, zeroize}` (Anillo 1.5) | [`subtle`](./subtle) |

:::info{title="Los hashes, MAC, aleatoriedad y primitivas de tiempo constante viven en el Anillo 1.5"}
Las primitivas de resumen a nivel de bytes, MAC, entropía y tiempo
constante/puesta a cero **no** viven bajo `core.security`. Viven por debajo
en el Anillo 1.5 para que las capas inferiores (`core.collections`,
`core.encoding`, `core.storage`) puedan usarlas sin depender de la pila de
seguridad:

- [`core.hash`](/es/docs/stdlib/hash) — sumas de comprobación, hashes rápidos no criptográficos, SHA-2 / SHA-3 / BLAKE3, SHA-1 heredado
- [`core.mac`](/es/docs/stdlib/mac) — HMAC-SHA-2 y Poly1305
- [`core.random`](/es/docs/stdlib/random) — CSPRNG seguro (`core.random.secure`) y PRNG determinista (`core.random.deterministic`)
- [`core.subtle`](/es/docs/stdlib/subtle) — comparación en tiempo constante y puesta a cero volátil de memoria

`core.security` reexporta algunos tipos de uso frecuente (`Sha256`,
`Blake3`, `HmacSha256`, `constant_time_eq`) por conveniencia, pero sus
ubicaciones canónicas son los módulos del Anillo 1.5 anteriores.
:::

Para consultar el mapa completo y el contexto arquitectónico, comience en la
**[descripción general de seguridad](/es/docs/stdlib/security/overview)**.

## Identidad de certificados, rutas y revocación {#certificate-identity-paths-and-revocation}

`parse_certificate` conserva los bytes del certificado, el `TBSCertificate`
firmado y la firma. Clonar un `X509Certificate` comparte su resultado de
análisis inmutable. `verify_server_identity` compara nombres DNS contra
nombres alternativos del sujeto DNS y literales IP contra entradas IP. Una
entrada DNS que contiene una dirección IP no puede satisfacer una referencia
IP.

`build_paths` devuelve cadenas candidatas que terminan en un ancla del
almacén de confianza proporcionado. Quien llama debe validar la cadena
seleccionada. `build_ocsp_request` codifica el número de serie hoja y los
hashes del nombre de sujeto codificado y la cadena de bits de clave pública
del emisor. Los analizadores de respuestas OCSP y CRL devuelven actualmente
errores. Por lo tanto, la comprobación estricta de revocación con fallo
inmediato no puede establecer un estado válido a partir de una respuesta
obtenida. Un bloqueo envenenado de la caché CRL devuelve
`CrlOperationError.CachePoisoned`.

Las atestaciones empaquetadas de WebAuthn y FIDO U2F verifican la firma
usando la credencial o el certificado de atestación hoja, según lo
especificado por el formato. Quien llama comprueba la cadena de certificados
de atestación contra sus raíces de confianza configuradas. La atestación de
Apple devuelve `WebAuthnError.InvalidAttestation` porque su nonce de
certificado y la vinculación de clave de credencial no son compatibles.

`core.security.x509.SpkiRsaPublicKey` representa los componentes RSA
decodificados desde SubjectPublicKeyInfo. El verificador de firmas toma el
tipo independiente `core.security.sig.rsa.RsaPublicKey`.

## Identificadores de objetos X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` almacena una secuencia ordenada de valores de
arco `UInt32`. `Oid.from` copia el slice proporcionado. Implementa `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display` y `Debug`; la igualdad compara la
secuencia completa y `Hash` utiliza el hash canónico de `List`, incluyendo
la longitud de la secuencia y cada arco. Los identificadores asignados por
separado con arcos iguales se comparan como iguales y suministran los mismos
valores a un hasher. Las funciones genéricas pueden requerir estos
protocolos.

## Igualdad por valor de procedencia {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` y
`SlsaProvenance` implementan `PartialEq`. Utilizan igualdad por valor JSON
para las anotaciones y los parámetros de compilación.

## Firmas de roles TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` comprueba los bytes
canónicos del miembro `signed` del sobre contra un `RoleDef` y un mapa de
claves confiables. Cada identificador de clave autorizado cuenta una vez tras
una verificación exitosa. Las firmas repetidas y las claves fuera del rol no
incrementan el conteo. `RoleDef.new(keyids, threshold)` devuelve
`Maybe.None` para un umbral inferior a uno. Cuando un rol no alcanza el
umbral, `InsufficientSignatures` informa el conteo verificado y el umbral
requerido.

El perfil TUF de Verum utiliza el esquema de canonicalización JSON (JCS)
RFC 8785. `verify_one_signature` admite cuatro esquemas de firma en Verum puro:

- `ed25519` — clave pública de 32 bytes (hex o PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) y firma hexadecimal de 64 bytes mediante
  `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — clave pública P-256 (hex o PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) y firma DER hexadecimal mediante
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` y `rsassa-pss-sha256` — `PUBLIC KEY` RSA en formato
  PEM (SubjectPublicKeyInfo) con módulo de al menos 2048 bits y firma
  hexadecimal (PSS utiliza SHA-256 para MGF1 y una sal de 32 bytes).

Los nombres de esquema no reconocidos devuelven `UnsupportedScheme`, y las
combinaciones incompatibles de tipo de clave y esquema devuelven `MalformedKey`.

Las funciones de más bajo nivel `core.security.sig.rsa` verifican PKCS#1
v1.5 y PSS con SHA-256, SHA-384 o SHA-512. `verify_pkcs1_v15` y
`verify_pss` reciben bytes de mensaje. Sus contrapartes `_prehashed` reciben
un resumen de la longitud exacta del hash seleccionado. Ambas funciones PSS
reciben una longitud de sal explícita.
[Verificación de roles](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
y [verificación RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Repositorios TUF locales {#local-tuf-repositories}

`TufKey` compara su tipo de clave, esquema y material de clave JSON mediante
`PartialEq`.

`core.security.tuf.repository.LocalRepository` lee metadatos y objetivos a
través de `core.io.file.read_async`. Una solicitud de la versión 2 de `root`
lee `metadata/2.root.json` en cualquiera de los modos de instantánea.
`timestamp` siempre utiliza `metadata/timestamp.json`. En modo de instantánea
consistente, una versión solicitada también prefija los nombres de los
metadatos `snapshot`, `targets` y delegados. `compose_metadata_url` sigue
las mismas reglas de nomenclatura para repositorios HTTP. Ambos transportes
aplican el límite de tamaño para el rol u objetivo solicitado.

Un error `NotFound` del sistema operativo se convierte en `RepoError.NotFound`
para metadatos o `RepoError.TargetNotFound` para un objetivo. Otros errores
de archivo permanecen como `RepoError.IoFailure`; los fallos de permisos y de
resolución de rutas no se notifican como contenido faltante. Los métodos no
requieren un contexto de sistema de archivos.

Pase un sobre `root.json` fijado por contenido a `parse_root_public` y luego
pase la raíz resultante a `trusted_state_new`. `rotate_root(&mut state, bytes)`
acepta exactamente la siguiente versión de raíz tras verificar la carga útil
firmada bajo el rol de la raíz anterior y el rol de la raíz propuesta. En
caso de fallo, `state.root_version()` sigue devolviendo la versión anterior.

`update(&mut state, &repository).await` autentica los metadatos de
`timestamp`, `snapshot` y `targets` de nivel superior.
`download_target(&state, &repository, &path)` obtiene las delegaciones
coincidentes según sea necesario. Cada padre proporciona las claves
autorizadas, el umbral de firmas y las restricciones de ruta para su hijo.
Una ruta puede coincidir con un glob firmado o con un prefijo SHA-256 de sus
bytes UTF-8. El cliente comprueba la longitud del objetivo descargado y los
hashes declarados antes de devolver sus bytes.

Para búsqueda sin conexión, `cache_delegated_targets` verifica un sobre
delegado firmado contra la instantánea confiable y su padre nombrado.
`lookup_target` utiliza los metadatos verificados ya presentes en el estado.
Las implementaciones de repositorio pueden devolver
`RepoError.NotFound { role, version }` para una revisión de metadatos
faltante.

Para una instantánea consistente, tanto `LocalRepository.fetch_target` como
`compose_target_url` anteponen el hash suministrado al nombre base del
objetivo. Por ejemplo, la ruta lógica `bin/café` se convierte en
`bin/<hash>.café`. Con las instantáneas consistentes deshabilitadas o sin un
hash suministrado, la ruta permanece como `bin/café`.

`repo_cache_insert` almacena una lista de bytes y su instante de inserción.
`repo_cache_lookup` devuelve una copia independiente mientras la entrada
esté dentro de su TTL, incluido el segundo de expiración. Una lectura
después de la expiración, antes de la marca de tiempo de inserción o desde
un bloqueo envenenado produce `Maybe.None`. El primer escritor que recupera
una caché envenenada reemplaza su contenido con la nueva entrada.

Fuentes: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (repositorios, composición de URL y `RepoCache`) y [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` y `lookup_target`; monte `parse_root_public`, `rotate_root` y `cache_delegated_targets` directamente desde `core.security.tuf.client`).

## Credenciales, OIDC y registros de transparencia {#credentials-oidc-transparency-log}

Tres módulos de seguridad de capa superior comparten credenciales, verificación de identidad federada y auditabilidad de solo adición entre `core.storage`, `core.cog` y `core.security`:

| Módulo | Rol | Superficie pública clave |
|---|---|---|
| `core.security.aws_credentials` | Autoridad única para material de credenciales de AWS IAM / STS compartida por `core.security.secrets.aws` y `core.storage.s3.signing` (Anillo 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` siempre muestra `AwsCredentials([redacted])` |
| `core.security.oidc` | Descubrimiento OpenID Connect (`/.well-known/openid-configuration`), obtención de JWKS con caché TTL y validación JWT RFC 8725 (Anillo 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Registro de transparencia de solo adición direccionado por teselas RFC 6962 / RFC 9162 con compromisos `SignedTreeHead` en Ed25519 y pruebas de consistencia (Anillo 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Firma y verificación de código sin claves a través de Rekor v2, certificados CSR de Fulcio, paquetes DSSE y vinculaciones de identidad OIDC | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Ceremonias de registro y autenticación de parte de confianza WebAuthn Nivel 3 / FIDO2 CTAP2 del lado del servidor con COSE_Key (Ed25519, EC2, RSA) y comprobaciones de atestación | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Contenedor de credenciales AWS redactado compartido por Secrets Manager y S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Opciones del verificador OIDC para publicación de confianza (coincidencia exacta de emisor + audiencia;
    // OidcAudience proporciona Single(Text) y OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Igualdad por valor y hash de OID X.509.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Enlaces rápidos {#quick-links}

### Primitivas fundacionales (Anillo 1.5 — fuera de `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/es/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128 bits), SHA-1 heredado
- [`core.mac`](/es/docs/stdlib/mac) — familia HMAC-SHA-2 + Poly1305
- [`core.random`](/es/docs/stdlib/random) — CSPRNG del SO (`core.random.secure`) +
  PRNG deterministas (`core.random.deterministic`)
- [`core.subtle`](/es/docs/stdlib/subtle) — comparación en tiempo constante
  (`constant_time`) + puesta a cero volátil de memoria (`zeroize`)

### Construcciones criptográficas en `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/es/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) y `argon2` (RFC 9106 Argon2id con perfiles OWASP 2024 y formato PHC)
- [`cipher`](/es/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/es/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/es/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), emparejamiento BLS12-381 + firmas umbral
- [`pq`](/es/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ poscuántico
- [`zk`](/es/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (seguro frente a computación cuántica)
- `hpke` — Cifrado híbrido de clave pública RFC 9180 (Modo Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — la primitiva
  detrás de ECH, MLS y Privacy Pass
- `sig` / `encrypt` — verificación de firmas RSA PKCS#1 v1.5 / PSS y
  cifrado RSA-OAEP para interoperabilidad heredada

### Primitivas de tokens y credenciales {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) con HS256/384/512
  y EdDSA; `alg:none` rechazado, confusión de algoritmos bloqueada por
  `JwtKey` tipado, comparación de firma en tiempo constante
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — el formato detrás de las
  passkeys WebAuthn, CWT y mDoc
- `webauthn` — verificación de parte confiable FIDO2 / WebAuthn Level 2
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) con decodificación de claves COSE, análisis de
  atestación CBOR, cumplimiento de `rpIdHash`/UP/UV/signCount y verificación
  de aserciones Ed25519/ECDSA/RSA
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); muestreo uniforme por
  rechazo, verificación antideriva de ventana ±, URI de aprovisionamiento `otpauth://`
- `password_hash` — formato modular PHC con backend PBKDF2-HMAC-SHA256;
  mínimo de 100k iteraciones, verificación en tiempo constante
- `token` — tokens de sesión/CSRF/OTP respaldados por CSPRNG (base64 seguro
  para URL, hexadecimal, numérico) con mínimo de 128 bits de entropía
- `merkle` — árbol de Merkle estilo CT RFC 6962; pruebas de inclusión con
  promoción de hoja impar (protegido contra CVE-2012-2459)

`password_hash`, `otp` y `token` obtienen sales, secretos y bytes aleatorios
frescos a través de `core.random.secure` (`fill_secure` / `fill_secure_array`)
respaldado por el CSPRNG del sistema operativo.

### Identidad, secretos y políticas {#identity-secrets-policy}

- [`spiffe`](/es/docs/stdlib/security/spiffe) — identidad de cargas de trabajo
- [`secrets`](/es/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/es/docs/stdlib/security/labels) — etiquetas en tiempo de ejecución y comparaciones de flujo
- [`regions`](/es/docs/stdlib/security/regions) — aislamiento basado en regiones
- [`capabilities`](/es/docs/stdlib/security/capabilities) — restricciones de capacidades y limitaciones de anotaciones

## Por dónde empezar {#where-to-start}

- **¿Nuevo en criptografía?** Lea primero la
  [descripción general](/es/docs/stdlib/security/overview) para conocer el
  contexto arquitectónico y el modelo de amenazas, y luego siga la guía de
  inicio rápido de la primitiva que necesite.
- **¿Construyendo TLS / QUIC?** Utilizará
  [`aead`](/es/docs/stdlib/security/aead),
  [`kdf`](/es/docs/stdlib/security/kdf),
  [`ecc`](/es/docs/stdlib/security/ecc) y
  [`pq`](/es/docs/stdlib/security/pq). La mayor parte del trabajo de TLS
  ocurre dentro de [`core.net.tls`](/es/docs/stdlib/net), que consume estos
  módulos como sus primitivas subyacentes.
- **¿Manejando PII / datos regulados?**
  [`labels`](/es/docs/stdlib/security/labels) describe las etiquetas en
  tiempo de ejecución y sus límites. Su aplicación debe hacer cumplir su
  propia política en registros, respuestas y otros límites de salida.
- **¿Ejecutando en Kubernetes?**
  [`spiffe`](/es/docs/stdlib/security/spiffe) le proporciona identidad de
  cargas de trabajo mediante SPIRE; [`secrets`](/es/docs/stdlib/security/secrets)
  le entrega secretos de Vault o de la nube.

## Guías relacionadas {#related-guides}

- [Guía práctica de seguridad](/es/docs/guides/security) — qué
  previene Verum por construcción y qué requiere disciplina del
  programador.
