---
sidebar_position: 1
title: "security — panoramica"
description: "Primitive di sicurezza di Verum — crittografia, PKI, verifica della supply chain, tag di classificazione a runtime, regioni, controllo dei permessi, identità dei carichi di lavoro e segreti."
status: partial
status_detail: "Copre il Ring 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), il Ring 5 (sicurezza di dominio) e il Ring 5.5 (client di integrazione). Le suite di conformità nell'interprete passano per aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, primitive di autenticazione (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, sottomoduli x509 (inclusi ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa ed encrypt.rsa_oaep, con copertura parziale misurata in kdf.argon2 (suite rapide), sigstore.rekor, util.zeroize e webauthn.types; x509 validity_test, zk.stark.verifier e la parità AOT nativa richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/it/docs/stdlib/security/overview"
---

# `core.security` — panoramica {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — Libreria di sicurezza consolidata in puro Verum**

Il sottoalbero `core.security` costituisce il livello di sicurezza consolidato di Verum.
Non esistono stack crittografici paralleli né shim FFI in C: TLS 1.3, QUIC,
SPIFFE, WebAuthn, Sigstore, TUF e token applicativi poggiano tutti sulle stesse
implementazioni in puro Verum.

Le primitive a livello di byte prive di dipendenze dalle policy di fiducia risiedono
al di sotto di questo sottoalbero nel Ring 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), mentre gli algoritmi crittografici puri all'interno di
`core.security` (`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`) risiedono
anch'essi nel Ring 1.5 in modo che `core.net` e `core.cog` possano consumarli
senza dipendenze verso l'alto. I client di rete (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) risiedono nel Ring 5.5 sopra `core.net`.

## Principi di progettazione {#design-principles}

### 1. Un singolo livello orizzontale, zero duplicazioni {#1-single-horizontal-layer-zero-duplication}

Le primitive crittografiche risiedono in un unico posto e sono condivise tra i
protocolli e il codice utente. Quando QUIC sigilla un pacchetto, chiama la stessa
`core.security.aead.chacha20_poly1305` usata da TLS 1.3 e dalla cifratura dei
token applicativi.

### 2. Chiavi e nonce a dimensione fissa {#2-fixed-size-keys-and-nonces}

I tipi di chiave e nonce sono array di byte a dimensione fissa: `AesKey128` è
`[Byte; 16]`, `AesKey256` è `[Byte; 32]`, `ChaChaKey` è `[Byte; 32]` e i nonce
AEAD sono `[Byte; 12]`. Chiavi o nonce di dimensione errata falliscono al controllo
dei tipi invece di venire troncati silenziosamente o andare in panic a runtime.

### 3. Tempo costante per costruzione {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Le primitive in questo livello sono implementate in puro Verum e strutturate a
livello di sorgente per evitare fughe temporali dipendenti dai segreti:

- nessuna diramazione del flusso di controllo dipendente dai segreti;
- nessun lookup in memoria indicizzato da segreti (con l'eccezione nota delle
  tabelle S-box di AES — vedi [`cipher`](/it/docs/stdlib/security/cipher#side-channels));
- limiti di iterazione fissi;
- confronti sicuri rispetto al tempo tramite
  [`core.subtle.constant_time.constant_time_eq`](/it/docs/stdlib/subtle).

Tutti gli algoritmi crittografici compilano direttamente tramite VBC e
abbassamento nativo LLVM senza librerie C esterne né shim separati di
accelerazione hardware. La verifica automatica del codegen a tempo costante
imposta dal compilatore non è ancora abilitata; vedi
[`core.subtle`](/it/docs/stdlib/subtle).

### 4. Allineamento agli standard {#4-standards-aligned}

Le implementazioni seguono standard pubblicati e vettori di test a risposta nota
(lo stato di esecuzione per singolo algoritmo tra l'interprete e il livello AOT è
riassunto in [Stato a runtime](#runtime-status)):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (Certificate / Transparency Logs), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Mappa dei moduli {#module-map}

```text
# Primitive a byte di Ring 1.5 sotto core.security:
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — CSPRNG sicuro vs PRNG deterministico (stdlib/random)
#   core/subtle/  — confronto a tempo costante, azzeramento (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — cifrario a blocchi AES-128 / AES-256 (Ring 1.5)
│   └── chacha20.vr         — cifrario a flusso ChaCha20 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — firme Ed25519 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — ECDH Curve25519 (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — pairing BLS12-381, firme aggregate e a soglia (Ring 1.5)
├── sig/
│   └── rsa.vr              — verifica RSASSA-PKCS1-v1_5 e RSA-PSS (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — cifratura a chiave pubblica RSA-OAEP (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 su BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — prove trasparenti STARK + FRI (air, prover, verifier, engine)
├── x509/                   — certificati DER X.509, estensioni, validazione catena/percorso,
│                             trust store, SPKI, SCT, client CRL/OCSP e verifier (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) e TOTP (RFC 6238)
├── password_hash.vr        — formato modulare PHC (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — token casuali crittografici (URL-safe, hex, numerici)
├── hpke/                   — Hybrid Public Key Encryption (RFC 9180)
├── merkle.vr               — albero di Merkle binario RFC 6962 e prove di inclusione
├── transparency_log.vr     — log di trasparenza append-only, checkpoint, prove di consistenza (Ring 5.5)
├── provenance.vr           — buste DSSE, dichiarazioni in-toto, attestazioni SLSA Build L3
├── tuf/                    — The Update Framework (client, repository, verifica dei ruoli; Ring 5.5)
├── sigstore/               — verifica della firma keyless (Fulcio, Rekor, checkpoint; Ring 5.5)
├── webauthn/               — cerimonie di registrazione e autenticazione FIDO2 / WebAuthn
├── oidc.vr                 — scoperta OpenID Connect, cache JWKS, verifica token (Ring 5.5)
├── spiffe/
│   ├── id.vr               — parsing URI SPIFFE (Ring 5)
│   ├── svid.vr             — tipi X.509-SVID e JWT-SVID (Ring 5)
│   └── workload_api.vr     — client SPIRE Workload API (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — protocollo SecretStore (Ring 5.5)
│   ├── aws.vr              — client AWS Secrets Manager (Ring 5.5)
│   ├── gcp.vr              — client GCP Secret Manager (Ring 5.5)
│   └── vault.vr            — client HashiCorp Vault KV v2 (Ring 5.5)
├── aws_credentials.vr      — materiale credenziali AWS IAM / STS condiviso (Ring 5)
├── permission.vr           — gating del router dei permessi a runtime (`PermissionScope`, `check_permission`)
├── labels.vr               — tag di classificazione a runtime (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — modello del calcolo a regioni di Tofte-Talpin
```

Il modulo ombrello `core.security` riesporta `Sha256`, `Sha1`, `Blake3`,
`blake3`, `blake3_keyed`, `blake3_derive_key`, `HmacSha256`,
`hmac_sha256`, `hkdf_extract_sha256`, `hkdf_expand_sha256`,
`hkdf_sha256`, `HkdfError`, `constant_time_eq` e
`constant_time_compare`.

## Scegliere un modulo di sicurezza {#choosing-a-security-module}

| Esigenza | Modulo/i | Ring | Pagina dedicata |
| --- | --- | --- | --- |
| Cifratura autenticata (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Derivazione delle chiavi e hashing delle password (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Firme digitali e scambio di chiavi (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| KEM e firme post-quantistiche (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Post-quantistica](./pq) |
| Prove a conoscenza zero (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Conoscenza zero](./zk) |
| Token, MFA, WebAuthn, HPKE, Merkle e supply chain (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Primitive di autenticazione](./auth-primitives) |
| Identità dei carichi di lavoro (SVID SPIFFE / SPIRE) e archivi di segreti cloud | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Segreti](./secrets) |
| Controlli dei permessi a runtime, etichette IFC e durate di vita delle regioni | `core.security.{permission, labels, regions}` | Ring 5 | [Capability](./capabilities) · [Etichette](./labels) · [Regioni](./regions) |

## Avvio rapido {#quick-start}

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

## Mappa della documentazione {#documentation-map}

### Primitive crittografiche {#cryptographic-primitives}

- [**`kdf`**](/it/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC e Argon2id
- [**`cipher`**](/it/docs/stdlib/security/cipher) — AES-128 / AES-256 e ChaCha20
- [**`aead`**](/it/docs/stdlib/security/aead) — AES-GCM e ChaCha20-Poly1305
- [**`ecc`**](/it/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF e BLS12-381
- [**`pq`**](/it/docs/stdlib/security/pq) — ML-KEM, ML-DSA e SLH-DSA (SPHINCS+)
- [**`zk`**](/it/docs/stdlib/security/zk) — Halo2 + KZG10 e STARK + FRI

### Autenticazione, token e primitive di livello superiore {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/it/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, `password_hash` PHC (PBKDF2 + Argon2id), HPKE e prove di Merkle

### Sotto questo modulo — primitive a byte {#below-this-module-byte-primitives}

- [**`core.hash`**](/it/docs/stdlib/hash) — digest raggruppati per garanzia: checksum / fast / crypto / legacy
- [**`core.mac`**](/it/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} e Poly1305
- [**`core.random`**](/it/docs/stdlib/random) — CSPRNG sicuro vs PRNG deterministico
- [**`core.subtle`**](/it/docs/stdlib/subtle) — confronto a tempo costante e azzeramento volatile

### Identità, segreti e policy {#identity-secrets-and-policy}

- [**`spiffe`**](/it/docs/stdlib/security/spiffe) — identità dei carichi di lavoro (SPIFFE / SPIRE)
- [**`secrets`**](/it/docs/stdlib/security/secrets) — backend per segreti AWS, GCP e Vault
- [**`capabilities`**](/it/docs/stdlib/security/capabilities) — `core.security.permission`, capability a livello di valore e confini delle annotazioni del compilatore
- [**`labels`**](/it/docs/stdlib/security/labels) — tag di classificazione a runtime e confronti di flusso
- [**`regions`**](/it/docs/stdlib/security/regions) — modello del calcolo a regioni di Tofte-Talpin

## Copertura delle suite di cifratura TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Ogni suite di cifratura TLS 1.3 negoziata da QUIC si compone direttamente dalle
primitive del Ring 1.5:

| Suite di cifratura | Hash | KDF | AEAD | Scambio di chiavi |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/it/docs/stdlib/hash) | [`hkdf_sha256`](/it/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/it/docs/stdlib/security/aead) | [`x25519`](/it/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/it/docs/stdlib/hash) | [`hkdf_sha384`](/it/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/it/docs/stdlib/security/aead) | [`x25519`](/it/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/it/docs/stdlib/hash) | [`hkdf_sha256`](/it/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/it/docs/stdlib/security/aead) | [`x25519`](/it/docs/stdlib/security/ecc) |

*(Anche NIST P-256 ECDHE viene negoziato tramite `NamedGroup.Secp256r1`; l'ibrido post-quantistico `X25519MLKEM768` può essere composto manualmente usando [`ml_kem`](/it/docs/stdlib/security/pq) del Ring 5 + `x25519` + `hkdf_sha256`, e non è ancora collegato alla negoziazione di `core.net.tls13`.)*

## Modello di minaccia e confini {#threat-model-and-boundaries}

- **Compromissione dell'endpoint.** La crittografia in-process non può
  difendere da un host compromesso o da un dump della memoria del processo.
  Archivia le chiavi radice in backend KMS/HSM esterni tramite [`secrets`](/it/docs/stdlib/security/secrets).
- **Canali laterali fisici.** Attacchi di potenza, elettromagnetici e fault
  injection esulano dall'ambito software.
- **Chiavi e nonce monouso.** Non riutilizzare mai una chiave Poly1305 né una
  coppia AEAD `(key, nonce)`.
- **Sorgente di entropia.** La casualità crittografica deve provenire da
  [`core.random.secure`](/it/docs/stdlib/random), mai da
  `core.random.deterministic`.

## Stato a runtime {#runtime-status}

| Primitiva | Stato | Note |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Parziale | Puro Verum; `Sha256.digest` corrisponde ai vettori FIPS 180-4 sotto l'interprete. L'esecuzione nativa AOT presenta limiti nella rappresentazione degli array fissi e richiede una validazione separata per algoritmo; vedi [`core.hash`](/it/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Puro Verum | Spugna Keccak-f[1600] in puro Verum che supporta `Sha3_256`, `Sha3_512`, `Shake128` e `Shake256` (condivisa con ML-KEM, ML-DSA e SLH-DSA). |
| SHA-1 (legacy) | Interprete | Puro Verum (`core.hash.legacy.sha1`); solo interoperabilità con protocolli legacy. |
| BLAKE3 | Interprete | Puro Verum (`core.hash.crypto.blake3`); modalità keyless, keyed, KDF e XOF. |
| HMAC-SHA-{1, 256, 384, 512} | Parziale | Puro Verum; `hmac_sha256` supera i vettori RFC 4231 sotto l'interprete; AOT nativo richiede una validazione separata. Vedi [HMAC](/it/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Parziale / Puro Verum | Puro Verum in `hkdf.vr`, `pbkdf2.vr` e `argon2.vr` (RFC 9106 Argon2id + BLAKE2b); vedi [`kdf`](/it/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (cifrario a blocchi) | Entrambi i livelli | Riferimento in puro Verum verificato rispetto ai vettori FIPS 197 C.1 / C.3 su interprete e AOT. |
| AES-GCM | Interprete | Percorso con nonce a 12 byte verificato sotto l'interprete; AOT nativo incontra attualmente limiti di abbassamento sui campi di array di byte impaccati. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interprete | Implementazioni RFC 8439 in puro Verum verificate sotto l'interprete; AOT nativo condivide i limiti di abbassamento sugli array impaccati. |
| Ed25519 / P-256 / ECVRF / X25519 | Puro Verum + intrinsic X25519 | Ed25519, P-256 ed ECVRF sono in puro Verum in `core/security/ecc/`; X25519 delega la moltiplicazione scalare a `@intrinsic("verum.x25519.scalar_mult")` e riproduce i vettori RFC 7748 sull'interprete. |
| BLS12-381 | Puro Verum | Aritmetica Montgomery CIOS in puro Verum, torre `F_{p^2} → F_{p^6} → F_{p^12}`, pairing Ate ottimale, hash-to-curve SSWU RFC 9380, aggregazione e combinazione a soglia di Shamir (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Parziale | La verifica (`core/security/sig/rsa.vr`) dispone di copertura parziale su entrambi i livelli; la cifratura OAEP risiede in `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Puro Verum | Implementazioni FIPS 203, FIPS 204 e FIPS 205 in puro Verum sotto `core/security/pq/`. |
| Halo2 + KZG10 & STARK + FRI | Puro Verum | Motori in puro Verum sotto `core/security/zk/halo2/` e `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Parziale | Moduli in puro Verum sotto `core/security/`; le suite di conformità nell'interprete passano per i sottomoduli `x509` (inclusi `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` e `provenance`, mentre `sigstore/rekor`, `webauthn/types` e `x509/validity_test` restano non verificati. |
| Labels / JWT / Primitive di autenticazione | Parziale | Le suite di conformità nell'interprete passano per `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` e `regions`; la parità AOT nativa richiede una validazione separata. |

## Vedi anche {#see-also}

- [Guida alla sicurezza](/it/docs/guides/security) — pratiche di sicurezza applicativa
- [Sicurezza della memoria CBGR](/it/docs/language/cbgr) — modello di riferimento a tre livelli
- [Contratti e verifica](/it/docs/verification/contracts) — annotazioni formali di contratto
- [`core.net`](/it/docs/stdlib/net) — consumatori TLS 1.3, QUIC e HTTP/3
