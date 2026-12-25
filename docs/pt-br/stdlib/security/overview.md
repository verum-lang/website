---
sidebar_position: 1
title: "security — visão geral"
description: "Primitivas de segurança de Verum — criptografia, rótulos de classificação em tempo de execução, regiões, capacidades, identidade, segredos. Biblioteca unificada padrão industrial."
locale: "pt-br"
canonicalId: "stdlib/security/overview"
canonicalSha256: "c90a33ee16833964"
slug: "/pt-br/docs/stdlib/security/overview"
---

# `core.security` — visão geral {#core-security-overview}

A subárvore `core.security` é a camada de segurança consolidada de Verum.
Ela inclui rótulos de classificação em tempo de execução e comparações explícitas de fluxo;
as aplicações decidem como aplicar essas comparações. Não existem pilhas criptográficas paralelas,
nem wrappers FFI de atalho — a camada abaixo de TLS, QUIC, SPIFFE,
tokens gRPC e tokens AEAD em nível de aplicação é o **mesmo código**.

## Princípios de design {#design-principles}

### 1. Camada horizontal única, zero duplicação {#1-single-horizontal-layer-zero-duplication}

A decisão arquitetural norteadora: as primitivas criptográficas vivem uma única vez, em
`core.security`, e são consumidas por todo protocolo. Quando um pacote QUIC
precisa de AEAD, ele chama o mesmo `aead.chacha20_poly1305` que
a camada de registros do TLS 1.3 usa, e o mesmo que a própria aplicação
pode usar para selar um cookie.

Se você se pegar querendo encapsular uma biblioteca criptográfica diferente para
«apenas este caso de uso», isso é um bug. Abra uma issue.

### 2. Chaves e nonces com tipos de refinamento {#2-refinement-typed-keys-and-nonces}

Todos os tipos de chave e nonce são arrays de bytes de tamanho fixo. `AesKey128` é
`[Byte; 16]`, `AesKey256` é `[Byte; 32]`, `ChaChaKey` é `[Byte; 32]`,
todo nonce AEAD é `[Byte; 12]` (convenção RFC 8446 / RFC 9001).
Chaves ou nonces de tamanho incorreto são um **erro de tipo**, não uma condição
em tempo de execução. Bugs de reutilização de nonce que assombram APIs de cifra em outros
ecossistemas tornam-se estruturalmente mais difíceis de escrever.

### 3. Tempo constante por construção {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Toda primitiva nesta camada é implementada em Verum puro e projetada para
execução em tempo constante no nível algorítmico:

- nenhum desvio dependente de dados sobre dados secretos;
- nenhum acesso à memória indexado por bytes secretos (com a exceção
  observada do AES, que usa consultas em S-box — veja
  [`cipher`](/pt-br/docs/stdlib/security/cipher#side-channels));
- iterações de contagem fixa;
- comparações em tempo constante via
  [`core.subtle.constant_time.constant_time_eq`](/pt-br/docs/stdlib/subtle).

Todos os algoritmos criptográficos compilam diretamente por meio do VBC (Verum Bytecode) e do
abaixamento (lowering) nativo para LLVM sem bibliotecas C externas nem shims separados de aceleração por hardware.

### 4. Foco em produção, alinhado aos padrões {#4-production-first-standards-aligned}

Os padrões dos algoritmos definem o comportamento esperado e os vetores de teste.
Corresponder a esses vetores em Verum requer execução bem-sucedida da
API e do backend específicos; veja [status em tempo de execução](#runtime-status) para limitações
conhecidas.

- FIPS 180-4 (família SHA-2)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA pós-quânticos)
- RFC 2104 (HMAC), 4231 (vetores de teste HMAC)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — Função Aleatória Verificável)
- IETF draft-irtf-cfrg-bls-signature (assinaturas BLS12-381 + agregação por limiar)
- IETF draft-irtf-cfrg-pairing-friendly-curves (fixação de parâmetros BLS12-381)
- Especificação BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Especificação Halo2 (Zcash Foundation, baseada em Bowe / Grigg / Hopwood 2019)
- Ben-Sasson et al. STARK + FRI (2018)

## Mapa de módulos {#module-map}

A árvore abaixo mapeia exatamente para `core/security/` — cada nome de arquivo
está ligado a uma página de documentação dedicada.

```
# Digests, MACs, entropia e primitivas em tempo constante NÃO estão aqui: eles
# são computação sobre bytes, dependem apenas de `core`, e vivem abaixo
# deste módulo para que um filtro de Bloom possa obter um hash sem
# depender da pilha criptográfica.
#
#   core/hash/    — checksum / rápido / cripto / legado  (ver: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                         (ver: stdlib/mac)
#   core/random/  — seguro vs determinístico               (ver: stdlib/random)
#   core/subtle/  — comparação em tempo constante, zeragem (ver: stdlib/subtle)
#
# O que resta abaixo é o que genuinamente raciocina sobre confiança.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — Cifra de bloco AES-128 / AES-256
│   └── chacha20.vr     — Cifra de fluxo ChaCha20
├── aead/
│   ├── aes_gcm.vr      — AEAD AES-128-GCM / AES-256-GCM
│   └── chacha20_poly1305.vr — AEAD ChaCha20-Poly1305
├── ecc/
│   ├── ed25519.vr      — Assinaturas Ed25519 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — ECDH Curve25519 (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — Curva de emparelhamento BLS12-381, assinaturas por limiar + agregadas
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 conjuntos de parâmetros
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (estilo Plonk sobre BLS12-381)
│   │   ├── circuit.vr  —   DSL de circuito (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   SRS universal + cerimônia
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (seguro contra PQ, configuração transparente)
│       ├── air.vr      —   DSL de AIR (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — Parsing de URI SPIFFE
│   ├── svid.vr         — Tipos X.509-SVID + JWT-SVID
│   └── workload_api.vr — Cliente SPIRE
├── secrets/
│   ├── core_protocol.vr — Abstração de backends de segredos
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — Rótulos de classificação em tempo de execução
└── regions.vr          — Isolamento baseado em regiões
```

## Mapa da documentação {#documentation-map}

### Primitivas criptográficas {#cryptographic-primitives}

- [**`kdf`**](/pt-br/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/pt-br/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/pt-br/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/pt-br/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (emparelhamento + assinaturas por limiar)
- [**`pq`**](/pt-br/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ pós-quânticos
- [**`zk`**](/pt-br/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) e STARK + FRI (seguro contra PQ)

### Abaixo deste módulo — primitivas de bytes, não política de segurança {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/pt-br/docs/stdlib/hash) — digests agrupados por garantia: checksum / rápido / cripto / legado
- [**`core.mac`**](/pt-br/docs/stdlib/mac) — família HMAC-SHA + Poly1305
- [**`core.random`**](/pt-br/docs/stdlib/random) — seguro (CSPRNG) vs determinístico (reproduzível)
- [**`core.subtle`**](/pt-br/docs/stdlib/subtle) — comparação em tempo constante, zeragem

### Identidade, segredos, política {#identity-secrets-policy}

- [**`spiffe`**](/pt-br/docs/stdlib/security/spiffe) — identidade de carga de trabalho (SPIFFE/SPIRE)
- [**`secrets`**](/pt-br/docs/stdlib/security/secrets) — backends de segredos em nuvem / Vault
- [**`labels`**](/pt-br/docs/stdlib/security/labels) — rótulos em tempo de execução e comparações de fluxo
- [**`regions`**](/pt-br/docs/stdlib/security/regions) — isolamento baseado em regiões
- [**`capabilities`**](/pt-br/docs/stdlib/security/capabilities) — restrições de capacidades e limitações de anotações

## Cobertura de suítes de cifras TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Esta matriz é a justificativa concreta da afirmação de «camada horizontal
única». Toda suíte de cifras TLS 1.3 que o QUIC negocia
é implementável apenas com módulos desta subárvore.

| Suíte de cifras | Hash | KDF | AEAD | KEX |
|--------------|------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/pt-br/docs/stdlib/hash) | [`hkdf_sha256`](/pt-br/docs/stdlib/security/kdf) | [`aes_gcm-128`](/pt-br/docs/stdlib/security/aead) | [`x25519`](/pt-br/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/pt-br/docs/stdlib/hash) | [`hkdf_sha384`](/pt-br/docs/stdlib/security/kdf) | [`aes_gcm-256`](/pt-br/docs/stdlib/security/aead) | [`x25519`](/pt-br/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/pt-br/docs/stdlib/hash) | [`hkdf_sha256`](/pt-br/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/pt-br/docs/stdlib/security/aead) | [`x25519`](/pt-br/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (híbrido PQ) | — | — | — | [`x25519`](/pt-br/docs/stdlib/security/ecc) + [`ml_kem-768`](/pt-br/docs/stdlib/security/pq) |

:::caution{title="O que esta matriz afirma e o que ela não afirma"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` e `STARK`
são implementados em Verum puro sem shims C externos nem intrínsecas
não registradas. A conformidade de protocolo ponta a ponta ainda exige validação separada
por algoritmo e nível de execução; veja a tabela abaixo para o status por nível de cada
primitiva.

:::

## Modelo de ameaças e o que a camada NÃO cobre {#threat-model-and-what-the-layer-does-not-cover}

- **Comprometimento do endpoint.** Se o processo foi comprometido,
  nada do que esta biblioteca faz impede o roubo de chaves. Use cofres de chaves
  apoiados em hardware para chaves de alto valor (KMS de plataforma, HSM via
  [`secrets`](/pt-br/docs/stdlib/security/secrets)).

- **Canais laterais físicos.** Análise de energia, emanações eletromagnéticas e
  ataques acústicos estão fora do escopo. Se você precisa de
  resistência contra eles, execute seus segredos dentro de um TEE (Intel
  SGX / TDX, AMD SEV-SNP, ARM CCA). A disciplina de tempo constante da biblioteca
  protege apenas contra canais laterais de *temporização*.

- **Quebras criptanalíticas.** Quando uma primitiva é quebrada, a
  mitigação da biblioteca é emitir um aviso de descontinuação em tempo de compilação
  e fornecer um caminho de migração.
  Protocolos a jusante com configurações públicas (negociação de suítes de cifras
  TLS 1.3) removem a primitiva quebrada dos padrões
  mantendo-a disponível sob uma flag explícita de opt-in.

- **Uso indevido de chaves de uso único.** A segurança do Poly1305 depende de a
  chave MAC ser usada **exatamente uma vez**. A construção
  [`aead`](/pt-br/docs/stdlib/security/aead) deriva uma nova chave
  Poly1305 do ChaCha20 para cada mensagem — siga o mesmo
  padrão se estiver construindo um esquema sob medida.

- **RNG fraco.** Toda aleatoriedade nesta biblioteca vem do
  CSPRNG da plataforma (`getrandom(2)`, `arc4random_buf`,
  `BCryptGenRandom`). NÃO forneça seus próprios bytes «aleatórios»,
  a menos que sejam originados de um CSPRNG auditado.

## Relação com outras documentações de Verum {#relationship-to-other-verum-docs}

- **[guides/security](/pt-br/docs/guides/security)** — o guia prático de
  alto nível: o que Verum previne por construção e
  o que exige disciplina do programador.
- **[language/cbgr](/pt-br/docs/language/cbgr)** — segurança de memória.
- **[verification/contracts](/pt-br/docs/verification/contracts)** —
  contratos formais em funções criptográficas (refinamento de tempo constante e
  invariantes de não reutilização de nonce).
- **[stdlib/net](/pt-br/docs/stdlib/net)** — camada de registros do TLS 1.3,
  QUIC e HTTP/3 consomem todas as primitivas daqui.

## Status em tempo de execução {#runtime-status}

| Primitiva | Status | Notas |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Parcial | Implementações em Verum puro; `Sha256.digest` corresponde aos vetores de teste FIPS 180-4 no interpretador. A execução de digest em AOT nativo ainda possui limitações de representação de arrays fixos e requer validação separada por algoritmo; veja [`core.hash`](/pt-br/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Verum puro | Esponja Keccak-f[1600] em Verum puro dando suporte a SHA3-256/384/512 e SHAKE128/256 (compartilhada com ML-KEM, ML-DSA e SLH-DSA). |
| SHA-1 (legado) | Interpretador | Verum puro; corresponde aos vetores de resposta conhecida (`abc` → `a9993e36…`) no interpretador; a execução em AOT nativo permanece limitada pelo abaixamento de campos de array de bytes fixo. |
| BLAKE3 | Interpretador | Verum puro; corresponde aos vetores de resposta conhecida (`abc` → `6437b3ac…`) no interpretador; a execução em AOT nativo permanece limitada pelo abaixamento de campos de array de bytes fixo. |
| HMAC-SHA-{256,384,512} | Parcial | Verum puro; `hmac_sha256` passa nos vetores de teste RFC 4231 no interpretador; a execução em AOT nativo requer validação separada. Veja [HMAC](/pt-br/docs/stdlib/mac#hmac). |
| HKDF-SHA-{256,384,512} | Parcial | Verum puro; `hkdf_sha256` executa ponta a ponta no interpretador; a execução em AOT nativo requer validação separada. Veja [HKDF](/pt-br/docs/stdlib/security/kdf). |
| AES-128 (cifra de bloco) | Ambos os níveis | Implementação de referência em Verum puro verificada contra o vetor FIPS-197 C.1 tanto no Nível 0 quanto no Nível 1 AOT (chave `2b7e151628aed2a6abf7158809cf4f3c`, texto claro `3243f6a8885a308d313198a2e0370734`, texto cifrado `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (cifra de bloco) | Ambos os níveis | Implementação em Verum puro verificada contra o vetor FIPS-197 C.3 tanto no Nível 0 quanto no Nível 1 AOT (chave `000102…1f`, texto claro `00112233445566778899aabbccddeeff`, texto cifrado `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | Interpretador | O caminho de IV de 12 bytes usado por TLS/QUIC passa no interpretador. O AOT nativo falha dentro de `gcm_encrypt_common` ao ler a subchave GHASH por meio de uma referência a campo de array de bytes empacotado. |
| ChaCha20 | Interpretador | Cifra RFC 8439 em Verum puro verificada no interpretador; o AOT nativo falha ao indexar o bloco `[Byte; 64]` empacotado retornado. |
| Poly1305 | Interpretador | Limbs de 5 × 26 bits verificados no interpretador; o AOT nativo falha ao ler o campo de buffer `[Byte; N]` empacotado dentro de `Poly1305.update`. |
| ChaCha20-Poly1305 AEAD | Interpretador | AEAD RFC 8439 em Verum puro verificado no interpretador; o AOT nativo compartilha a limitação acima de abaixamento de arrays empacotados de ChaCha20 e Poly1305. |
| X25519 | Interpretador | A derivação de chave pública e o acordo de chaves reproduzem os vetores RFC 7748 a partir do código-fonte e do bytecode serializado. A operação escalar nativa implementa a escada de Montgomery; compilações nativas de métodos públicos ainda podem atingir limites de abaixamento de arrays fixos. |
| ML-KEM | Verum puro | FIPS 203 ML-KEM-512 / 768 / 1024 implementado em Verum puro (`core/security/pq/ml_kem.vr`) sobre SHA-3 / SHAKE com aritmética NTT e desencapsulamento com rejeição implícita. |
| ML-DSA | Verum puro | FIPS 204 ML-DSA-44 / 65 / 87 implementado em Verum puro (`core/security/pq/ml_dsa.vr`) com assinatura protegida (hedged) e verificação. |
| SLH-DSA (SPHINCS+) | Verum puro | FIPS 205 todos os 12 conjuntos de parâmetros (SHA-2 e SHAKE, `s`/`f`) implementados em Verum puro (`core/security/pq/sphincs_plus.vr`) com treehash iterativo. |
| BLS12-381 | Verum puro | Aritmética Montgomery CIOS de 32 bits por limb, torre `F_{p^2} -> F_{p^6} -> F_{p^12}`, descompressão de pontos, emparelhamento de Ate ótimo, multi-emparelhamento, bilinearidade, hash-to-curve SSWU RFC 9380, assinaturas IETF draft-05, agregação e combinação por limiar de Shamir (`core/security/ecc/bls12_381.vr`); executa nativamente no Nível 1 AOT e no Nível 0 sem libc fora da ABI documentada do sistema operacional. |
| Halo2 + KZG10 & STARK + FRI | Verum puro | Motor Plonkish + KZG10 em Verum puro sobre BLS12-381 (`core/security/zk/halo2/engine.vr`) e motor STARK + FRI sobre campos Goldilocks/BabyBear/Mersenne31/personalizados (`core/security/zk/stark/engine.vr`). |
| Ed25519 | Verum puro | Assinaturas RFC 8032 em `core/security/ecc/ed25519.vr` (compartilhadas com ECVRF). |
| P-256 (ECDSA + ECDHE) | Verum puro | Aritmética da curva NIST P-256 FIPS 186-4, ECDH e ECDSA em `core/security/ecc/p256.vr`. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Verum puro | Verificação (`core/security/sig/rsa.vr`) e cifragem OAEP (`core/security/encrypt/rsa_oaep.vr`) em Verum puro. |
| AES-GCM-SIV | Parcial | AEAD resistente ao uso indevido de nonce. |

## Citações {#citations}

Ao citar esta biblioteca em um artigo ou relatório de auditoria, use:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

As implementações estão alinhadas com:

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
