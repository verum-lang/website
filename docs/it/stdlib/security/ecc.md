---
sidebar_position: 7
title: "ecc — crittografia su curve ellittiche"
description: "Firme Ed25519, ECDH X25519, ECDSA/ECDH NIST P-256, ECVRF (RFC 9381) e firme a soglia su curva pairing-friendly BLS12-381."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementazioni in puro Verum di Ed25519, NIST P-256, X25519, ECVRF e BLS12-381. Le suite di conformità sotto core-tests/security/ecc/* restano non verificate nell'inventario; X25519 riproduce i vettori RFC 7748 sotto l'interprete e BLS12-381 viene eseguito nativamente in AOT di Livello 1."
locale: "it"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/it/docs/stdlib/security/ecc"
---

# `core.security.ecc` — crittografia su curve ellittiche {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5 (`byte-primitive`) — Firme su curve ellittiche, scambio di chiavi, VRF e pairing in puro Verum**

:::info{title="Implementazioni di curve in pure Verum"}

`core.security.ecc` fornisce implementazioni in pure Verum di **Ed25519** (RFC 8032),
**NIST P-256** (FIPS 186-5), **ECVRF** (RFC 9381) e **BLS12-381** (firme,
pairing e aggregazione a soglia IETF draft-05), oltre a **X25519**
(RFC 7748) supportato dall'intrinsic VBC registrato `verum.x25519.scalar_mult`,
senza shim C/C++ e senza intrinsic non registrati. La decompressione dei punti,
il pairing Ate ottimale, il multi-pairing e la bilinearità per BLS12-381 in pure
Verum vengono eseguiti nativamente in AOT di Livello 1 senza libc al di fuori
dell'ABI di sistema operativo documentata.

:::

Il modulo dichiara cinque interfacce di curve.

| Primitiva | Curva | Caso d'uso |
|---|---|---|
| **`ed25519`** | Edwards25519 | Schema di firma moderno predefinito — SSH, Signal, WireGuard, certificati TLS 1.3 moderni, JWT EdDSA. Compatto (32 B pk / 64 B sig), veloce, deterministico. |
| **`x25519`** | Curve25519 (Montgomery) | Primitiva ECDH predefinita — scambio di chiavi TLS 1.3 / QUIC, flussi triple-DH in stile X3DH. Si abbina a `pq.ml_kem` per l'ibrido PQ `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | Distribuzioni validate FIPS, JWS ES256, suite TLS ECDSA. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Verifiable Random Function — elezione del leader, sortition, lotterie, NSEC5. Riutilizza la coppia di chiavi Ed25519. |
| **`bls12_381`** | BLS12-381 (pairing-friendly) | Firme a soglia + multi-sig + aggregate, backend di pairing ZK (Halo2 / KZG10). Adottata da Eth2 PoS, Drand, Filecoin, Zcash Sapling, certificati compatti Algorand, Chia. |

## Avvio rapido {#quick-start}

Deriva una chiave pubblica Ed25519 da un seed di 32 byte, firma un messaggio in modo deterministico secondo la RFC 8032 e verifica che una manomissione fallisca l'autenticazione:

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519` implementa la firma deterministica Ed25519 e la
verifica rigorosa RFC 8032 §5.1.7 in puro Verum su GF(2^255 − 19).
È la scelta moderna predefinita per le firme in SSH, JWT (`EdDSA`), COSE,
certificati X.509 e firma di rilasci.

### Superficie API {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| Elemento | Firma | Note |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | Estrae 32 byte da `core.random.secure` |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | Derivazione deterministica della chiave pubblica (`SHA-512(seed)`, clamping, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | Input slice validati per una lunghezza esatta del seed di 32 byte |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | Firma deterministica RFC 8032 §5.1.6 (nessun RNG al momento della firma) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | Firma su slice che restituisce un array fisso o una `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | Verifica rigorosa RFC 8032 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | Verifica rigorosa su slice |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | Produce il layout di interoperabilità a 64 byte `seed \|\| public_key` |

### Semantica di validazione rigorosa {#strict-validation-semantics}

`verify` e `verify_slices` rifiutano codifiche non canoniche e punti di
piccolo ordine prima di verificare l'equazione della firma:

- Uno scalare `S >= L` restituisce `Ed25519Error.Malformed`.
- Una chiave pubblica compressa o una codifica `R` non canonica, oppure qualsiasi
  chiave pubblica / `R` di piccolo ordine, restituisce `Ed25519Error.Malformed`.
- Una firma non corrispondente restituisce `Ed25519Error.VerificationFailed`,
  indipendente dal valore (nessun dettaglio interno esposto).

### Esempio rapido — firma e verifica Ed25519 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256` implementa NIST P-256 (`secp256r1`) in puro Verum
con aritmetica Montgomery CIOS 8×32 bit, addizione proiettiva completa di
Renes–Costello–Batina, firma deterministica ECDSA RFC 6979, firma ECDSA
non deterministica, accordo di chiavi ECDH e conversione ASN.1 DER
`ECDSA-Sig-Value` per interoperabilità X.509 / TLS / Sigstore.

### Superficie API {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B compressa o 65 B non compressa SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // ampiezza fissa r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| Categoria | Metodi su `P256` / `P256PublicKey` | Note |
|---|---|---|
| Generazione e importazione chiavi | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | Valida gli scalari privati in `[1, n - 1]` e rifiuta punti SEC 1 fuori curva o identità; `public_key` emette 65 byte SEC 1 non compressi (`0x04 \|\| x \|\| y`) |
| Accordo di chiavi ECDH | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | Restituisce la coordinata `x` condivisa da 32 byte big-endian; passare attraverso HKDF prima dell'uso simmetrico |
| ECDSA deterministico (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | Deriva il nonce `k` in modo deterministico tramite HMAC-SHA-256 DRBG (eliminando il recupero della chiave per riutilizzo del nonce) |
| ECDSA randomizzato | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | Estrae un nonce fresco dal CSPRNG per ciascuna firma |
| Verifica ECDSA | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | Controlli rigorosi di intervallo FIPS 186-5 §6.4.2 (`r, s` in `[1, n - 1]`) ed errore `VerificationFailed` indipendente dal valore |
| Interoperabilità ASN.1 DER | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | Converte tra `r \|\| s` ad ampiezza fissa e DER rigoroso `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) |

### Esempio rapido — ECDSA P-256, codifica DER ed ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // ECDSA deterministico RFC 6979 + round-trip DER per X.509 / TLS
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // Accordo di chiavi ECDH
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### Che cos'è ECDH e perché ci serve? {#what-is-ecdh-and-why-do-we-need-it}

Due parti vogliono accordarsi su un segreto condiviso senza mai inviarlo sulla
rete. Soluzione classica: [scambio di chiavi
Diffie–Hellman](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice:                               Bob:
    a  ← casuale                       b  ← casuale
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Entrambe ottengono S = g^(ab)
```

Un attaccante che osserva la rete vede `A` e `B`, ma per derivare `S` deve
calcolare `a` da `g^a` (il **problema del logaritmo discreto**, ritenuto
difficile).

La costruzione di Diffie-Hellman funziona in qualsiasi gruppo in cui il
logaritmo discreto è difficile. **Elliptic-Curve Diffie-Hellman** (ECDH) usa
un gruppo di punti su una curva ellittica anziché interi modulo un primo —
chiavi più piccole a parità di livello di sicurezza (32 byte contro ~400 byte).

### Perché Curve25519? {#why-curve25519}

Daniel J. Bernstein progettò Curve25519 nel 2005 con alcune scelte brillanti
che la rendono oggi la curva ECC più diffusa:

1. **Equazione:** `y^2 = x^3 + 486662 x^2 + x` sul campo primo
   `2^255 - 19` (da cui «25519»).
2. **Forma di Montgomery + Montgomery ladder** — la struttura algoritmica
   dominante viene eseguita naturalmente a tempo costante, senza diramazioni.
   Non occorrono accorgimenti speciali per evitare canali laterali temporali.
3. **Tutti gli scalari sono validi** — non serve verificare che uno scalare
   casuale a 32 byte rientri nell'intervallo valido. Basta applicare il clamping
   e procedere.
4. **Nessun attacco da sottogruppo di ordine primo** — i punti di piccolo
   sottogruppo coincidono esattamente con i «punti di basso ordine» che mappano
   al segreto condiviso tutto a zero, che RFC 8446 / RFC 7748 raccomandano di
   rifiutare (cosa che la nostra libreria fa automaticamente).
5. **Veloce in software.** ~50–100× più veloce di P-256 o P-384 senza
   accelerazione hardware. Ideale per mobile / embedded.

Adozione: predefinita in TLS 1.3 (RFC 8446), QUIC (RFC 9001), SSH, Signal,
WireGuard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi — in pratica ogni
protocollo di sicurezza moderno.

### Contesto post-quantistico {#post-quantum-context}

L'ECDH classico cede all'algoritmo di Shor su un computer quantistico. La
soluzione ibrida PQ odierna in TLS 1.3 / QUIC è lo scambio di chiavi **combinato**
`X25519MLKEM768` (Chrome 131+, Cloudflare ~36% di HTTPS, Apple iMessage):
eseguire X25519 E ML-KEM-768 simultaneamente, poi passare entrambi i segreti
condivisi insieme in una KDF. Lo scambio è sicuro se ALMENO UNO dei due è
sicuro — una doppia protezione sia contro eventuali violazioni classiche di
ML-KEM sia contro violazioni quantistiche di ECDH.

Una costruzione ibrida richiede sia la moltiplicazione scalare X25519 sia
l'incapsulamento di chiavi ML-KEM. Verum dichiara le due interfacce
separatamente. [Riferimento ML-KEM](/it/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Tipi
    X25519SecretKey,        // [Byte; 32] — scalare con clamping
    X25519PublicKey,        // [Byte; 32] — coordinata u
    X25519SharedSecret,     // [Byte; 32] — risultato di DH
    X25519Error,
    // Dimensioni
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — punto base RFC 7748 (u=9)
    // Operazioni
    X25519,                 // tipo namespace
};

public type X25519Error is
    | AllZeroOutput         // il peer ha inviato un punto di basso ordine (attacco!)
    | BackendNotReady;      // backend intrinsic mancante (errore di build)

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

Tutti e tre i tipi a 32 byte sono alias di tipo semantici `[Byte; 32]` che
distinguono chiaramente chiavi segrete, chiavi pubbliche e segreti condivisi
nelle firme dell'API.

## Avvio rapido — scambio ECDH completo {#quick-start-full-ecdh-exchange}

### Configurazione di entrambi gli estremi {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice (localmente)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (localmente)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Scambio su rete: Alice invia alice_pk a Bob, Bob invia bob_pk ad Alice ---

// Alice calcola il segreto condiviso
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob calcola il segreto condiviso
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Uso del segreto condiviso — sempre tramite HKDF {#using-the-shared-secret-always-via-hkdf}

Il segreto condiviso grezzo **non** è sicuro per l'uso diretto come chiave AEAD.
Elaboralo sempre tramite HKDF per ottenere chiavi di sessione distribuite
uniformemente:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... deriva mac_key, nonce_iv in modo analogo ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Questa è la forma base della catena di TLS 1.3 «early secret» → «handshake
secret» → «master secret».

### Vettori di test deterministici {#deterministic-test-vectors}

Per test riproducibili, fornisci direttamente uno scalare con clamping:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes applica il clamping automaticamente
```

Questo è lo scalare `alice` dalla RFC 7748 §6.1; abbinalo allo scalare di Bob
della stessa RFC per test round-trip deterministici.

---

## Dettagli dell'algoritmo — per specialisti {#algorithm-details-for-professionals}

### Clamping dello scalare (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 richiede che gli scalari soddisfino:

```
scalar[0]  &= 248     // azzera i 3 bit meno significativi
scalar[31] &= 127     // azzera il bit più significativo
scalar[31] |=  64     // imposta il secondo bit più significativo
```

Effetti:

1. Il bit più significativo è fisso → il numero di iterazioni della Montgomery
   ladder è costante indipendentemente dallo scalare segreto. Fondamentale per
   il tempo costante.
2. Azzerare i 3 bit bassi garantisce che lo scalare sia multiplo del cofattore
   (8) → elimina qualsiasi contributo dalla componente twist di piccolo ordine.
3. Impostare il bit 254 garantisce scalari ≥ 2^254 → impedisce una classe di
   attacchi su scalari deboli.

Le nostre funzioni `secret_key_from_bytes` e `generate_secret_key` applicano
questo clamping automaticamente. I chiamanti non vedono mai uno scalare senza
clamping.

### Montgomery ladder (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

La moltiplicazione scalare `k * P` su una curva di Montgomery usa la
**Montgomery ladder**:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

In pratica, le implementazioni usano uno **scambio condizionale** (`cswap`)
per unificare entrambi i rami in un unico percorso di codice a tempo costante.
Questo è ciò che rende Curve25519 notoriamente facile da implementare in modo
sicuro.

L'API X25519 delega la moltiplicazione scalare su Curve25519 a
`verum.x25519.scalar_mult`, che è registrata nel registro degli intrinsic VBC e
supporta sia la derivazione della chiave pubblica sia ECDH.

### Punto base {#base-point}

Il punto base della RFC 7748 è `u = 9`. Il calcolo di `public_key(sk)` esegue
la ladder sul punto base:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # in rappresentazione di Montgomery
```

`BASE_POINT` è esposto pubblicamente come `[Byte; 32]` (rappresentazione
little-endian di 9) per chiunque debba calcolare esplicitamente `sk * G` —
ad es. per verificare in batch più chiavi pubbliche.

### Rifiuto dell'output tutto a zero {#all-zero-output-rejection}

Quando il peer invia un «punto di basso ordine» (uno dei 12 punti di piccolo
ordine su Curve25519), il segreto condiviso `sk * peer_pk` è **il punto tutto
a zero**. Ciò può accadere:

- **Accidentalmente** — implementazioni difettose che generano chiavi spazzatura.
- **Maliziosamente** — in certi scenari di attacco agli handshake TLS,
  `all-zero shared secret` consente all'attaccante di forzare le chiavi di
  sessione a un valore noto.

RFC 8446 §7.4.2 e RFC 7748 §6.1 impongono entrambi di rifiutare i segreti
condivisi tutti a zero. `diffie_hellman` di Verum lo fa automaticamente e
restituisce `Result.Err(X25519Error.AllZeroOutput)`. I chiamanti dovrebbero trattare
questo errore come un fallimento fatale dell'handshake.

### Dimensioni e conversioni {#sizes-and-conversions}

Tutti e tre i tipi sono `[Byte; 32]` sul filo:

- **Chiave segreta**: scalare con clamping, byte in little-endian. Non
  rivelare mai.
- **Chiave pubblica**: coordinata u (Montgomery-X) di `sk * G`. Sicura da
  inviare in chiaro.
- **Segreto condiviso**: coordinata u di `sk * peer_pk`. Elaborare tramite HKDF
  prima dell'uso.

### Proprietà contributiva — perché `AllZeroOutput` conta {#contributory-property-why-allzerooutput-matters}

La RFC 7748 specifica che `X25519(k, u)` **è** la coordinata u di `k * u`. NON
specifica se debba essere rifiutato per valori u «degeneri». La RFC definisce
questa scelta «contributory» contro «non-contributory»:

- **Contributiva** (ciò che fanno TLS 1.3 / QUIC): rifiuta l'output tutto a
  zero. Richiede che entrambe le parti contribuiscano in modo non banale al
  segreto.
- **Non contributiva** (ciò che fa Signal): accetta l'output tutto a zero e
  deriva ulteriori chiavi da esso. Questo consente a un partecipante di
  decidere unilateralmente il segreto condiviso.

Per impostazione predefinita adottiamo la modalità contributiva perché è ciò di
cui ha bisogno TLS 1.3. Se ti serve la modalità non contributiva (Signal, alcune
varianti di X3DH), intercetta `AllZeroOutput` e prosegui.

---

## Considerazioni sulla sicurezza {#security-considerations}

`X25519.generate_secret_key()` riempie un array fisso dal sistema operativo.
Entrambi i costruttori di chiavi segrete X25519 azzerano i tre bit meno
significativi del primo byte, azzerano il bit più significativo dell'ultimo
byte e impostano il suo secondo bit più significativo.
`X25519.diffie_hellman` controlla tutti i 32 byte dopo la moltiplicazione
scalare e restituisce `X25519Error.AllZeroOutput` in caso di risultato tutto a
zero.

### Cosa devi gestire tu {#what-you-must-handle}

- **Archiviazione delle chiavi segrete.** Gli scalari a 32 byte con clamping
  sono sensibili quanto le chiavi a lungo termine. Archiviali in un keystore
  sicuro; azzera la memoria al drop (vedi [`core.subtle`](/it/docs/stdlib/subtle) per
  `core.subtle.zeroize.secure_zero`).
- **KDF a valle.** Non usare mai il valore grezzo `X25519SharedSecret` come
  chiave AEAD. Elaboralo tramite HKDF con un salt e un contesto `info`
  specifici del protocollo (vedi [`kdf`](/it/docs/stdlib/security/kdf)).
- **Prevenzione dei replay.** ECDH da solo non previene i replay. Abbinalo a
  un nonce o a un numero di sequenza.
- **Autenticazione.** ECDH effimero-effimero garantisce perfect forward secrecy
  MA nessuna autenticazione. Combinalo con firme (Ed25519 o ML-DSA) se devi
  sapere con certezza di parlare con il peer corretto.

### Attacco con punto di basso ordine in dettaglio {#low-order-point-attack-in-detail}

Se il peer invia:

- Il punto identità (`u = 0`),
- La coordinata `y` di un punto di torsione di ordine 2, 4 o 8, oppure
- Una delle 9 coordinate u specifiche di «piccolo ordine» elencate in
  [Curve25519](https://cr.yp.to/ecdh.html),

allora `sk * peer_pk` è sempre uguale all'identità, indipendentemente dalla tua
chiave segreta. Ciò significa che il segreto condiviso è identico per ogni
partecipante — l'attaccante sa esattamente qual è.

La nostra `diffie_hellman` calcola il risultato, lo confronta con il pattern
tutto a zero e restituisce `AllZeroOutput` in modo che l'handshake fallisca in
sicurezza.

### DH non autenticato — la metà mancante {#unauthenticated-dh-the-missing-half}

X25519 fornisce **riservatezza** (l'attaccante non può apprendere il segreto
condiviso) ma NON **autenticazione** (l'attaccante potrebbe fingersi il peer
con un man-in-the-middle). I protocolli reali abbinano ECDH a:

- **Chiavi effimere firmate da certificato** (TLS 1.3 con
  `CertificateVerify`).
- **Chiavi di identità pre-condivise** (Signal, Noise).
- **Verifica TOFU / impronta** (known-hosts di SSH).

La primitiva `X25519` da sola è un livello di uno stack di autenticazione più
ampio. Non usarla nuda a meno che entrambe le parti non dispongano già di un
canale autenticato.

---

## Vettori di test — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Questi valori provengono dalla RFC 7748 e forniscono i risultati attesi per la
moltiplicazione scalare. L'operazione di clamping disponibile può essere
verificata separatamente.

---

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/security/ecc/ed25519.vr`   | Firme Ed25519 in pure Verum (RFC 8032) |
| `core/security/ecc/p256.vr`      | ECDH & ECDSA NIST P-256 in pure Verum (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | ECDH Curve25519 / X25519 con Montgomery-ladder (RFC 7748) |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI in pure Verum secondo RFC 9381 |
| `core/security/ecc/bls12_381.vr` | Operazioni di gruppo BLS12-381, pairing Ate ottimale, firme IETF & soglia in pure Verum |

## Moduli correlati {#related-modules}

- [`core.security.pq.ml_kem`](/it/docs/stdlib/security/pq) — abbina con
  X25519 per l'ibrido PQ `X25519MLKEM768`.
- [`core.security.kdf.hkdf`](/it/docs/stdlib/security/kdf) — post-elabora
  sempre il segreto condiviso tramite HKDF.
- [`core.subtle`](/it/docs/stdlib/subtle) — `core.subtle.zeroize.secure_zero`
  per azzerare la memoria degli scalari; `core.subtle.constant_time.constant_time_eq` se confronti
  chiavi pubbliche.
- [`core.net.tls`](/it/docs/stdlib/net/tls/) — utilizza X25519 nel `key_share`
  dell'handshake TLS 1.3.

## Riferimenti {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — `key_share` di TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [The fiat-crypto project](https://github.com/mit-plv/fiat-crypto) — ricerca sulla sintesi di aritmetica di campo verificata
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Raccomandazioni per la crittografia basata sul logaritmo discreto

---

## ECVRF — Verifiable Random Function (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

Una VRF è una funzione pseudocasuale «verificabile»: il titolare della chiave
segreta produce un output univoco per qualsiasi input insieme a una *prova* di
correttezza; chiunque disponga della chiave pubblica può verificare la prova.
L'output è non falsificabile e pseudocasuale anche rispetto alla chiave
pubblica.

### Dove vengono usate le VRF {#where-vrfs-are-used}

* **Elezione equa del leader** — proponente del blocco selezionato tramite VRF
  su un seed di round. La leadership è verificabile ma imprevedibile in
  anticipo.
* **Sortition** in comitati pesati sullo stake (Algorand, drand).
* **Anti-enumerazione in DNS** — NSEC5 usa VRF per nascondere l'insieme di
  esistenza dei record di zona.
* **Lotterie / distribuzione VRF-NFT** — casualità on-chain dimostrabilmente equa.

### Suite di cifratura {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — gruppo Edwards25519 + hash
SHA-512 + hash-to-curve try-and-increment. Questa è la suite di cifratura
ECVRF standard fornita da `core.security.ecc.vrf`.

### Dimensioni su rete {#wire-sizes}

| Oggetto | Dimensione |
|--------|------|
| Chiave segreta (= seed Ed25519) | 32 B |
| Chiave pubblica | 32 B |
| Prova π (Γ‖c‖s = 32+16+32) | 80 B |
| Output β (SHA-512 della codifica canonica di Γ) | 64 B |

### Riutilizzo della chiave con Ed25519 {#key-reuse-with-ed25519}

La sk da 32 byte **è** bit per bit il seed Ed25519; la pk da 32 byte **è**
bit per bit la chiave pubblica Ed25519. La separazione di dominio deriva dal
tag della suite ECVRF (`0x03`) anteposto a ogni hash interno, così una singola
chiave di account serve entrambi i protocolli senza falsificazioni tra
protocolli (RFC 9381 §3 approva questo doppio uso).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Prove — deterministico; stesso (sk, alpha) → stesso (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — pseudocasuale)

// Verify — il rifiuto in strict-mode (s ≥ L, Γ fuori curva, pk di basso ordine)
// emerge come VrfError tipizzato.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Estrazione numerica in [0, modulus) — priva di bias tramite rejection.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Determinismo {#determinism}

Come la firma Ed25519, `prove` di ECVRF è **completamente deterministico**.
Nessuna casualità fresca al momento della generazione della prova. Il nonce
deterministico viene derivato da `sk` e `alpha` tramite SHA-512 (RFC 9381
§5.4.2.2).

### Riferimenti {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* Cronologia draft IRTF CFRG — `draft-irtf-cfrg-vrf-15` (confluito nella RFC 9381 senza errata).

---

## BLS12-381 — firme a soglia su curva pairing-friendly {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 è la curva ellittica pairing-friendly adottata dai protocolli moderni
che necessitano di firme brevi unite a composizione a soglia o aggregata: Eth2
PoS, Drand, Filecoin, Zcash Sapling/Orchard, certificati compatti Algorand,
Chia.

### Riepilogo della curva {#curve-summary}

* Campo primo 𝔽_p con p ≈ 2³⁸¹ (sicurezza classica ~128 bit).
* G1: sottogruppo di ordine primo di E(𝔽_p) di ordine r ≈ 2²⁵⁵.
  Punto compresso: **48 B**.
* G2: sottogruppo di ordine primo di E'(𝔽_p²) dello stesso ordine r.
  Punto compresso: **96 B**.
* GT: radici r-esime dell'unità in 𝔽_p¹². Target del pairing. **576 B** (12 × 48 B).
* Pairing e: G1 × G2 → GT (Ate ottimale, ciclo di Miller a ~64 bit).

### Due suite di cifratura {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // pubkey G1 (48 B), sig G2 (96 B) — predefinita Eth2 / Drand
    | MinSig;   // pubkey G2 (96 B), sig G1 (48 B) — Filecoin StorageMarket
```

Il draft IETF fissa entrambe. `MinPk` è canonica per il BFT dei validatori a
soglia e multi-sig (ogni chain moderna con set di validatori la usa). `MinSig`
è canonica dove prevalgono le firme individuali.

Mescolare le suite all'interno di un'aggregazione solleva `BlsError.AggregateMismatch`
a runtime — la regola portante che previene la maggior parte dei bug BLS in
produzione.

### Superficie API {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// Generazione delle chiavi.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Firma + verifica.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Multi-sig (tutti firmano lo stesso m). PoP richiesta prima.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Verifica aggregata (ciascun firmatario ha il proprio messaggio).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`, consentendo asserzioni di uguaglianza dirette (`==` / `!=`) e diagnostiche formattate su tutte e otto le varianti di errore.

### Soglia (Shamir t-su-n) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// Combina ≥ t quote in una firma completa sotto la chiave pubblica di gruppo.
// Interpolazione di Lagrange in 𝔽_r su ID di quota distinti.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Hash-to-curve {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` e `G2Point.hash_to_curve(msg, dst)`
implementano RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256. I tag DST sono fissati
da `BlsCipherSuite.dst()` secondo il draft IETF §4.2.3.

### Implementazione in pure Verum {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` è un'implementazione completa **al 100% in
pure Verum**, senza FFI, senza shim C/C++ e senza intrinsic non registrati:

- **Aritmetica di campo e torre**: aritmetica Montgomery CIOS con limb a 32 bit su `UInt64` (12 limb per `F_p`, 8 limb per `F_r`) e l'intera torre di estensioni `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Leggi di gruppo e controlli di sottogruppo**: formule complete di addizione proiettiva per `E_1` / `E_2`, controlli rapidi di appartenenza ai sottogruppi `G1` / `G2` e hash-to-curve SSWU RFC 9380 con mappe 11-isogenia / 3-isogenia e clearing del cofattore.
- **Pairing e firme**: pairing Ate ottimale (`pairing`) e multi-pairing (`multi_pairing`) con esponente finale ottimale, firma/verifica BLS IETF draft-05, prove di possesso (`prove_possession` / `verify_possession`), aggregazione di firme e chiavi pubbliche e ricostruzione a soglia di Shamir `t`-su-`n` (`threshold_combine`).
- **Esecuzione nativa AOT di Livello 1**: la decompressione dei punti (`G1Point.from_compressed` / `G2Point.from_compressed`), il pairing Ate ottimale, il multi-pairing e la bilinearità vengono eseguiti nativamente sia in AOT di Livello 1 sia al Livello 0, senza libc al di fuori dell'ABI di sistema operativo documentata.

### Riferimenti {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — Firme BLS IETF
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — Fissazione dei parametri BLS12-381
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Hashing verso curve ellittiche
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — tecnica anti-rogue-key
