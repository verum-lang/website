---
sidebar_position: 2
title: security
description: La biblioteca estándar de seguridad — primitivas criptográficas, etiquetas de clasificación en tiempo de ejecución, identidad de cargas de trabajo, secretos y regiones.
status: regression-only
locale: "es"
canonicalId: "stdlib/security"
canonicalSha256: "984b720c8316b7be"
slug: "/es/docs/stdlib/security"
---

# `core.security` {#core-security}

La biblioteca estándar de seguridad de Verum es un subárbol consolidado que abarca:

- **Primitivas criptográficas** — funciones hash (familia SHA-2 + BLAKE3 +
  CRC-32/32C/XXH64/MurmurHash3 no criptográficos), MAC, KDF (HKDF +
  PBKDF2), cifrados simétricos, AEAD, criptografía de curvas elípticas
  (Ed25519, X25519, P-256, ECVRF, emparejamientos BLS12-381), poscuántica
  (ML-KEM, ML-DSA, SPHINCS+), HPKE (RFC 9180) y sistemas de pruebas de
  conocimiento cero (Halo2 + KZG10, STARK + FRI).
- **Primitivas de autenticación de alto nivel** — JWT (RFC 7519/7515), COSE
  (RFC 9052), TOTP/HOTP (RFC 4226/6238), hash de contraseñas con formato
  modular PHC y tokens CSPRNG de sesión/CSRF/OTP.
- **Integridad y procedencia** — árboles de Merkle (estilo CT de RFC 6962)
  y verificador de identidad de servidor X.509 + RFC 6125.
- **Etiquetas de clasificación en tiempo de ejecución** y comparaciones explícitas de flujo.
- **Identidad de cargas de trabajo** (SPIFFE / SPIRE).
- **Almacenes de secretos** (HashiCorp Vault, AWS Secrets Manager, GCP
  Secret Manager).
- **Aislamiento basado en regiones** — referencias `&'r T` sin sobrecarga.

Para ver el mapa completo y el contexto arquitectónico, comience por la
**[descripción general de seguridad](/es/docs/stdlib/security/overview)**.

## Identidad de certificados, rutas y revocación {#certificate-identity-paths-and-revocation}

`parse_certificate` conserva los bytes del certificado, el `TBSCertificate`
firmado y la firma. Clonar un `X509Certificate` comparte su resultado de análisis
inmutable. `verify_server_identity` hace coincidir nombres DNS con los nombres
alternativos del sujeto DNS y literales IP con entradas IP. Una entrada DNS que
contiene una dirección IP no puede satisfacer una referencia IP.

`build_paths` devuelve cadenas candidatas que terminan en un ancla del almacén
de confianza proporcionado. Los llamadores deben validar la cadena seleccionada.
`build_ocsp_request` codifica el número de serie hoja y los hashes del nombre
codificado del sujeto del emisor y de la cadena de bits de la clave pública. Los
analizadores de respuestas OCSP y CRL devuelven actualmente errores. Por lo tanto,
la comprobación de revocación con fallo estricto no puede establecer un estado
válido a partir de una respuesta obtenida. Un bloqueo de caché CRL envenenado
devuelve `CrlOperationError.CachePoisoned`.

Las atestaciones WebAuthn packed y FIDO U2F verifican la firma utilizando la
credencial o el certificado de atestación hoja, según lo especificado por el formato.
El llamador comprueba la cadena de certificados de atestación frente a sus raíces
de confianza configuradas. La atestación de Apple devuelve `WebAuthnError.InvalidAttestation`
porque su nonce de certificado y la vinculación de clave de credencial no son compatibles.

`core.security.x509.SpkiRsaPublicKey` representa los componentes RSA decodificados
de `SubjectPublicKeyInfo`. El verificador de firmas toma el tipo separado
`core.security.sig.rsa.RsaPublicKey`.

## Identificadores de objeto X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` almacena una secuencia ordenada de valores de arco
`UInt32`. `Oid.from` copia el slice proporcionado. Sus implementaciones de
`PartialEq` y `Eq` comparan la secuencia completa. Su implementación de `Hash`
utiliza el hash canónico de `List`, incluyendo la longitud de la secuencia y cada
arco. Los identificadores asignados por separado con arcos iguales se comparan como
iguales y alimentan los mismos valores en un hasher. Las funciones genéricas pueden
requerir estos protocolos.

## Igualdad de valores de procedencia {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` y
`SlsaProvenance` implementan `PartialEq`. Utilizan igualdad de valores JSON
para las anotaciones y los parámetros de compilación.

## Firmas de roles TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` comprueba los bytes
canónicos del miembro `signed` de la envolvente frente a un `RoleDef` y un mapa
de claves de confianza. Cada identificador de clave autorizado cuenta una vez tras
una verificación exitosa. Las firmas repetidas y las claves fuera del rol no
incrementan el recuento. `RoleDef.new(keyids, threshold)` devuelve `Maybe.None`
para un umbral inferior a uno. Cuando un rol no alcanza el mínimo,
`InsufficientSignatures` informa el recuento verificado y el umbral requerido.

El perfil TUF de Verum utiliza el esquema de canonicalización JSON (JCS) RFC 8785.
Para RSA, el valor `public` de la clave contiene un `PUBLIC KEY` PEM
(`SubjectPublicKeyInfo`), el módulo tiene al menos 2048 bits y la firma es
hexadecimal. Los esquemas compatibles son `rsassa-pkcs1v15-sha256` y
`rsassa-pss-sha256`. PSS utiliza SHA-256 para MGF1 y una sal de 32 bytes.
`verify_one_signature` devuelve `UnavailableVerifier` para Ed25519 y P-256.

Las funciones de bajo nivel `core.security.sig.rsa` verifican PKCS#1 v1.5 y
PSS con SHA-256, SHA-384 o SHA-512. `verify_pkcs1_v15` y `verify_pss`
toman bytes de mensaje. Sus contrapartes `_prehashed` toman un resumen de la
longitud exacta del hash seleccionado. Ambas funciones PSS toman una longitud de sal explícita.
[Verificación de roles](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
y [verificación RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Repositorios TUF locales {#local-tuf-repositories}

`TufKey` compara su tipo de clave, esquema y material de clave JSON mediante
`PartialEq`.

`core.security.tuf.repository.LocalRepository` lee metadatos y objetivos a través
de `core.io.file.read_async`. Una solicitud de la versión 2 de root lee
`metadata/2.root.json` en cualquiera de los modos de instantánea. Timestamp siempre
usa `metadata/timestamp.json`. En el modo de instantánea consistente, una versión
solicitada también prefija los nombres de snapshot, targets y metadatos delegados.
`compose_metadata_url` sigue las mismas reglas de nomenclatura para repositorios HTTP.
Ambos transportes aplican el límite de tamaño para el rol u objetivo solicitado.

Un error `NotFound` del sistema operativo se convierte en `RepoError.NotFound` para
metadatos o `RepoError.TargetNotFound` para un objetivo. Otros errores de archivo
permanecen como `RepoError.IoFailure`; los fallos de permisos y resolución de rutas
no se notifican como contenido ausente. Los métodos no requieren un contexto de
sistema de archivos.

Pase una envolvente `root.json` fijada por contenido a `parse_root_public` y luego
pase la raíz resultante a `trusted_state_new`. `rotate_root(&mut state, bytes)`
acepta exactamente la siguiente versión de raíz tras verificar la carga útil firmada
bajo el rol de la raíz anterior y el rol de la raíz propuesta. En caso de fallo,
`state.root_version()` continúa devolviendo la versión anterior.

`update(&mut state, &repository).await` autentica los metadatos de timestamp,
snapshot y targets de nivel superior. `download_target(&state, &repository, &path)`
obtiene las delegaciones coincidentes según sea necesario. Cada padre proporciona las
claves autorizadas, el umbral de firmas y las restricciones de ruta para su hijo.
Una ruta puede coincidir con un glob firmado o un prefijo SHA-256 de sus bytes UTF-8.
El cliente comprueba la longitud y los hashes declarados del objetivo descargado antes
de devolver sus bytes.

Para búsqueda sin conexión, `cache_delegated_targets` verifica una envolvente
delegada firmada frente a la instantánea de confianza y su padre nombrado. `lookup_target`
utiliza los metadatos verificados ya presentes en el estado. Las implementaciones de
repositorio pueden devolver `RepoError.NotFound { role, version }` para una
revisión de metadatos ausente.

Para una instantánea consistente, tanto `LocalRepository.fetch_target` como
`compose_target_url` anteponen el hash suministrado al nombre base del objetivo.
Por ejemplo, la ruta lógica `bin/café` se convierte en `bin/<hash>.café`. Con las
instantáneas consistentes deshabilitadas o sin hash suministrado, la ruta permanece
como `bin/café`.

`repo_cache_insert` almacena una lista de bytes y su instante de inserción.
`repo_cache_lookup` devuelve una copia independiente mientras la entrada esté dentro
de su TTL, incluido el segundo de expiración. Una lectura tras la expiración, antes
de la marca temporal de inserción o desde un bloqueo envenenado produce `Maybe.None`.
El primer escritor que recupera una caché envenenada reemplaza su contenido por la nueva entrada.

Fuente: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr).

## Enlaces rápidos {#quick-links}

### Primitivas criptográficas {#cryptographic-primitives}

- [`hash`](/es/docs/stdlib/hash) — SHA-256/384/512, BLAKE3,
  CRC-32/32C, XXH64, MurmurHash3 (32 + 128 bits)
- [`mac`](/es/docs/stdlib/mac) — familia HMAC-SHA + Poly1305
- [`kdf`](/es/docs/stdlib/security/kdf) — HKDF + PBKDF2 (HMAC-SHA256/384/512)
- [`cipher`](/es/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/es/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/es/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), emparejamientos BLS12-381 + firmas umbral
- [`pq`](/es/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ poscuántica
- [`zk`](/es/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (seguro ante computación cuántica)
- `hpke` — Cifrado híbrido de clave pública RFC 9180 (Modo Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — la primitiva
  detrás de ECH, MLS y Privacy Pass
- [`util`](/es/docs/stdlib/subtle) — operaciones en tiempo constante, puesta a cero y RNG

### Primitivas de tokens y credenciales {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) con HS256/384/512
  y EdDSA; `alg:none` rechazado, confusión de algoritmos bloqueada por
  `JwtKey` tipado y comparación de firmas en tiempo constante
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — el formato detrás de las
  llaves de acceso WebAuthn, CWT y mDoc
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); muestreo por rechazo
  uniforme, verificación antideriva ±ventana y URI de aprovisionamiento `otpauth://`
- `password_hash` — formato modular PHC con backend PBKDF2-HMAC-SHA256;
  mínimo de 100k iteraciones y verificación en tiempo constante
- `token` — tokens de sesión/CSRF/OTP respaldados por CSPRNG (base64
  seguro para URL, hexadecimal, numérico) con mínimo de 128 bits de entropía
- `merkle` — árbol de Merkle estilo CT de RFC 6962; pruebas de inclusión con
  promoción de hojas impares (protegido contra CVE-2012-2459)

:::caution{title="Todo lo que requiere aleatoriedad fresca se detiene en el Nivel 0"}
Comprobado. Tres de los módulos anteriores no pueden producir un valor
bajo el intérprete, y fallan en el punto donde solicitan bytes
aleatorios:

```text
Pbkdf2Sha256Hasher.with_defaults().hash(pw)  →  [xmod-unresolved]
otp.generate_secret(20)                      →  [xmod-unresolved]
token.generate_bytes(16)                     →  [xmod-unresolved]

Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

`random.secure.fill_secure` en sí funciona correctamente — llamado directamente desde su
propio programa rellena un búfer de manera correcta, 4 de 4 bytes distintos de cero. Lo que
no se resuelve es la llamada de un módulo de la biblioteca estándar a otro,
por lo que una sal, un secreto OTP y un token de sesión fallan al generarse
en lugar de generarse de forma deficiente. El mismo pánico detiene los tokens
de dirección QUIC y las claves de reinicio sin estado.

**Interprete esto como «no puede ejecutarse», no como «se ejecuta de forma débil».** Nada aquí produce
un valor de baja entropía; la llamada aborta. `rsa_oaep.mgf1_sha1`, que no necesita
aleatoriedad fresca, funciona — por lo que el fallo sigue exactamente la dependencia
de aleatoriedad.
:::

### Identidad, secretos y políticas {#identity-secrets-policy}

- [`spiffe`](/es/docs/stdlib/security/spiffe) — identidad de cargas de trabajo
- [`secrets`](/es/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/es/docs/stdlib/security/labels) — etiquetas en tiempo de ejecución y comparaciones de flujo
- [`regions`](/es/docs/stdlib/security/regions) — aislamiento basado en regiones
- [`capabilities`](/es/docs/stdlib/security/capabilities) — restricciones de capacidades y limitaciones de anotación

## Por dónde empezar {#where-to-start}

- **¿Es nuevo en criptografía?** Lea primero la
  [descripción general](/es/docs/stdlib/security/overview) para conocer
  el contexto arquitectónico y el modelo de amenazas, y luego siga el inicio rápido
  de la primitiva que necesite.
- **¿Construye TLS / QUIC?** Utilizará
  [`aead`](/es/docs/stdlib/security/aead),
  [`kdf`](/es/docs/stdlib/security/kdf),
  [`ecc`](/es/docs/stdlib/security/ecc) y
  [`pq`](/es/docs/stdlib/security/pq). La mayor parte del trabajo de TLS ocurre dentro de
  [`core.net.tls`](/es/docs/stdlib/net), que consume estos módulos como sus
  primitivas subyacentes.
- **¿Maneja PII o datos regulados?**
  [`labels`](/es/docs/stdlib/security/labels) describe las etiquetas en tiempo de ejecución
  y sus límites. Su aplicación debe aplicar su propia política en
  registros, respuestas y otros límites de salida.
- **¿Ejecuta en Kubernetes?**
  [`spiffe`](/es/docs/stdlib/security/spiffe) le proporciona identidad de cargas de trabajo
  mediante SPIRE; [`secrets`](/es/docs/stdlib/security/secrets)
  le entrega secretos de Vault o de la nube.

## Guías relacionadas {#related-guides}

- [Guía práctica de seguridad](/es/docs/guides/security) — qué
  previene Verum por construcción y qué requiere disciplina
  por parte del programador.
