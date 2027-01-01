---
sidebar_position: 1
title: "security — visión general"
description: "Primitivas de seguridad de Verum: criptografía, PKI, verificación de cadena de suministro, etiquetas de clasificación en tiempo de ejecución, regiones, control de permisos, identidad de cargas de trabajo y secretos."
status: partial
status_detail: "Abarca Ring 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Ring 5 (seguridad de dominio) y Ring 5.5 (clientes de integración). Las suites de conformidad del intérprete pasan en aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, primitivas de autenticación (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, submódulos de x509 (incluyendo ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa y encrypt.rsa_oaep, con cobertura parcial medida en kdf.argon2 (suites rápidas), sigstore.rekor, util.zeroize y webauthn.types; x509 validity_test, zk.stark.verifier y la paridad con AOT nativo requieren validación por separado."
locale: "es"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/es/docs/stdlib/security/overview"
---

# `core.security` — visión general {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — Biblioteca de seguridad consolidada en Verum puro**

El subárbol `core.security` es la capa de seguridad consolidada de Verum.
No existen pilas criptográficas paralelas ni capas intermedias en C FFI: TLS 1.3,
QUIC, SPIFFE, WebAuthn, Sigstore, TUF y los tokens a nivel de aplicación se
construyen todos sobre las mismas implementaciones en Verum puro.

Las primitivas a nivel de byte sin dependencias de políticas de confianza residen
debajo de este subárbol en Ring 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), mientras que los algoritmos criptográficos puros dentro de
`core.security` (`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`) también se
ubican en Ring 1.5 para que `core.net` y `core.cog` puedan consumirlos sin
dependencias ascendentes. Los clientes de red (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) se ubican en Ring 5.5 por encima de `core.net`.

## Principios de diseño {#design-principles}

### 1. Capa horizontal única, cero duplicación {#1-single-horizontal-layer-zero-duplication}

Las primitivas criptográficas viven una sola vez y se comparten entre protocolos
y código de usuario. Cuando QUIC sella un paquete, llama al mismo
`core.security.aead.chacha20_poly1305` utilizado por TLS 1.3 y el cifrado de
tokens de aplicación.

### 2. Claves y nonces de tamaño fijo {#2-fixed-size-keys-and-nonces}

Los tipos de clave y nonce son arreglos de bytes de tamaño fijo: `AesKey128` es
`[Byte; 16]`, `AesKey256` es `[Byte; 32]`, `ChaChaKey` es `[Byte; 32]` y los
nonces AEAD son `[Byte; 12]`. Las claves o nonces con tamaño incorrecto fallan en
la comprobación de tipos en lugar de truncarse silenciosamente o entrar en pánico
en tiempo de ejecución.

### 3. Tiempo constante por construcción {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Las primitivas de esta capa están implementadas en Verum puro y estructuradas a
nivel de código fuente para evitar fugas de temporización dependientes de secretos:

- sin ramas de flujo de control dependientes de secretos;
- sin búsquedas en memoria indexadas por secretos (con la excepción señalada de
  las tablas de búsqueda S-box de AES — véase
  [`cipher`](/es/docs/stdlib/security/cipher#side-channels));
- límites de iteración fijos;
- comparaciones seguras frente a temporización mediante
  [`core.subtle.constant_time.constant_time_eq`](/es/docs/stdlib/subtle).

Todos los algoritmos criptográficos se compilan directamente mediante VBC y
descenso nativo a LLVM sin bibliotecas C externas ni capas intermedias separadas
de aceleración por hardware. La verificación automática de generación de código en
tiempo constante aplicada por el compilador aún no está habilitada; véase
[`core.subtle`](/es/docs/stdlib/subtle).

### 4. Alineado con estándares {#4-standards-aligned}

Las implementaciones siguen estándares publicados y vectores de prueba de
respuesta conocida (el estado de ejecución por algoritmo entre el intérprete y
AOT se resume en [Estado en tiempo de ejecución](#runtime-status)):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (Registros de certificados / transparencia), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Mapa de módulos {#module-map}

```text
# Primitivas de bytes Ring 1.5 debajo de core.security:
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — CSPRNG seguro vs PRNG determinista  (stdlib/random)
#   core/subtle/  — comparación tiempo cte., puesta a 0 (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — Cifrado de bloques AES-128 / AES-256 (Ring 1.5)
│   └── chacha20.vr         — Cifrado de flujo ChaCha20 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Firmas Ed25519 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — ECDSA + ECDH NIST P-256 (Ring 1.5)
│   ├── x25519.vr           — ECDH Curve25519 (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — Emparejamiento BLS12-381, firmas agregadas y de umbral (Ring 1.5)
├── sig/
│   └── rsa.vr              — Verificación RSASSA-PKCS1-v1_5 y RSA-PSS (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — Cifrado de clave pública RSA-OAEP (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 sobre BLS12-381 (circuito, srs, demostrador, verificador, motor)
│   └── stark/              — Pruebas transparentes STARK + FRI (air, demostrador, verificador, motor)
├── x509/                   — Certificados X.509 DER, extensiones, validación de cadena/ruta,
│                             almacén de confianza, SPKI, SCT, clientes y verificador CRL/OCSP (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) y TOTP (RFC 6238)
├── password_hash.vr        — Formato modular PHC (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — Tokens aleatorios criptográficos (URL-safe, hex, numéricos)
├── hpke/                   — Cifrado híbrido de clave pública (RFC 9180)
├── merkle.vr               — Árbol binario de Merkle RFC 6962 y pruebas de inclusión
├── transparency_log.vr     — Registro de transparencia solo de anexión, puntos de control, pruebas de consistencia (Ring 5.5)
├── provenance.vr           — Envolturas DSSE, declaraciones in-toto, atestaciones SLSA Build L3
├── tuf/                    — The Update Framework (cliente, repositorio, verificación de roles; Ring 5.5)
├── sigstore/               — Verificación de firma sin claves (Fulcio, Rekor, puntos de control; Ring 5.5)
├── webauthn/               — Ceremonias de registro y autenticación FIDO2 / WebAuthn
├── oidc.vr                 — Descubrimiento OpenID Connect, caché JWKS, verificación de tokens (Ring 5.5)
├── spiffe/
│   ├── id.vr               — Análisis de URI SPIFFE (Ring 5)
│   ├── svid.vr             — Tipos X.509-SVID y JWT-SVID (Ring 5)
│   └── workload_api.vr     — Cliente SPIRE Workload API (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — Protocolo SecretStore (Ring 5.5)
│   ├── aws.vr              — Cliente AWS Secrets Manager (Ring 5.5)
│   ├── gcp.vr              — Cliente GCP Secret Manager (Ring 5.5)
│   └── vault.vr            — Cliente HashiCorp Vault KV v2 (Ring 5.5)
├── aws_credentials.vr      — Material compartido de credenciales AWS IAM / STS (Ring 5)
├── permission.vr           — Control de enrutador de permisos en tiempo de ejecución (`PermissionScope`, `check_permission`)
├── labels.vr               — Etiquetas de clasificación en tiempo de ejecución (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Modelo de cálculo de regiones de Tofte-Talpin
```

El módulo paraguas `core.security` reexporta `Sha256`, `Sha1`, `Blake3`,
`blake3`, `blake3_keyed`, `blake3_derive_key`, `HmacSha256`,
`hmac_sha256`, `hkdf_extract_sha256`, `hkdf_expand_sha256`,
`hkdf_sha256`, `HkdfError`, `constant_time_eq` y
`constant_time_compare`.

## Cómo elegir un módulo de seguridad {#choosing-a-security-module}

| Necesidad | Módulo(s) | Ring | Página dedicada |
| --- | --- | --- | --- |
| Cifrado autenticado (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Derivación de claves y hash de contraseñas (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Firmas digitales e intercambio de claves (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| KEM y firmas poscuánticas (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Poscuántico](./pq) |
| Pruebas de conocimiento cero (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Conocimiento cero](./zk) |
| Tokens, MFA, WebAuthn, HPKE, Merkle y cadena de suministro (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Primitivas de autenticación](./auth-primitives) |
| Identidad de cargas de trabajo (SVIDs SPIFFE / SPIRE) y almacenes de secretos en la nube | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Secretos](./secrets) |
| Controles de permisos en tiempo de ejecución, etiquetas IFC y tiempos de vida de regiones | `core.security.{permission, labels, regions}` | Ring 5 | [Capacidades](./capabilities) · [Etiquetas](./labels) · [Regiones](./regions) |

## Inicio rápido {#quick-start}

```verum
mount core.collections.list.{List};
mount core.security.{Sha256, hmac_sha256, hkdf_sha256, constant_time_eq};

fn main() {
    let payload: [Byte; 5] = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let digest = Sha256.digest(&payload[..]);

    let key: [Byte; 4] = [0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8];
    let tag_a = hmac_sha256(&key[..], &digest[..]);
    let tag_b = hmac_sha256(&key[..], &digest[..]);
    assert(constant_time_eq(&tag_a[..], &tag_b[..]));

    let mut derived: List<Byte> = List.new();
    let salt: [Byte; 0] = [];
    let info: [Byte; 4] = [0x76_u8, 0x31_u8, 0x2D_u8, 0x6B_u8];
    hkdf_sha256(&salt[..], &key[..], &info[..], 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);
    print(f"security quick start ok: {derived.len()}B\n");
}
```

## Mapa de documentación {#documentation-map}

### Primitivas criptográficas {#cryptographic-primitives}

- [**`kdf`**](/es/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC y Argon2id
- [**`cipher`**](/es/docs/stdlib/security/cipher) — AES-128 / AES-256 y ChaCha20
- [**`aead`**](/es/docs/stdlib/security/aead) — AES-GCM y ChaCha20-Poly1305
- [**`ecc`**](/es/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF y BLS12-381
- [**`pq`**](/es/docs/stdlib/security/pq) — ML-KEM, ML-DSA y SLH-DSA (SPHINCS+)
- [**`zk`**](/es/docs/stdlib/security/zk) — Halo2 + KZG10 y STARK + FRI

### Autenticación, tokens y primitivas de nivel superior {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/es/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, `password_hash` PHC (PBKDF2 + Argon2id), HPKE y pruebas de Merkle

### Debajo de este módulo — primitivas de bytes {#below-this-module-byte-primitives}

- [**`core.hash`**](/es/docs/stdlib/hash) — resúmenes agrupados por garantía: checksum / rápido / cripto / heredado
- [**`core.mac`**](/es/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} y Poly1305
- [**`core.random`**](/es/docs/stdlib/random) — CSPRNG seguro frente a PRNG determinista
- [**`core.subtle`**](/es/docs/stdlib/subtle) — comparación en tiempo constante y puesta a cero volátil

### Identidad, secretos y políticas {#identity-secrets-and-policy}

- [**`spiffe`**](/es/docs/stdlib/security/spiffe) — identidad de cargas de trabajo (SPIFFE / SPIRE)
- [**`secrets`**](/es/docs/stdlib/security/secrets) — backends de secretos AWS, GCP y Vault
- [**`capabilities`**](/es/docs/stdlib/security/capabilities) — `core.security.permission`, capacidades a nivel de valor y límites de anotaciones del compilador
- [**`labels`**](/es/docs/stdlib/security/labels) — etiquetas de clasificación en tiempo de ejecución y comparaciones de flujo
- [**`regions`**](/es/docs/stdlib/security/regions) — modelo de cálculo de regiones de Tofte-Talpin

## Cobertura de suites de cifrado TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Cada suite de cifrado TLS 1.3 negociada por QUIC se compone directamente a
partir de primitivas de Ring 1.5:

| Suite de cifrado | Hash | KDF | AEAD | Intercambio de claves |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/es/docs/stdlib/hash) | [`hkdf_sha256`](/es/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/es/docs/stdlib/security/aead) | [`x25519`](/es/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/es/docs/stdlib/hash) | [`hkdf_sha384`](/es/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/es/docs/stdlib/security/aead) | [`x25519`](/es/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/es/docs/stdlib/hash) | [`hkdf_sha256`](/es/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/es/docs/stdlib/security/aead) | [`x25519`](/es/docs/stdlib/security/ecc) |

*(También se negocia ECDHE NIST P-256 mediante `NamedGroup.Secp256r1`; el híbrido poscuántico `X25519MLKEM768` puede componerse manualmente usando [`ml_kem`](/es/docs/stdlib/security/pq) de Ring 5 + `x25519` + `hkdf_sha256`, y aún no está conectado a la negociación de `core.net.tls13`.)*

## Modelo de amenazas y límites {#threat-model-and-boundaries}

- **Compromiso del extremo.** La criptografía en proceso no puede defender frente
  a un anfitrión comprometido ni frente a un volcado de memoria de proceso.
  Almacene las claves raíz en backends KMS/HSM externos mediante
  [`secrets`](/es/docs/stdlib/security/secrets).
- **Canales laterales físicos.** Los ataques de consumo energético,
  electromagnéticos y de inyección de fallos quedan fuera del alcance del software.
- **Claves de un solo uso y nonces.** Nunca reutilice una clave Poly1305 ni un
  par AEAD `(key, nonce)`.
- **Fuente de entropía.** La aleatoriedad criptográfica debe proceder de
  [`core.random.secure`](/es/docs/stdlib/random), nunca de
  `core.random.deterministic`.

## Estado en tiempo de ejecución {#runtime-status}

| Primitiva | Estado | Notas |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Parcial | Verum puro; `Sha256.digest` coincide con los vectores FIPS 180-4 bajo el intérprete. La ejecución nativa AOT tiene límites de representación en arreglos fijos y requiere validación por separado por algoritmo; véase [`core.hash`](/es/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Verum puro | Esponja Keccak-f[1600] en Verum puro compatible con `Sha3_256`, `Sha3_512`, `Shake128` y `Shake256` (compartida con ML-KEM, ML-DSA y SLH-DSA). |
| SHA-1 (heredado) | Intérprete | Verum puro (`core.hash.legacy.sha1`); solo para interoperabilidad con protocolos heredados. |
| BLAKE3 | Intérprete | Verum puro (`core.hash.crypto.blake3`); modos sin clave, con clave, KDF y XOF. |
| HMAC-SHA-{1, 256, 384, 512} | Parcial | Verum puro; `hmac_sha256` supera los vectores RFC 4231 bajo el intérprete; AOT nativo requiere validación por separado. Véase [HMAC](/es/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Parcial / Verum puro | Verum puro en `hkdf.vr`, `pbkdf2.vr` y `argon2.vr` (Argon2id RFC 9106 + BLAKE2b); véase [`kdf`](/es/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (cifrado de bloques) | Ambos niveles | Referencia en Verum puro verificada frente a vectores FIPS 197 C.1 / C.3 en intérprete y AOT. |
| AES-GCM | Intérprete | Ruta de nonce de 12 bytes verificada bajo el intérprete; AOT nativo encuentra actualmente límites de descenso en campos de arreglos de bytes empaquetados. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Intérprete | Implementaciones en Verum puro según RFC 8439 verificadas bajo el intérprete; AOT nativo comparte límites de descenso de arreglos empaquetados. |
| Ed25519 / P-256 / ECVRF / X25519 | Verum puro + intrínseco X25519 | Ed25519, P-256 y ECVRF están en Verum puro en `core/security/ecc/`; X25519 delega la multiplicación escalar a `@intrinsic("verum.x25519.scalar_mult")` y reproduce los vectores RFC 7748 en el intérprete. |
| BLS12-381 | Verum puro | Aritmética de Montgomery CIOS en Verum puro, torre `F_{p^2} → F_{p^6} → F_{p^12}`, emparejamiento Ate óptimo, hash a curva SSWU RFC 9380, agregación y combinación por umbral Shamir (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Parcial | La verificación (`core/security/sig/rsa.vr`) cuenta con cobertura parcial en ambos niveles; el cifrado OAEP reside en `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Verum puro | Implementaciones en Verum puro según FIPS 203, FIPS 204 y FIPS 205 bajo `core/security/pq/`. |
| Halo2 + KZG10 y STARK + FRI | Verum puro | Motores en Verum puro bajo `core/security/zk/halo2/` y `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Parcial | Módulos en Verum puro bajo `core/security/`; las suites de conformidad del intérprete pasan para los submódulos de `x509` (incluyendo `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` y `provenance`, mientras que `sigstore/rekor`, `webauthn/types` y `x509/validity_test` permanecen sin verificar. |
| Labels / JWT / Primitivas de autenticación | Parcial | Las suites de conformidad del intérprete pasan para `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` y `regions`; la paridad con AOT nativo requiere validación por separado. |

## Véase también {#see-also}

- [Guía de seguridad](/es/docs/guides/security) — prácticas de seguridad en aplicaciones
- [Seguridad de memoria CBGR](/es/docs/language/cbgr) — modelo de referencias de tres niveles
- [Contratos y verificación](/es/docs/verification/contracts) — anotaciones formales de contratos
- [`core.net`](/es/docs/stdlib/net) — consumidores de TLS 1.3, QUIC y HTTP/3
