---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 e Argon2id"
description: "Funzioni di derivazione delle chiavi — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018) e Argon2id memory-hard (RFC 9106)."
status: partial
status_detail: "HKDF e PBKDF2 risiedono nel Ring 1.5 (primitive su byte) e passano sotto l'interprete (core-tests/security/kdf/{hkdf, pbkdf2}); Argon2id risiede nel Ring 5 (dominio) e core-tests/security/kdf/argon2 resta non verificato nell'inventario di conformità."
locale: "it"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/it/docs/stdlib/security/kdf"
---

# `core.security.kdf` — funzioni di derivazione delle chiavi {#core-security-kdf-key-derivation-functions}

**Ring 1.5 (`hkdf`, `pbkdf2`) / Ring 5 (`argon2`) — Funzioni di derivazione delle chiavi e password-stretching in Verum puro**

| Sottomodulo | Standard | Ring | Entropia in ingresso | Uso tipico |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | IKM ad alta entropia (ECDH, CSPRNG, HSM) | Key schedule TLS 1.3 / QUIC, sotto-chiavi con separazione di dominio |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | Password a bassa entropia | Password-stretching FIPS 140, SCRAM-SHA-256, KDF legacy |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | Password a bassa entropia | Hashing moderno di password memory-hard e derivazione delle chiavi |

## Avvio rapido {#quick-start}

Deriva chiavi indipendenti da 32 byte con separazione di dominio a partire da un materiale chiave in ingresso condiviso tramite `hkdf_sha256`:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Un contesto di separazione di dominio indipendente produce una chiave distinta
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## Che cos'è una KDF e perché ne abbiamo bisogno? {#what-is-a-kdf-and-why-do-we-need-one}

Una **Key Derivation Function** (KDF) trasforma un singolo segreto in molti
segreti. Disponi di un segreto «radice» — ad esempio l'output di uno scambio
Diffie-Hellman, una password principale o un segreto caricato da un HSM — e da
esso hai bisogno di ottenere:

- una chiave di cifratura AEAD,
- una chiave MAC separata,
- un IV / nonce,
- sotto-chiavi specifiche dell'applicazione (una per sessione, una per tenant, …),

tutte crittograficamente indipendenti. Non puoi semplicemente suddividere il
segreto radice: cosa succede se è lungo 128 bit ma ti servono tre chiavi da 256
bit? E cosa succede se ti serve indipendenza crittografica tra le sotto-chiavi in
modo che la compromissione di una non comprometta le altre?

Una KDF risolve esattamente questo problema. Fornisci:

1. del **materiale chiave in ingresso** (IKM) — il tuo segreto radice,
2. un **salt** facoltativo — una stringa non segreta usata per diversificare,
3. una stringa **info** per ciascun output — un tag di separazione di dominio,
4. la **lunghezza desiderata dell'output**.

Restituisce byte di output crittograficamente robusti e apparentemente
indipendenti. Valori `info` diversi producono chiavi indipendenti dallo stesso
IKM; non esiste alcun modo (data la crittografia attuale) di recuperare l'IKM
dall'output né di prevedere un output a partire da un altro.

## HKDF — la risposta standard {#hkdf-the-standard-answer}

Esistono diverse KDF diffuse (PBKDF2, Argon2, scrypt, KDF1, KDF2, X9.63). Per
la maggior parte dei protocolli moderni la risposta giusta è **HKDF**, definita
nella [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Standardizzata.
- Costruita su HMAC, quindi la sua sicurezza si riduce alla sicurezza dell'hash
  sottostante.
- Supporta lunghezze di output arbitrarie.
- Usata dalla pianificazione delle chiavi di TLS 1.3, dal keying di QUIC, dal
  protocollo Signal, dalla derivazione moderna dei token OAuth, da WireGuard, dal
  framework Noise, …

**PBKDF2 / Argon2 / scrypt sono tutt'altra cosa** — sono KDF *basate su
password* progettate per essere lente. Usale per le password, non per derivare
chiavi di sessione. HKDF è pensata per quando possiedi già un IKM ad alta
entropia (segreto condiviso DH, byte casuali).

## Due fasi: Extract poi Expand {#two-stage-extract-then-expand}

HKDF opera in due fasi:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ output bytes
  salt ───▶│  HMAC-based │        │  HMAC-based  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract** comprime un input potenzialmente debole (IKM + salt) in una *chiave
pseudocasuale* (PRK) distribuita uniformemente e di dimensione fissa.

**Expand** prende la PRK e un contesto (`info`) e produce il numero richiesto di
byte di output attraverso una catena di HMAC.

Puoi combinarle in una sola chiamata (`hkdf_sha256(salt, ikm, info, len, out)`)
oppure usarle separatamente quando vuoi riutilizzare la PRK per più contesti
`info` diversi.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // Variante SHA-256
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // Variante SHA-384
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // Variante SHA-512
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — restituisce una PRK di dimensione fissa {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` viene trattato secondo la RFC 5869 §2.2 come una stringa di zeri
  lunga quanto l'output dell'hash (32/48/64 byte di `0x00`). È sicuro, ma HKDF
  senza salt è leggermente più debole rispetto a quello con salt; passa sempre
  un salt se ne disponi.

### Expand — qualsiasi lunghezza di output fino a 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // deve essere ≥ 32 byte (HashLen)
    info: &[Byte],    // contesto di separazione di dominio (può essere vuoto)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Combinata — Extract + Expand in un'unica chiamata {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — forma identica, hash diverso
```

### Errori {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — hai richiesto più di 255 × HashLen byte.
  Soluzione: usa un hash più ampio (SHA-512: 16320 B) oppure due PRK con
  valori `info` diversi.
- `InvalidPrk` — la PRK fornita a `expand` è più corta di HashLen. Succede solo
  se hai aggirato `extract`.

### Costanti {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Avvio rapido — derivare chiavi di sessione da un segreto condiviso {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Passo 1. Diffie-Hellman fornisce un segreto condiviso a 32 byte (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Passo 2. Usa HKDF per derivare chiavi separate per cifratura +
    //          autenticazione + un salt per il nonce, ciascuna distinta da una
    //          stringa `info` diversa per la separazione di dominio.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Salt: qualsiasi dato non segreto; ID di sessione, transcript
    // dell'handshake, identificatore di protocollo vanno bene. Qui usiamo un'etichetta costante.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

Le tre stringhe `info` (`"aead key"`, `"mac key"`, `"nonce iv"`) forniscono la
**separazione di dominio** — anche se tutte e tre le chiavi derivano dallo
stesso segreto condiviso, la catena HMAC in `expand` garantisce che siano
crittograficamente indipendenti.

## Extract + riutilizzo della PRK per più Expand {#extract-reuse-prk-for-several-expands}

Quando vuoi ricavare più chiavi dallo stesso IKM senza rieseguire `extract`:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Esegui Extract una volta.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Esegui Expand più volte con info diversi.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

Questo schema è il modo in cui TLS 1.3 deriva l'intera pianificazione delle
chiavi da una singola PRK derivata dall'handshake.

## Algoritmo — per specialisti {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Se `salt` è vuoto, usa `HashLen` byte a zero come salt. L'output è lungo
`HashLen` byte.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = stringa vuota
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i è un singolo byte
OKM  = T(1) || T(2) || ... || T(N), troncato a L byte
```

`i` è un contatore a un byte che parte da 1; `N ≤ 255` è ciò che limita
l'output a `255 × HashLen` byte.

La proprietà di concatenamento (`T(i)` dipende da `T(i-1)`) è ciò che conferisce
a HKDF la resistenza contro l'indebolimento da attacchi paralleli.

### Perché non usare semplicemente HMAC(PRK, info)? {#why-not-just-hmac-prk-info}

Perché quello è un output fisso a 32 byte, non di lunghezza arbitraria.
HKDF-Expand racchiude HMAC in una costruzione in modalità contatore che ti
consente di richiedere qualsiasi lunghezza fino a 255 × HashLen.

### Perché T(i) concatenato anziché HMAC(PRK, info || i)? {#why-chained-t-i-instead-of-hmac-prk-info-i}

La catena sventa una classe di attacchi in cui l'attaccante ottiene un output
iniziale e cerca di usarlo per prevedere un output successivo. Con la catena,
calcolare T(3) richiede di calcolare prima T(1) e T(2); non esistono scorciatoie.

## Quale variante dovrei usare? {#which-variant-should-i-use}

| Protocollo che stai implementando | Usa |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (eredita dal cifrario TLS 1.3 negoziato) | qualunque abbia scelto TLS |
| Framework Noise | HKDF-SHA-256 (predefinito) o -SHA-512 (alta sicurezza) |
| Protocollo Signal | HKDF-SHA-256 |
| Protocollo personalizzato, obiettivo di sicurezza 128 bit | HKDF-SHA-256 |
| Protocollo personalizzato, obiettivo di sicurezza 256 bit o PQ-ready | HKDF-SHA-512 |

Per un nuovo progetto, **HKDF-SHA-256 è quasi sempre la scelta giusta**.
HKDF-SHA-512 raddoppia il budget di output e fornisce un margine di sicurezza
più ampio contro attacchi futuri, ma costa circa 2× in throughput.

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

TLS 1.3 definisce un livello sopra HKDF-Expand con una codifica specifica di
`info`:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Tale struct `HkdfLabel` diventa il parametro `info`. Il prefisso `"tls13 "` dà a
TLS 1.3 la propria separazione di dominio rispetto agli altri protocolli che
usano lo stesso HKDF.

La stdlib di Verum fornisce HKDF a livello di primitiva; il wrapper
`HKDF-Expand-Label` di TLS 1.3 (`hkdf_expand_label`) risiede in
`core.net.tls13.keyschedule.hkdf_label` perché la sua codifica è specifica di
TLS. L'equivalente derivazione delle chiavi di QUIC (RFC 9001) riutilizza
`HKDF-Expand-Label` di TLS 1.3 alla lettera.

## Prestazioni {#performance}

Il costo di HKDF-Expand è dominato dalle chiamate HMAC nella sua catena:
un HMAC ogni `HashLen` byte di output. Con l'implementazione di riferimento HMAC
in pure Verum:

| Dimensione output | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Vettori di test — RFC 5869 §A {#test-vectors-rfc-5869-a}

Verifica rapida:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## Considerazioni sulla sicurezza {#security-considerations}

- **Il riutilizzo del salt va bene** — a differenza dei nonce, i salt di HKDF
  possono (e tipicamente dovrebbero) essere stabili per ciascuna distribuzione.
  Lo schema comune è un identificatore di protocollo come `"tls13 key"` o
  `"my-app-v1 session"`.

- **Il riutilizzo della PRK tra domini è valido se `info` differisce.** HKDF è
  progettato specificamente per consentire di eseguire `extract` una volta ed
  `expand` molte volte.

- **L'IKM dovrebbe avere ≥ `HashLen` × 8 bit di entropia** per ottenere la piena
  sicurezza dall'hash sottostante.

- **Troncare l'output è sicuro** — a differenza di un tag MAC, l'output di HKDF
  può essere usato a qualsiasi lunghezza fino al suo massimo senza compromettere
  la sicurezza (i byte di output sono crittograficamente indipendenti).

- **HKDF NON è un hash per password.** Se il tuo IKM è una password utente
  (bassa entropia, 10-30 bit), usa invece PBKDF2 / Argon2 / scrypt. HKDF
  presuppone che l'IKM sia già ad alta entropia.

## Errori comuni {#common-mistakes}

1. **Usare `info` vuoto ovunque.** Casi d'uso differenti per chiavi derivate
   dallo stesso IKM DEVONO avere valori `info` differenti. Altrimenti derivi la
   stessa chiave per scopi diversi, violando la separazione di dominio.

2. **Usare HKDF per l'hashing delle password.** HKDF non è progettato per
   essere lento. L'hashing delle password necessita di una funzione memory-hard
   a costo regolabile (Argon2id, scrypt).

3. **Richiedere più di 255 × HashLen byte.** Questo è un limite rigido della
   costruzione — il contatore a 1 byte in Expand. Se te ne servono di più, usa
   SHA-512 (16 KiB max), oppure esegui `extract` due volte con salt diversi.

4. **Passare la PRK come IKM a un secondo extract.** Non è così che HKDF è
   progettato. Invece, esegui `extract` una volta ed `expand` molte volte.

## `pbkdf2` — KDF basata su password (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Ring 1.5) implementa lo stretching delle chiavi
basato su iterazioni per password a bassa entropia e interoperabilità
FIPS 140 / SCRAM su tutte e tre le ampiezze HMAC SHA-2.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| Vincolo | Valore | Errore in caso di violazione |
|---|---|---|
| `out_len` | `1..=1_048_576` (limite di 1 MiB) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` utilizza internamente `PreparedHmacSha256`, in modo che i
pad interno ed esterno dell'HMAC della password vengano assorbiti una volta per
derivazione anziché una volta per iterazione.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B raccomanda >= 600.000 iterazioni per HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

Per l'archiviazione di password in formato PHC con una soglia minima imposta
sulle iterazioni (`MIN_PBKDF2_ITERATIONS = 100_000`) e verifica a tempo costante,
vedere [`core.security.password_hash`](/it/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — KDF memory-hard Argon2id (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Ring 5) implementa Argon2id RFC 9106 (versione
`0x13`) in Verum puro basato su BLAKE2b RFC 7693, `H'` a lunghezza variabile,
compressione BlaMka `G`/`P` e indicizzazione ibrida dei blocchi indipendente/dipendente
dai dati. Fornisce entrambi:

- **`Argon2idHasher`** — hashing di password con soglie OWASP che implementa
  `PasswordHasher` (riesportato anche da `core.security.password_hash`),
  producendo e verificando stringhe PHC standard
  (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`).
- **`derive_raw`** — derivazione diretta delle chiavi RFC 9106 con supporto
  opzionale per gli input `secret` (pepper) e `associated_data`.

### Costanti e profili con nome {#constants-and-named-profiles}

| Costante / Profilo | Valore | Note |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Versione RFC 9106 congelata |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Il salt predefinito dell'hasher password è di 16 byte (`derive_raw` accetta `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Il tag predefinito dell'hasher è di 32 byte (`derive_raw` accetta `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | Imposto da `validate_params` e `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Imposto da `validate_params` e `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Imposto insieme a `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | Predefinito OWASP sensitive (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Profilo di login interattivo |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | Protezione chiavi offline ad alta sicurezza |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Fornito dall'operatore | Costruito direttamente o tramite `Argon2idProfile.custom(m, t, p)` |

### Superficie API {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### Esempi rapidi — hashing di password PHC e derivazione di chiavi grezze {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Valori predefiniti OWASP Sensitive: 19 MiB, 2 iterazioni, 1 corsia, salt CSPRNG da 16 byte, tag da 32 byte
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` applica i limiti della specifica RFC 9106 §3 (`m >= 8 * p`,
`t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`, `4 <= tag_len <= 64`),
così i vettori di test RFC 9106 e i chiamanti di KDF personalizzate funzionano
direttamente; per l'archiviazione delle password degli utenti, preferire sempre
`Argon2idHasher`, che impone le soglie più elevate di memoria e iterazioni OWASP
sia in `hash` sia in `verify`.

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Ring 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Ring 1.5) |
| `core/security/kdf/argon2.vr` | Argon2id + BLAKE2b in Verum puro (RFC 9106, Ring 5) |

## Moduli correlati {#related-modules}

- [`core.mac.hmac`](/it/docs/stdlib/mac) — PRF sottostante per HKDF e PBKDF2.
- [`core.hash.crypto`](/it/docs/stdlib/hash) — hash SHA-2 sottostanti.
- [`core.security.password_hash`](/it/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — protocollo `PasswordHasher` e wrapper in formato modulare PHC.
- [`core.net.tls`](/it/docs/stdlib/net/tls/) — consuma HKDF per il key schedule di TLS 1.3.

## Riferimenti {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — linee guida sulle iterazioni per i verificatori di password
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — dimostrazione di sicurezza di HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`.
