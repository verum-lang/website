---
sidebar_position: 8
title: "pq — post-quantistica (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM e firme post-quantistiche."
status: partial
status_detail: "Ring 5 (domain). Implementazioni in Verum puro di FIPS 203 ML-KEM, FIPS 204 ML-DSA e FIPS 205 SLH-DSA; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} passano sotto l'interprete, con la parità AOT nativa tracciata separatamente."
locale: "it"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/it/docs/stdlib/security/pq"
---

# `core.security.pq` — crittografia post-quantistica {#core-security-pq-post-quantum-cryptography}

**Ring 5 (`domain`) — Incapsulamento di chiavi e firme post-quantistiche NIST in Verum puro**

:::info{title="Implementazione in Verum puro"}

Tutti e tre gli standard post-quantistici NIST — **ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204)
e **SLH-DSA / SPHINCS+** (FIPS 205, tutti i 12 set di parametri SHA-2 e SHAKE) — sono
implementati direttamente in Verum puro dentro `core/security/pq/` sui moduli
SHA-2, SHA-3, SHAKE e CSPRNG di Verum, con zero shim C/C++ e zero
intrinsic di runtime non registrati.

:::


## Avvio rapido {#quick-start}

Esegui un ciclo completo deterministico di generazione delle chiavi, incapsulamento e decapsulamento FIPS 203 ML-KEM-768 in Verum puro:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## Perché post-quantistica adesso? {#why-post-quantum-now}

La crittografia classica a chiave pubblica (RSA, ECDH, ECDSA) si basa sulla
difficoltà della fattorizzazione dei numeri interi e del logaritmo discreto.
L'**algoritmo di Shor**, eseguito su un computer quantistico sufficientemente grande,
risolve entrambi i problemi in tempo polinomiale. Nessun computer quantistico di questo tipo
esiste oggi, ma:

- «Registra ora, decifra dopo» — un avversario che registra gli handshake TLS
  odierni potrà decifrarli quando arriverà un computer quantistico.
  I dati con lunga durata di riservatezza (cartelle cliniche, segreti
  di Stato) sono già a rischio *oggi*.
- Il NIST ha finalizzato tre standard PQ nell'agosto 2024. Browser e
  grandi CDN li hanno distribuiti in produzione:
  - Chrome 131+ (X25519MLKEM768 predefinito).
  - Cloudflare (ampia adozione su tutto il traffico HTTPS).
  - Apple iMessage (distribuzione di PQ3).

Verum include tutti e tre gli standard PQ NIST finalizzati nell'agosto 2024:

| Standard | Scopo | Ruolo |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, già Kyber) | Key Encapsulation Mechanism | Sostituto di ECDH classico / ibrido |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, già Dilithium) | Firma digitale | Sostituto di RSA / ECDSA classici |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, già SPHINCS+) | Firma digitale | Copertura contro violazioni della struttura algebrica di ML-DSA — la sicurezza poggia unicamente sulla resistenza alle collisioni dell'hash |

## Quando serve la crittografia PQ? {#when-do-i-need-pq-crypto}

Già da ora, per i protocolli che richiedono protezione contro attacchi
«registra ora, decifra dopo»: componete uno scambio di chiavi **ibrido**
`X25519 + ML-KEM-768` usando `core.security.ecc.x25519`,
`core.security.pq.ml_kem` e `core.security.kdf.hkdf` (nota: `core.net.tls` /
`core.net.tls13` negozia attualmente i classici `X25519` e `Secp256r1` e
non collega ancora `X25519MLKEM768` negli handshake TLS 1.3).

Ibrido significa: eseguire X25519 E ML-KEM-768 simultaneamente, combinare i
due segreti condivisi tramite HKDF. È sicuro fintanto che ALMENO UNO dei due schemi regge —
doppia protezione contro entrambi gli scenari:

- Una violazione classica di ML-KEM (lo schema PQ è più recente, meno studiato).
- Una violazione quantistica di X25519 (la minaccia a lungo termine).

Per le firme su certificati / aggiornamenti software: l'ecosistema è
ancora in fase di transizione. ML-DSA è approvato dal FIPS, ma pochissime catene X.509
lo usano oggi (la compressione/dimensione dei certificati è un ostacolo alla diffusione).
Usatelo per l'autenticazione interna service-to-service dove controllate entrambe
le estremità; rimandatene l'adozione per la PKI pubblica finché l'ecosistema delle CA non si adeguerà.

## Architettura: Verum puro {#architecture-pure-verum}

Tutti e tre i moduli post-quantistici sono implementati direttamente in Verum puro senza
livelli intermedi C/C++ e senza dipendenze FFI esterne:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 con aritmetica polinomiale NTT su `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) e `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 con aritmetica NTT, rejection sampling, firma hedged/deterministica e firma/verifica vincolata al contesto.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA su tutti i 12 set di parametri (SHA-2 e SHAKE, `s`/`f`) mediante costruzione treehash rigorosamente iterativa e priva di ricorsione.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### Cos'è ML-KEM? {#what-is-ml-kem}

Un **Key Encapsulation Mechanism** (KEM) è una variante a due messaggi della
cifratura a chiave pubblica:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   uses pk_A,   │
                                  │   produces     │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  uses sk_A,  │
   │  recovers ss │
   └──────────────┘
```

`ss` è il segreto condiviso (32 byte per ML-KEM). Dopo un invio di
chiavi pubbliche e un invio di testi cifrati, entrambe le parti possiedono `ss`. A differenza di ECDH, questo meccanismo
è asimmetrico — solo il detentore di `sk_A` può decapsulare.

### Set di parametri {#parameter-sets}

FIPS 203 §8 definisce tre set di parametri:

| Variante | Categoria NIST | Sicurezza | PK | SK | CT | Uso |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Categoria 1 | ~128-bit | 800 B | 1632 B | 768 B | Vincoli di dimensione |
| ML-KEM-768 | Categoria 3 | ~192-bit | 1184 B | 2400 B | 1088 B | **Predefinito consigliato** (TLS) |
| ML-KEM-1024 | Categoria 5 | ~256-bit | 1568 B | 3168 B | 1568 B | Margine ad alta sicurezza |

L'ibrido `X25519MLKEM768` di TLS 1.3 / QUIC utilizza la variante intermedia
perché bilancia il margine di sicurezza con la larghezza di banda dell'handshake.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Costanti di lunghezza
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Operazioni
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // lunghezza = variant.public_key_len()
    public secret_key: List<Byte>,    // lunghezza = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // lunghezza = variant.ciphertext_len()
    public shared_secret: List<Byte>, // lunghezza = 32 sempre
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Punti di ingresso interni deterministici FIPS 203 (per test a risposta nota):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Metodi ausiliari sulla variante:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // sempre 32
}
```

### Errori {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // raro — solo per input malformati
```

Nota: nelle implementazioni corrette **il decapsulamento non fallisce mai per un
testo cifrato autenticamente non valido**. ML-KEM è sicuro IND-CCA2 tramite la
trasformazione di Fujisaki-Okamoto; il testo cifrato di un attaccante produce un
segreto condiviso deterministico a «rifiuto implicito» che il peer utilizzerà,
portando a una mancata corrispondenza di autenticazione a valle anziché a
un errore osservabile. Questo protegge dagli oracoli a testo cifrato scelto.

### Avvio rapido — ciclo completo PQ-KEM {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice genera una coppia di chiavi.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice pubblica alice.public_key; Bob la recupera.
    // … rete …

    // 3. Bob incapsula rispetto alla PK di Alice.
    //    Ottiene: un testo cifrato da inviare e un segreto condiviso da conservare.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … invia bob_enc.ciphertext ad Alice …

    // 4. Alice decapsula con la sua chiave segreta.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### KEX ibrido PQ con X25519 {#pq-hybrid-kex-with-x25519}

Lo schema canonico per TLS 1.3 / QUIC:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// Il client annuncia SIA una share classica SIA una share PQ.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// Il `key_share` del client inviato in rete = ecdh_pk || pq_kp.public_key

// Il server riceve, incapsula, rinvia entrambe le share:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Combinazione: il segreto condiviso "ibrido" è ecdh_ss || pq_ss, poi passato in HKDF.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Le applicazioni che necessitano di un accordo di chiavi ibrido post-quantistico
possono collegare questa composizione direttamente su `X25519`, `ml_kem` e
`hkdf_sha256` (gli handshake TLS 1.3 integrati in `core.net.tls` negoziano
attualmente `X25519` e `Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### Cos'è ML-DSA? {#what-is-ml-dsa}

Uno schema di firma digitale. Alice firma un messaggio con la sua chiave
segreta; chiunque possieda la sua chiave pubblica può verificare la firma. A differenza di
ECDH/ML-KEM (segreto condiviso tra due parti), le firme offrono
*verificabilità pubblica*.

### Set di parametri {#parameter-sets-1}

FIPS 204 §3.6:

| Variante | Categoria NIST | Sicurezza | PK | SK | Firma | Uso |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Categoria 2 | ~128-bit | 1312 B | 2560 B | 2420 B | Vincoli di dimensione |
| ML-DSA-65 | Categoria 3 | ~192-bit | 1952 B | 4032 B | 3309 B | **Predefinito consigliato** |
| ML-DSA-87 | Categoria 5 | ~256-bit | 2592 B | 4896 B | 4627 B | Margine ad alta sicurezza |

Le firme sono molto più grandi di quelle classiche (firma ECDSA P-256 = 64
byte). Le catene di certificati comportano un costo di banda sensibile — questo
è oggi il principale ostacolo all'adozione nella PKI pubblica.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Costanti
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Operazioni
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Si noti che `ml_dsa_verify` restituisce `Result<Bool, PqError>`:

- `Result.Ok(true)` — firma valida.
- `Result.Ok(false)` — firma non valida (inclusa lunghezza della firma errata o contesto più lungo di 255 byte).
- `Result.Err(PqError.InvalidKeyLength { ... })` — lunghezza della chiave pubblica errata.

### Esempio rapido {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Firmatario
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Verificatore (parte separata, già in possesso di kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Firma hedged {#hedged-signing}

FIPS 204 §6 definisce sia firme **deterministiche** sia firme **hedged**.
`ml_dsa_sign` di Verum utilizza la firma hedged: ogni
firma campiona nuova casualità dal CSPRNG di runtime,
combinata con l'hash del messaggio. Ciò difende dagli attacchi di
fault-injection sulle firme deterministiche mantenendo al contempo le
proprietà di sicurezza di entrambe le modalità.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### Cos'è SPHINCS+ {#what-is-sphincs}

Uno schema di firma digitale *stateless basato su hash*. La sicurezza si fonda
su **resistenza alle collisioni + resistenza alla seconda preimmagine** della
funzione di hash sottostante — e su nient'altro. Nessuna struttura algebrica,
nessuna assunzione sui reticoli, nessun problema di teoria dei numeri.

Questo rende SPHINCS+ l'opzione PQ più conservativa disponibile:
gli algoritmi quantistici noti (Grover e la variante di Brassard) limitano
l'attacco a un fattore di lavoro generico O(2^(n/2)), che è lo stesso
limite inferiore affrontato da ogni primitiva basata su hash. Se la crittoanalisi sui reticoli
dovesse progredire più rapidamente del previsto e ML-DSA cedesse, SPHINCS+ è il
fallback che non condivide la stessa modalità di guasto.

### Compromessi rispetto a ML-DSA {#trade-offs-vs-ml-dsa}

| Proprietà | SPHINCS+ | ML-DSA |
|---|---|---|
| Chiave pubblica | 32–64 B | 1.3–2.6 KB |
| Chiave segreta | 64–128 B | 2.5–4.9 KB |
| Firma | 7.8–49.9 KB | 2.4–4.6 KB |
| Throughput di firma | lento (~3–100 ms) | veloce (~0.5–2 ms) |
| Throughput di verifica | veloce (~30–200 µs) | veloce (~50–200 µs) |
| Assunzione di sicurezza | solo resistenza alle collisioni dell'hash | reticoli (M-LWE / M-SIS) |

La maggior parte delle distribuzioni in produzione usa ML-DSA come firma primaria
e SPHINCS+ come copertura — ad esempio certificati ibridi X.509
con doppia firma su entrambi gli schemi. L'applicazione può
fidarsi dell'unione; un attaccante deve violarli entrambi.

### Dodici set di parametri {#twelve-parameter-sets}

Dodici set di parametri standardizzati (FIPS 205 §10.1 Tabella 2):

* **Famiglia hash** — SHA-2 o SHAKE.
* **Livello di sicurezza** — 128 / 192 / 256 bit PQ.
* **Variante** — `s` (firma piccola, firma più lenta) o `f` (firma veloce, firma più grande).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

I metodi di accesso alle dimensioni per variante rispecchiano ML-DSA:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3, o 5
    public fn is_fast(&self) -> Bool;          // true per le varianti `f`
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Firma hedged (predefinita) {#hedged-signing-default}

`slh_dsa_sign` è hedged secondo FIPS 205 Alg. 19/22: viene estratta nuova
casualità di `n` byte (`opt_rand`) da `core.random.secure.secure_random_bytes(n)`
e passata direttamente in `PRF_msg(SK.prf, opt_rand, M')`. Se il CSPRNG
restituisce meno di `n` byte, ripiega su `PK.seed` (modalità
deterministica) — la firma resta valida; l'unica perdita riguarda la resistenza
a fault-injection. Sono inoltre esportati i punti di ingresso deterministici
(`slh_dsa_sign_deterministic`) e vincolati al contesto
(`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`).

### Quando scegliere ciascuna variante {#when-to-choose-which-variant}

| Scenario | Consigliata |
|---|---|
| Budget ridotto per pubkey on-chain; firma una tantum | `SlhDsaSha2_128s` |
| Firma veloce per log-streaming ad alto throughput | `SlhDsaSha2_128f` |
| Massima sicurezza PQ a 256 bit; firma una volta, verifica molte | `SlhDsaSha2_256s` |
| Stack crittografico interamente SHAKE | corrispondente `SlhDsaShake_*` |

---

## Considerazioni sulla sicurezza {#security-considerations}

### Rifiuto implicito in ML-KEM {#implicit-rejection-in-ml-kem}

`decapsulate` di ML-KEM non restituisce **mai** un errore esplicito di «testo cifrato
non valido» per un input ben formato della lunghezza corretta.
Un attaccante che invia un testo cifrato casuale riceve in risposta un
segreto condiviso deterministico — nello specifico, `Hash(sk, ct)` — che
non può prevedere senza `sk`.

Questa è la proprietà chiave della trasformazione di Fujisaki-Okamoto: l'uso
a valle del segreto condiviso «sbagliato» porta a fallimenti di autenticazione
lontano dal decapsulamento, senza fornire all'attaccante nulla da
imparare.

Il vostro protocollo deve continuare a usare il segreto condiviso restituito e
lasciare che fallisca la normale autenticazione AEAD. **Non** gestite come caso speciale
un testo cifrato che «sembra errato» rifiutandolo in anticipo — ciò farebbe trapelare
informazioni.

### Archiviazione delle chiavi {#key-storage}

- Le chiavi segrete ML-KEM sono grandi 1.6–3.2 KiB — non un singolo valore compatto come
  uno scalare ECDH a 32 byte. Conservatele con attenzione; non scambiate porzioni
  con altre chiavi.
- Le chiavi segrete ML-DSA sono grandi 2.5–4.9 KiB.
- Azzerate la memoria al drop; preferite keystore hardware per le chiavi a lungo termine.

### Canali laterali {#side-channels}

- Tutti e tre gli schemi sono implementati in Verum puro con disciplina a
  tempo costante; le operazioni sui reticoli e sugli alberi di hash evitano
  diramazioni su bit segreti.
- La moltiplicazione polinomiale (il percorso critico) usa trasformate number-theoretic
  (NTT) che sono nativamente a tempo costante.
- Zero tabelle indicizzate da bit segreti.

### Ibrido con crittografia classica — consigliato {#hybrid-with-classical-recommended}

Nessuno degli schemi PQ ha ricevuto i decenni di esame crittoanalitico
di cui godono RSA / ECC. Il consenso della comunità (NIST, IETF, Chrome,
Cloudflare, …) è di distribuire **ibridi** per il prossimo futuro.
Anche qualora venisse scoperta una violazione di ML-KEM, il ramo classico X25519
mantiene sicuro l'handshake.

Componete `X25519` + `ml_kem` + `hkdf_sha256` ogni volta che un protocollo
richiede uno scambio di chiavi ibrido (`core.net.tls` negozia attualmente
i classici `X25519` e `Secp256r1`).

### Replay delle firme {#signature-replay}

ML-DSA garantisce la *non ripudiabilità* di chi ha firmato un messaggio, ma NON
la prevenzione del replay. Includete sempre un identificatore univoco (nonce,
timestamp, numero di sequenza) nel messaggio firmato se il replay costituisce
un rischio.

---

## Caratteristiche prestazionali {#performance-characteristics}

Tutti e tre gli schemi vengono eseguiti tramite implementazioni in Verum puro di
NTT, SHA-2 e SHA-3/SHAKE senza librerie C esterne. Le operazioni ML-KEM
richiedono meno di un millisecondo in codice nativo (diverse volte più lente di
ECDH X25519); la firma ML-DSA presenta una latenza variabile a causa del ciclo
di rejection sampling; le varianti `f` di SLH-DSA ottimizzano la latenza di firma
a scapito di firme più grandi, mentre le varianti `s` minimizzano la dimensione
della firma.

## Vettori di test {#test-vectors}

I vettori di risposta nota NIST ACVP pubblicati coprono ML-KEM, ML-DSA e SLH-DSA:

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Le directory dei test di conformità si trovano in `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa` e `core-tests/security/pq/sphincs_plus`
(superati sotto l'interprete; la parità AOT nativa è tracciata separatamente).

---

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 set di parametri |
| `core/security/pq/mod.vr`          | Riesportazioni pubbliche |

## Moduli correlati {#related-modules}

- [`core.security.ecc.x25519`](/it/docs/stdlib/security/ecc) — da abbinare
  a ML-KEM per KEX ibrido PQ.
- [`core.security.kdf.hkdf`](/it/docs/stdlib/security/kdf) — combina
  i segreti condivisi ibridi tramite HKDF.
- [`core.net.tls`](/it/docs/stdlib/net/tls/) — trasporto TLS 1.3 (negozia attualmente `X25519` e `Secp256r1`).

## Riferimenti {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — progettazione ibrida TLS
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, «Post-quantum cryptography» (2017), *Nature*
