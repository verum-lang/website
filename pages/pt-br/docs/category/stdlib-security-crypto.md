---
id: "page:/pt-br/docs/category/stdlib-security-crypto"
slug: "/pt-br/docs/category/stdlib-security-crypto"
title: "Primitivas criptográficas"
description: "Índice das páginas de documentação do Verum em Primitivas criptográficas."
locale: "pt-br"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Primitivas criptográficas {#cryptographic-primitives}

Navegue por todos os guias e páginas de referência em **Primitivas criptográficas**:

- [kdf — derivação de chaves HKDF](/pt-br/docs/stdlib/security/kdf) — HKDF (RFC 5869) sobre SHA-256 / SHA-384 / SHA-512 — a função padrão de derivação de chaves para TLS 1.3, QUIC e protocolos modernos.
- [cipher — AES + ChaCha20](/pt-br/docs/stdlib/security/cipher) — Primitivas de cifra de bloco (AES) e cifra de fluxo (ChaCha20). Usadas internamente pelas construções AEAD; raramente usadas diretamente.
- [aead — cifras AEAD (AES-GCM, ChaCha20-Poly1305)](/pt-br/docs/stdlib/security/aead) — Criptografia autenticada com dados associados. AES-128/256-GCM e ChaCha20-Poly1305. A camada AEAD usada pelo TLS 1.3 e pelo QUIC.
- [ecc — criptografia de curvas elípticas](/pt-br/docs/stdlib/security/ecc) — Assinaturas Ed25519, ECDH X25519, NIST P-256, ECVRF (RFC 9381) e assinaturas de limiar amigáveis a emparelhamento BLS12-381.
- [pq — pós-quântica (ML-KEM, ML-DSA, SPHINCS+)](/pt-br/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM e assinaturas pós-quânticas.
- [zk — conhecimento zero Halo2 + STARK](/pt-br/docs/stdlib/security/zk) — Halo2 + KZG10 (estilo Plonk sobre BLS12-381) e STARK + FRI (seguro contra ataques pós-quânticos, configuração transparente). Dois sistemas complementares de provas de conhecimento zero que compartilham um design de DSL de circuitos.
- [Primitivas de autenticação](/pt-br/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, hashing de senhas, geração de tokens e árvores de Merkle
