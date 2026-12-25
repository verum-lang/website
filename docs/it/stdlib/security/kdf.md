---
sidebar_position: 4
title: "kdf — derivazione delle chiavi HKDF"
description: "HKDF (RFC 5869) su SHA-256 / SHA-384 / SHA-512 — la funzione standard di derivazione delle chiavi per TLS 1.3, QUIC e protocolli moderni."
locale: "it"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "edf9fcc4cf6f7ff3"
slug: "/it/docs/stdlib/security/kdf"
---

# `core.security.kdf` — derivazione delle chiavi HKDF {#core-security-kdf-hkdf-key-derivation}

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
    | OutputTooLong { requested: Int, limit: Int }
    | InvalidPrk { len: Int };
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
mount core.security.ecc.x25519.{X25519};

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

    hkdf_sha256(salt, &shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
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

    Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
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

```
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
`HKDF-Expand-Label` di TLS 1.3 risiede in `core.net.tls` perché la sua codifica
è specifica di TLS. L'equivalente derivazione delle chiavi di QUIC (RFC 9001)
riutilizza `HKDF-Expand-Label` di TLS 1.3 alla lettera.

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

```
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

Verifica VCS: `vcs/specs/L1-core/security/hmac_hkdf.vr` (struttura) più
esecuzioni guidate da RFC 5869 in `L1-core/security/run/`.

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

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} |

## Moduli correlati {#related-modules}

- [`core.mac.hmac`](/it/docs/stdlib/mac) — la PRF sottostante.
- [`core.hash.crypto`](/it/docs/stdlib/hash) — gli hash con cui HMAC viene
  chiavato.
- [`core.net.tls`](/it/docs/stdlib/net/tls/) — consuma HKDF per la
  pianificazione delle chiavi di TLS 1.3.

## `pbkdf2` — KDF basata su password (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

HKDF è lo stretcher per materiale chiave in ingresso già ad alta entropia
(ad es. segreti condivisi derivati da DH). PBKDF2 è lo stretcher basato su
iterazioni per **input a bassa entropia** — le password.

```verum
mount core.security.kdf.pbkdf2.{
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

let derived = pbkdf2_hmac_sha256(
    password_bytes, salt_bytes,
    600_000_u32,    // Linea guida NIST SP 800-63B 2024
    32,             // byte di output
)?;
```

Lunghezza dell'output limitata a 1 MiB. Input con zero iterazioni rifiutato.
Tre ampiezze PRF corrispondenti alla famiglia HMAC esistente — scegli
l'ampiezza che corrisponde alla lunghezza della tua chiave a valle.

Per il **protocollo di hashing delle password** di livello superiore con
stringhe in formato modulare PHC, soglia minima del numero di iterazioni e
verifica a tempo costante — consulta
[`password_hash`](/it/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

## Riferimenti {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver)
  — linee guida sulle iterazioni per i verificatori di password (la revisione 2024 raccomanda ≥ 600k per SHA-256).
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — dimostrazione di sicurezza di HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`.
