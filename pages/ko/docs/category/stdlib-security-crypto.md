---
id: "page:/ko/docs/category/stdlib-security-crypto"
slug: "/ko/docs/category/stdlib-security-crypto"
title: "암호화 프리미티브"
description: "암호화 프리미티브 아래에 있는 Verum 문서 페이지 색인입니다."
locale: "ko"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# 암호화 프리미티브 {#cryptographic-primitives}

**암호화 프리미티브** 카테고리의 모든 가이드 및 레퍼런스 페이지를 살펴보세요:

- [kdf — HKDF 키 파생](/ko/docs/stdlib/security/kdf) — SHA-256 / SHA-384 / SHA-512 기반 HKDF(RFC 5869) — TLS 1.3, QUIC 및 최신 프로토콜을 위한 표준 키 파생 함수입니다.
- [cipher — AES + ChaCha20](/ko/docs/stdlib/security/cipher) — 블록 암호(AES) 및 스트림 암호(ChaCha20) 프리미티브입니다. AEAD 구성에서 내부적으로 사용되며 직접 사용되는 경우는 드뭅니다.
- [aead — AEAD 암호(AES-GCM, ChaCha20-Poly1305)](/ko/docs/stdlib/security/aead) — 연관 데이터를 포함한 인증 암호화(AEAD)입니다. AES-128/256-GCM 및 ChaCha20-Poly1305를 제공하며 TLS 1.3과 QUIC에서 사용되는 AEAD 계층입니다.
- [ecc — 타원 곡선 암호화](/ko/docs/stdlib/security/ecc) — Ed25519 서명, X25519 ECDH, NIST P-256, ECVRF(RFC 9381), BLS12-381 페어링 친화적 임계값 서명을 제공합니다.
- [pq — 양자 내성 암호(ML-KEM, ML-DSA, SPHINCS+)](/ko/docs/stdlib/security/pq) — NIST FIPS 203(ML-KEM / Kyber), FIPS 204(ML-DSA / Dilithium), FIPS 205(SLH-DSA / SPHINCS+) — 양자 내성 KEM 및 서명입니다.
- [zk — Halo2 + STARK 영지식 증명](/ko/docs/stdlib/security/zk) — Halo2 + KZG10(BLS12-381 기반 Plonk 스타일) 및 STARK + FRI(양자 내성, 투명 셋업)입니다. 회로 DSL 설계를 공유하는 두 가지 상호 보완적 영지식 증명 시스템입니다.
- [인증 프리미티브](/ko/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, 비밀번호 해싱, 토큰 생성, 머클 트리
