---
sidebar_position: 1
title: "security — visão geral"
description: "Primitivas de segurança de Verum — criptografia, PKI, verificação da cadeia de suprimentos, tags de classificação em tempo de execução, regiões, controle de permissões, identidade de carga de trabalho e segredos."
status: partial
status_detail: "Abrange o Anel 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), o Anel 5 (segurança de domínio) e o Anel 5.5 (clientes de integração). As suítes de conformidade no interpretador passam em aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, primitivas de autenticação (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, submódulos x509 (incluindo ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa e encrypt.rsa_oaep, com cobertura parcial medida em kdf.argon2 (suítes rápidas), sigstore.rekor, util.zeroize e webauthn.types; x509 validity_test, zk.stark.verifier e a paridade com AOT nativo exigem validação separada."
locale: "pt-br"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/pt-br/docs/stdlib/security/overview"
---

# `core.security` — visão geral {#core-security-overview}

**Anel 1.5 (`byte-primitive`) / Anel 5 (`domain`) / Anel 5.5 (`integration-client`) — Biblioteca de segurança consolidada em Verum puro**

A subárvore `core.security` é a camada de segurança consolidada de Verum.
Não há pilhas criptográficas paralelas nem shims FFI em C: TLS 1.3, QUIC,
SPIFFE, WebAuthn, Sigstore, TUF e tokens em nível de aplicação apoiam-se
todos nas mesmas implementações em Verum puro.

Primitivas em nível de bytes sem dependências de política de confiança residem
abaixo dessa subárvore no Anel 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), enquanto algoritmos criptográficos puros dentro de
`core.security` (`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`) também
ficam no Anel 1.5 para que `core.net` e `core.cog` possam consumi-los sem
dependências ascendentes. Clientes em rede (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) ficam no Anel 5.5 acima de `core.net`.

## Princípios de design {#design-principles}

### 1. Camada horizontal única, zero duplicação {#1-single-horizontal-layer-zero-duplication}

As primitivas criptográficas residem uma única vez e são compartilhadas entre
protocolos e código de usuário. Quando o QUIC sela um pacote, ele chama o mesmo
`core.security.aead.chacha20_poly1305` usado pelo TLS 1.3 e pela cifragem de
tokens de aplicação.

### 2. Chaves e nonces de tamanho fixo {#2-fixed-size-keys-and-nonces}

Os tipos de chave e nonce são arrays de bytes de tamanho fixo: `AesKey128` é
`[Byte; 16]`, `AesKey256` é `[Byte; 32]`, `ChaChaKey` é `[Byte; 32]` e nonces
AEAD são `[Byte; 12]`. Chaves ou nonces de tamanho incorreto falham na
verificação de tipos em vez de truncar silenciosamente ou entrar em pânico em
tempo de execução.

### 3. Tempo constante por construção {#3-constant-time-by-construction-with-hardware-accel-for-perf}

As primitivas nesta camada são implementadas em Verum puro e estruturadas no
nível de código-fonte para evitar vazamentos de temporização dependentes de
segredos:

- sem desvios de fluxo de controle dependentes de segredos;
- sem buscas em memória indexadas por segredos (com a exceção observada das
  consultas à tabela S-box de AES — consulte
  [`cipher`](/pt-br/docs/stdlib/security/cipher#side-channels));
- limites fixos de iteração;
- comparações seguras contra temporização via
  [`core.subtle.constant_time.constant_time_eq`](/pt-br/docs/stdlib/subtle).

Todos os algoritmos criptográficos compilam diretamente por meio de VBC e
lowering nativo para LLVM sem bibliotecas C externas nem shims separados de
aceleração por hardware. A verificação automática em tempo constante imposta
pelo compilador ainda não está habilitada; consulte
[`core.subtle`](/pt-br/docs/stdlib/subtle).

### 4. Alinhado aos padrões {#4-standards-aligned}

As implementações seguem padrões publicados e vetores de teste de resposta
conhecida (o status de execução por algoritmo nos níveis do interpretador e AOT
está resumido em [Status em tempo de execução](#runtime-status)):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (Logs de Certificado / Transparência), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Mapa de módulos {#module-map}

```text
# Primitivas de bytes do Anel 1.5 abaixo de core.security:
#   core/hash/    — checksum / rápido / cripto / legado  (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305   (stdlib/mac)
#   core/random/  — CSPRNG seguro vs PRNG determinístico (stdlib/random)
#   core/subtle/  — comparação em tempo constante, zeração (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Anel 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Anel 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Anel 5)
├── cipher/
│   ├── aes.vr              — Cifra de bloco AES-128 / AES-256 (Anel 1.5)
│   └── chacha20.vr         — Cifra de fluxo ChaCha20 (Anel 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Anel 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Anel 1.5)
├── ecc/
│   ├── ed25519.vr          — Assinaturas Ed25519 (RFC 8032, Anel 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Anel 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Anel 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Anel 1.5)
│   └── bls12_381.vr        — Emparelhamento BLS12-381, assinaturas agregadas e de limiar (Anel 1.5)
├── sig/
│   └── rsa.vr              — Verificação RSASSA-PKCS1-v1_5 e RSA-PSS (Anel 5)
├── encrypt/
│   └── rsa_oaep.vr         — Cifragem de chave pública RSA-OAEP (Anel 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Anel 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Anel 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Anel 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 sobre BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — Provas transparentes STARK + FRI (air, prover, verifier, engine)
├── x509/                   — Certificados DER X.509, extensões, validação de cadeia/caminho,
│                             trust store, SPKI, SCT, clientes e verificador CRL/OCSP (Anel 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) e TOTP (RFC 6238)
├── password_hash.vr        — Formato modular PHC (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — Tokens aleatórios criptográficos (URL-safe, hex, numérico)
├── hpke/                   — Cifragem Híbrida de Chave Pública (RFC 9180)
├── merkle.vr               — Árvore de Merkle binária RFC 6962 e provas de inclusão
├── transparency_log.vr     — Log de transparência append-only, checkpoints, provas de consistência (Anel 5.5)
├── provenance.vr           — Envelopes DSSE, declarações in-toto, atestações SLSA Build L3
├── tuf/                    — The Update Framework (cliente, repositório, verificação de papéis; Anel 5.5)
├── sigstore/               — Verificação de assinatura keyless (Fulcio, Rekor, checkpoints; Anel 5.5)
├── webauthn/               — Cerimônias de registro e autenticação FIDO2 / WebAuthn
├── oidc.vr                 — Descoberta OpenID Connect, cache JWKS, verificação de token (Anel 5.5)
├── spiffe/
│   ├── id.vr               — Análise de URI SPIFFE (Anel 5)
│   ├── svid.vr             — Tipos X.509-SVID e JWT-SVID (Anel 5)
│   └── workload_api.vr     — Cliente da API de Carga de Trabalho SPIRE (Anel 5.5)
├── secrets/
│   ├── core_protocol.vr    — Protocolo SecretStore (Anel 5.5)
│   ├── aws.vr              — Cliente AWS Secrets Manager (Anel 5.5)
│   ├── gcp.vr              — Cliente GCP Secret Manager (Anel 5.5)
│   └── vault.vr            — Cliente HashiCorp Vault KV v2 (Anel 5.5)
├── aws_credentials.vr      — Material compartilhado de credenciais AWS IAM / STS (Anel 5)
├── permission.vr           — Controle do roteador de permissões em tempo de execução (`PermissionScope`, `check_permission`)
├── labels.vr               — Tags de classificação em tempo de execução (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Modelo de cálculo de regiões Tofte-Talpin
```

O guarda-chuva `core.security` reexporta `Sha256`, `Sha1`, `Blake3`, `blake3`,
`blake3_keyed`, `blake3_derive_key`, `HmacSha256`, `hmac_sha256`,
`hkdf_extract_sha256`, `hkdf_expand_sha256`, `hkdf_sha256`, `HkdfError`,
`constant_time_eq` e `constant_time_compare`.

## Escolhendo um módulo de segurança {#choosing-a-security-module}

| Necessidade | Módulo(s) | Ring | Página dedicada |
| --- | --- | --- | --- |
| Cifragem autenticada (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Derivação de chaves e hash de senhas (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Assinaturas digitais e troca de chaves (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| KEM e assinaturas pós-quânticas (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Pós-quântica](./pq) |
| Provas de conhecimento zero (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Conhecimento zero](./zk) |
| Tokens, MFA, WebAuthn, HPKE, Merkle e cadeia de suprimentos (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Primitivas de autenticação](./auth-primitives) |
| Identidade de carga de trabalho (SVIDs SPIFFE / SPIRE) e cofres de segredos em nuvem | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Segredos](./secrets) |
| Controles de permissão em tempo de execução, rótulos IFC e tempos de vida de regiões | `core.security.{permission, labels, regions}` | Ring 5 | [Capacidades](./capabilities) · [Rótulos](./labels) · [Regiões](./regions) |

## Início rápido {#quick-start}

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

## Mapa da documentação {#documentation-map}

### Primitivas criptográficas {#cryptographic-primitives}

- [**`kdf`**](/pt-br/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC e Argon2id
- [**`cipher`**](/pt-br/docs/stdlib/security/cipher) — AES-128 / AES-256 e ChaCha20
- [**`aead`**](/pt-br/docs/stdlib/security/aead) — AES-GCM e ChaCha20-Poly1305
- [**`ecc`**](/pt-br/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF e BLS12-381
- [**`pq`**](/pt-br/docs/stdlib/security/pq) — ML-KEM, ML-DSA e SLH-DSA (SPHINCS+)
- [**`zk`**](/pt-br/docs/stdlib/security/zk) — Halo2 + KZG10 e STARK + FRI

### Autenticação, tokens e primitivas de mais alto nível {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/pt-br/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, `password_hash` PHC (PBKDF2 + Argon2id), HPKE e provas de Merkle

### Abaixo deste módulo — primitivas de bytes {#below-this-module-byte-primitives}

- [**`core.hash`**](/pt-br/docs/stdlib/hash) — digests agrupados por garantia: checksum / rápido / cripto / legado
- [**`core.mac`**](/pt-br/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} e Poly1305
- [**`core.random`**](/pt-br/docs/stdlib/random) — CSPRNG seguro vs PRNG determinístico
- [**`core.subtle`**](/pt-br/docs/stdlib/subtle) — comparação em tempo constante e zeração volátil

### Identidade, segredos e política {#identity-secrets-and-policy}

- [**`spiffe`**](/pt-br/docs/stdlib/security/spiffe) — identidade de carga de trabalho (SPIFFE / SPIRE)
- [**`secrets`**](/pt-br/docs/stdlib/security/secrets) — backends de segredos AWS, GCP e Vault
- [**`capabilities`**](/pt-br/docs/stdlib/security/capabilities) — `core.security.permission`, capacidades em nível de valor e fronteiras de anotações do compilador
- [**`labels`**](/pt-br/docs/stdlib/security/labels) — tags de classificação em tempo de execução e comparações de fluxo
- [**`regions`**](/pt-br/docs/stdlib/security/regions) — modelo de cálculo de regiões Tofte-Talpin

## Cobertura de suítes de cifras TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Toda suíte de cifras TLS 1.3 negociada pelo QUIC compõe-se diretamente a partir
de primitivas do Anel 1.5:

| Suíte de cifras | Hash | KDF | AEAD | Troca de chaves |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/pt-br/docs/stdlib/hash) | [`hkdf_sha256`](/pt-br/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/pt-br/docs/stdlib/security/aead) | [`x25519`](/pt-br/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/pt-br/docs/stdlib/hash) | [`hkdf_sha384`](/pt-br/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/pt-br/docs/stdlib/security/aead) | [`x25519`](/pt-br/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/pt-br/docs/stdlib/hash) | [`hkdf_sha256`](/pt-br/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/pt-br/docs/stdlib/security/aead) | [`x25519`](/pt-br/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE também é negociado via `NamedGroup.Secp256r1`; o híbrido pós-quântico `X25519MLKEM768` pode ser composto manualmente usando [`ml_kem`](/pt-br/docs/stdlib/security/pq) do Anel 5 + `x25519` + `hkdf_sha256`, e ainda não está conectado à negociação de `core.net.tls13`.)*

## Modelo de ameaças e fronteiras {#threat-model-and-boundaries}

- **Comprometimento do endpoint.** A criptografia em processo não consegue
  defender contra um hospedeiro comprometido ou despejo de memória do processo.
  Armazene chaves raiz em backends KMS/HSM externos via
  [`secrets`](/pt-br/docs/stdlib/security/secrets).
- **Canais laterais físicos.** Ataques de consumo de energia, EM e injeção de
  falhas estão fora do escopo de software.
- **Chaves de uso único e nonces.** Nunca reutilize uma chave Poly1305 nem um
  par `(chave, nonce)` de AEAD.
- **Fonte de entropia.** A aleatoriedade criptográfica deve vir de
  [`core.random.secure`](/pt-br/docs/stdlib/random), nunca de
  `core.random.deterministic`.

## Status em tempo de execução {#runtime-status}

| Primitiva | Status | Notas |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Parcial | Verum puro; `Sha256.digest` corresponde aos vetores FIPS 180-4 no interpretador. A execução nativa AOT possui limites de representação de arrays fixos e requer validação separada por algoritmo; consulte [`core.hash`](/pt-br/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Verum puro | Esponja Keccak-f[1600] em Verum puro dando suporte a `Sha3_256`, `Sha3_512`, `Shake128` e `Shake256` (compartilhada com ML-KEM, ML-DSA e SLH-DSA). |
| SHA-1 (legado) | Interpretador | Verum puro (`core.hash.legacy.sha1`); apenas interoperabilidade de protocolo legado. |
| BLAKE3 | Interpretador | Verum puro (`core.hash.crypto.blake3`); modos sem chave, com chave, KDF e XOF. |
| HMAC-SHA-{1, 256, 384, 512} | Parcial | Verum puro; `hmac_sha256` passa vetores da RFC 4231 no interpretador; AOT nativo requer validação separada. Consulte [HMAC](/pt-br/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Parcial / Verum puro | Verum puro em `hkdf.vr`, `pbkdf2.vr` e `argon2.vr` (RFC 9106 Argon2id + BLAKE2b); consulte [`kdf`](/pt-br/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (cifra de bloco) | Ambos os níveis | Referência em Verum puro verificada contra vetores FIPS 197 C.1 / C.3 no interpretador e AOT. |
| AES-GCM | Interpretador | Caminho de nonce de 12 bytes verificado no interpretador; AOT nativo atualmente atinge limites de lowering de campos de array de bytes compactados. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interpretador | Implementações RFC 8439 em Verum puro verificadas no interpretador; AOT nativo compartilha limites de lowering de arrays compactados. |
| Ed25519 / P-256 / ECVRF / X25519 | Verum puro + intrínseca X25519 | Ed25519, P-256 e ECVRF estão em Verum puro em `core/security/ecc/`; X25519 delega a multiplicação escalar para `@intrinsic("verum.x25519.scalar_mult")` e reproduz vetores da RFC 7748 no interpretador. |
| BLS12-381 | Verum puro | Aritmética de Montgomery CIOS em Verum puro, torre `F_{p^2} → F_{p^6} → F_{p^12}`, emparelhamento de Ate ótimo, hash-to-curve SSWU RFC 9380, agregação e combinação de limiar de Shamir (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Parcial | A verificação (`core/security/sig/rsa.vr`) possui cobertura parcial em dois níveis; a cifragem OAEP reside em `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Verum puro | Implementações FIPS 203, FIPS 204 e FIPS 205 em Verum puro sob `core/security/pq/`. |
| Halo2 + KZG10 e STARK + FRI | Verum puro | Motores em Verum puro sob `core/security/zk/halo2/` e `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Parcial | Módulos em Verum puro sob `core/security/`; as suítes de conformidade no interpretador passam para submódulos `x509` (incluindo `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` e `provenance`, enquanto `sigstore/rekor`, `webauthn/types` e `x509/validity_test` permanecem não verificados. |
| Labels / JWT / Primitivas de autenticação | Parcial | As suítes de conformidade no interpretador passam para `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` e `regions`; a paridade com AOT nativo requer validação separada. |

## Veja também {#see-also}

- [Guia de segurança](/pt-br/docs/guides/security) — práticas de segurança em aplicações
- [Segurança de memória CBGR](/pt-br/docs/language/cbgr) — modelo de referências em três níveis
- [Contratos e verificação](/pt-br/docs/verification/contracts) — anotações formais de contratos
- [`core.net`](/pt-br/docs/stdlib/net) — consumidores TLS 1.3, QUIC e HTTP/3
