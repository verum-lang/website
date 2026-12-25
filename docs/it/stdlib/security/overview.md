---
sidebar_position: 1
title: "security — panoramica"
description: "Primitive di sicurezza di Verum: crittografia, tag di classificazione a runtime, regioni, capability, identità e segreti. Libreria unificata di livello industriale."
locale: "it"
canonicalId: "stdlib/security/overview"
canonicalSha256: "c90a33ee16833964"
slug: "/it/docs/stdlib/security/overview"
---

# `core.security` — panoramica {#core-security-overview}

Il sottoalbero `core.security` costituisce il livello di sicurezza consolidato di Verum.
Include tag di classificazione a runtime e confronti espliciti dei flussi;
sono le applicazioni a decidere come applicare tali confronti. Non esistono stack crittografici paralleli,
né wrapper FFI di comodo: il livello sottostante a TLS, QUIC, SPIFFE,
token gRPC e token AEAD a livello applicativo è lo **stesso codice**.

## Principi di progettazione {#design-principles}

### 1. Un singolo livello orizzontale, zero duplicazioni {#1-single-horizontal-layer-zero-duplication}

La decisione architetturale guida è che le primitive crittografiche vivono in un unico posto, in
`core.security`, e vengono consumate da ogni protocollo. Quando un pacchetto QUIC
necessita di AEAD, invoca la stessa funzione `aead.chacha20_poly1305` usata dal
livello record di TLS 1.3 e la stessa che l'applicazione stessa può usare
per sigillare un cookie.

Se vi ritrovate a voler incapsulare una libreria crittografica diversa per
«questo solo caso d'uso», si tratta di un bug. Aprite una segnalazione.

### 2. Chiavi e nonce con tipi di raffinamento {#2-refinement-typed-keys-and-nonces}

Tutti i tipi di chiavi e nonce sono array di byte a dimensione fissa. `AesKey128` è
`[Byte; 16]`, `AesKey256` è `[Byte; 32]`, `ChaChaKey` è `[Byte; 32]`,
ogni nonce AEAD è `[Byte; 12]` (convenzione RFC 8446 / RFC 9001).
Chiavi o nonce di dimensione errata rappresentano un **errore di tipo**, non una condizione
a runtime. I bug di riutilizzo dei nonce che affliggono le API crittografiche in altri
ecosistemi risultano strutturalmente più difficili da scrivere.

### 3. Tempo costante per costruzione {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Ogni primitiva in questo livello è implementata in Verum puro e progettata per
l'esecuzione a tempo costante a livello algoritmico:

- nessuna diramazione dipendente dai dati sui dati segreti;
- nessun accesso in memoria indicizzato da byte segreti (con l'eccezione nota
  di AES, che usa lookup su S-box — vedere
  [`cipher`](/it/docs/stdlib/security/cipher#side-channels));
- iterazioni a numero fisso di passi;
- confronti a tempo costante tramite
  [`core.subtle.constant_time.constant_time_eq`](/it/docs/stdlib/subtle).

Tutti gli algoritmi crittografici compilano direttamente tramite VBC (bytecode Verum) e lowering
LLVM nativo senza librerie C esterne né shim separati per l'accelerazione hardware.

### 4. Orientamento alla produzione, allineamento agli standard {#4-production-first-standards-aligned}

Gli standard degli algoritmi definiscono il comportamento atteso e i vettori di test.
La conformità a tali vettori in Verum richiede l'esecuzione corretta della
specifica API e del relativo backend; vedere [stato a runtime](#runtime-status) per le limitazioni
note.

- FIPS 180-4 (famiglia SHA-2)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA post-quantistici)
- RFC 2104 (HMAC), 4231 (vettori di test HMAC)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — Verifiable Random Function)
- IETF draft-irtf-cfrg-bls-signature (firme BLS12-381 + aggregazione a soglia)
- IETF draft-irtf-cfrg-pairing-friendly-curves (definizione dei parametri BLS12-381)
- Specifica BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Specifica Halo2 (Zcash Foundation, basata su Bowe / Grigg / Hopwood 2019)
- Ben-Sasson et al. STARK + FRI (2018)

## Mappa dei moduli {#module-map}

L'albero seguente corrisponde esattamente a `core/security/` — ogni nome di file
è collegato a una pagina di documentazione dedicata.

```
# Digest, MAC, entropia e primitive a tempo costante NON si trovano qui: sono
# computazioni su byte, dipendono esclusivamente da `core` e risiedono al di
# sotto di questo modulo, così che un filtro di Bloom possa ottenere un hash
# senza dipendere dallo stack crittografico.
#
#   core/hash/    — checksum / veloci / crittografici / legacy (vedere: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                             (vedere: stdlib/mac)
#   core/random/  — sicuro vs deterministico                   (vedere: stdlib/random)
#   core/subtle/  — confronto a tempo costante, azzeramento    (vedere: stdlib/subtle)
#
# Ciò che resta qui sotto è ciò che ragiona autenticamente sulla fiducia.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — cifrario a blocchi AES-128 / AES-256
│   └── chacha20.vr     — cifrario a flusso ChaCha20
├── aead/
│   ├── aes_gcm.vr      — AEAD AES-128-GCM / AES-256-GCM
│   └── chacha20_poly1305.vr — AEAD ChaCha20-Poly1305
├── ecc/
│   ├── ed25519.vr      — firme Ed25519 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — ECDH Curve25519 (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — curva con pairing BLS12-381, firme a soglia + aggregate
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 set di parametri
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (in stile Plonk su BLS12-381)
│   │   ├── circuit.vr  —   DSL per circuiti (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   SRS universale + cerimonia
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (sicurezza PQ, setup trasparente)
│       ├── air.vr      —   AIR DSL (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — parsing URI SPIFFE
│   ├── svid.vr         — tipi X.509-SVID + JWT-SVID
│   └── workload_api.vr — client SPIRE
├── secrets/
│   ├── core_protocol.vr — astrazione per backend di segreti
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — tag di classificazione a runtime
└── regions.vr          — isolamento basato su regioni
```

## Mappa della documentazione {#documentation-map}

### Primitive crittografiche {#cryptographic-primitives}

- [**`kdf`**](/it/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/it/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/it/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/it/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (pairing + firme a soglia)
- [**`pq`**](/it/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ post-quantistici
- [**`zk`**](/it/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) e STARK + FRI (sicurezza PQ)

### Al di sotto di questo modulo — primitive su byte, non policy di sicurezza {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/it/docs/stdlib/hash) — digest raggruppati per garanzia: checksum / veloci / crittografici / legacy
- [**`core.mac`**](/it/docs/stdlib/mac) — famiglia HMAC-SHA + Poly1305
- [**`core.random`**](/it/docs/stdlib/random) — sicuro (CSPRNG) vs deterministico (riproducibile)
- [**`core.subtle`**](/it/docs/stdlib/subtle) — confronto a tempo costante, azzeramento

### Identità, segreti, policy {#identity-secrets-policy}

- [**`spiffe`**](/it/docs/stdlib/security/spiffe) — identità dei workload (SPIFFE/SPIRE)
- [**`secrets`**](/it/docs/stdlib/security/secrets) — backend di segreti cloud / Vault
- [**`labels`**](/it/docs/stdlib/security/labels) — tag a runtime e confronti dei flussi
- [**`regions`**](/it/docs/stdlib/security/regions) — isolamento basato su regioni
- [**`capabilities`**](/it/docs/stdlib/security/capabilities) — restrizioni delle capability e limitazioni delle annotazioni

## Copertura delle suite di cifratura TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Questa matrice è la giustificazione concreta dell'affermazione del «singolo livello
orizzontale». Ogni suite di cifratura TLS 1.3 negoziata da QUIC
può essere implementata unicamente con i moduli di questo sottoalbero.

| Suite di cifratura | Hash | KDF | AEAD | KEX |
|--------------|------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/it/docs/stdlib/hash) | [`hkdf_sha256`](/it/docs/stdlib/security/kdf) | [`aes_gcm-128`](/it/docs/stdlib/security/aead) | [`x25519`](/it/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/it/docs/stdlib/hash) | [`hkdf_sha384`](/it/docs/stdlib/security/kdf) | [`aes_gcm-256`](/it/docs/stdlib/security/aead) | [`x25519`](/it/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/it/docs/stdlib/hash) | [`hkdf_sha256`](/it/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/it/docs/stdlib/security/aead) | [`x25519`](/it/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (ibrido PQ) | — | — | — | [`x25519`](/it/docs/stdlib/security/ecc) + [`ml_kem-768`](/it/docs/stdlib/security/pq) |

:::caution{title="Cosa afferma questa matrice e cosa non afferma"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` e `STARK`
sono implementati in Verum puro senza shim C esterni né intrinsic non
registrati. La conformità end-to-end del protocollo richiede comunque una validazione separata
per ciascun algoritmo e livello di esecuzione; vedere la tabella seguente per lo stato
di ciascuna primitiva per livello.

:::

## Modello delle minacce e ciò che il livello NON copre {#threat-model-and-what-the-layer-does-not-cover}

- **Compromissione dell'endpoint.** Se il processo è stato compromesso,
  nulla di ciò che fa questa libreria impedisce il furto delle chiavi. Utilizzate keystore
  supportati da hardware per le chiavi ad alto valore (KMS della piattaforma, HSM tramite
  [`secrets`](/it/docs/stdlib/security/secrets)).

- **Canali laterali fisici.** Analisi della potenza, emanazioni
  elettromagnetiche e attacchi acustici sono fuori ambito. Se vi serve
  resistenza contro tali attacchi, eseguite i vostri segreti all'interno di un TEE (Intel
  SGX / TDX, AMD SEV-SNP, ARM CCA). La disciplina a tempo costante della libreria
  protegge esclusivamente dai canali laterali *temporali*.

- **Violazioni crittoanalitiche.** Quando una primitiva viene compromessa, la
  mitigazione della libreria consiste nell'emettere un avviso di deprecazione a tempo di compilazione
  e fornire un percorso di migrazione.
  I protocolli a valle con configurazioni pubbliche (negoziazione delle suite di cifratura
  TLS 1.3) rimuovono la primitiva compromessa dai propri valori predefiniti,
  lasciandola disponibile solo dietro un flag di attivazione esplicito.

- **Uso improprio di chiavi monouso.** La sicurezza di Poly1305 dipende dal fatto
  che la chiave MAC venga utilizzata **esattamente una volta**. La costruzione
  [`aead`](/it/docs/stdlib/security/aead) deriva una nuova chiave Poly1305
  da ChaCha20 per ogni messaggio: seguite lo stesso
  schema se state progettando uno schema personalizzato.

- **RNG debole.** Tutta la casualità in questa libreria proviene dal
  CSPRNG della piattaforma (`getrandom(2)`, `arc4random_buf`,
  `BCryptGenRandom`). NON fornite i vostri byte «casuali»
  a meno che non provengano da un CSPRNG sottoposto ad audit.

## Relazione con gli altri documenti di Verum {#relationship-to-other-verum-docs}

- **[guides/security](/it/docs/guides/security)** — la guida pratica di alto livello:
  cosa previene Verum per costruzione e cosa richiede disciplina da parte del programmatore.
- **[language/cbgr](/it/docs/language/cbgr)** — sicurezza della memoria.
- **[verification/contracts](/it/docs/verification/contracts)** —
  contratti formali sulle funzioni crittografiche (raffinamento a tempo costante e
  invarianti di non riutilizzo dei nonce).
- **[stdlib/net](/it/docs/stdlib/net)** — livello record TLS 1.3,
  QUIC e HTTP/3 consumano tutti le primitive presenti qui.

## Stato a runtime {#runtime-status}

| Primitiva | Stato | Note |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Parziale | Implementazioni in Verum puro; `Sha256.digest` corrisponde ai vettori di test FIPS 180-4 sotto l'interprete. L'esecuzione AOT nativa del digest presenta ancora limitazioni nella rappresentazione degli array a dimensione fissa e richiede una validazione separata per ogni algoritmo; vedere [`core.hash`](/it/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Verum puro | Sponge Keccak-f[1600] in Verum puro a supporto di SHA3-256/384/512 e SHAKE128/256 (condiviso con ML-KEM, ML-DSA e SLH-DSA). |
| SHA-1 (legacy) | Interprete | Verum puro; corrisponde ai vettori noti (`abc` → `a9993e36…`) sotto l'interprete; l'esecuzione AOT nativa resta limitata dal lowering dei campi array di byte a dimensione fissa. |
| BLAKE3 | Interprete | Verum puro; corrisponde ai vettori noti (`abc` → `6437b3ac…`) sotto l'interprete; l'esecuzione AOT nativa resta limitata dal lowering dei campi array di byte a dimensione fissa. |
| HMAC-SHA-{256,384,512} | Parziale | Verum puro; `hmac_sha256` supera i vettori di test RFC 4231 sotto l'interprete; l'esecuzione AOT nativa richiede una validazione separata. Vedere [HMAC](/it/docs/stdlib/mac#hmac). |
| HKDF-SHA-{256,384,512} | Parziale | Verum puro; `hkdf_sha256` viene eseguito end-to-end sotto l'interprete; l'esecuzione AOT nativa richiede una validazione separata. Vedere [HKDF](/it/docs/stdlib/security/kdf). |
| AES-128 (cifrario a blocchi) | Entrambi i livelli | Implementazione di riferimento in Verum puro verificata rispetto al vettore FIPS-197 C.1 sia sul Livello 0 che sul Livello 1 AOT (chiave `2b7e151628aed2a6abf7158809cf4f3c`, testo in chiaro `3243f6a8885a308d313198a2e0370734`, testo cifrato `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (cifrario a blocchi) | Entrambi i livelli | Implementazione in Verum puro verificata rispetto al vettore FIPS-197 C.3 sia sul Livello 0 che sul Livello 1 AOT (chiave `000102…1f`, testo in chiaro `00112233445566778899aabbccddeeff`, testo cifrato `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | Interprete | Il percorso con IV a 12 byte usato da TLS/QUIC passa sotto l'interprete. L'esecuzione AOT nativa va in fault dentro `gcm_encrypt_common` durante la lettura della sottochiave GHASH attraverso un riferimento a un campo array di byte impacchettato. |
| ChaCha20 | Interprete | Cifrario RFC 8439 in Verum puro verificato sotto l'interprete; l'esecuzione AOT nativa va in fault durante l'indicizzazione del blocco `[Byte; 64]` impacchettato restituito. |
| Poly1305 | Interprete | Limbs 5 × 26 bit verificati sotto l'interprete; l'esecuzione AOT nativa va in fault durante la lettura del campo buffer `[Byte; N]` impacchettato dentro `Poly1305.update`. |
| ChaCha20-Poly1305 AEAD | Interprete | AEAD RFC 8439 in Verum puro verificato sotto l'interprete; l'esecuzione AOT nativa condivide la limitazione di lowering degli array impacchettati di ChaCha20 e Poly1305 descritta sopra. |
| X25519 | Interprete | Derivazione della chiave pubblica e accordo sulla chiave riproducono i vettori RFC 7748 da sorgente e da bytecode serializzato. L'operazione scalare nativa implementa la scala di Montgomery; le build native dei metodi pubblici possono ancora incorrere nei limiti di lowering degli array a dimensione fissa. |
| ML-KEM | Verum puro | FIPS 203 ML-KEM-512 / 768 / 1024 implementato in Verum puro (`core/security/pq/ml_kem.vr`) su SHA-3 / SHAKE con aritmetica NTT e decapsulamento a rifiuto implicito. |
| ML-DSA | Verum puro | FIPS 204 ML-DSA-44 / 65 / 87 implementato in Verum puro (`core/security/pq/ml_dsa.vr`) con firma hedged e verifica. |
| SLH-DSA (SPHINCS+) | Verum puro | FIPS 205 tutti i 12 set di parametri (SHA-2 e SHAKE, `s`/`f`) implementati in Verum puro (`core/security/pq/sphincs_plus.vr`) con treehash iterativo. |
| BLS12-381 | Verum puro | Aritmetica di Montgomery CIOS con limb a 32 bit, torre `F_{p^2} -> F_{p^6} -> F_{p^12}`, decompressione dei punti, pairing Ate ottimale, multi-pairing, bilinearità, hash-to-curve SSWU RFC 9380, firme IETF draft-05, aggregazione e combinazione a soglia di Shamir (`core/security/ecc/bls12_381.vr`); eseguito nativamente nel Livello 1 AOT e nel Livello 0 senza libc al di fuori dell'ABI di sistema documentata. |
| Halo2 + KZG10 & STARK + FRI | Verum puro | Motore Plonkish + KZG10 in Verum puro su BLS12-381 (`core/security/zk/halo2/engine.vr`) e motore STARK + FRI su campi Goldilocks/BabyBear/Mersenne31/personalizzati (`core/security/zk/stark/engine.vr`). |
| Ed25519 | Verum puro | Firme RFC 8032 in `core/security/ecc/ed25519.vr` (condiviso con ECVRF). |
| P-256 (ECDSA + ECDHE) | Verum puro | Aritmetica della curva NIST P-256 FIPS 186-4, ECDH ed ECDSA in `core/security/ecc/p256.vr`. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Verum puro | Verifica (`core/security/sig/rsa.vr`) e cifratura OAEP (`core/security/encrypt/rsa_oaep.vr`) in Verum puro. |
| AES-GCM-SIV | Parziale | AEAD resistente all'uso improprio dei nonce. |

## Citazioni {#citations}

Quando citate questa libreria in un articolo o in un report di audit, utilizzate:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Le implementazioni sono allineate con:

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
