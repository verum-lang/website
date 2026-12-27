---
sidebar_position: 6
title: "aead — cifrari AEAD (AES-GCM, ChaCha20-Poly1305)"
description: "Cifratura autenticata con dati associati. AES-128/256-GCM e ChaCha20-Poly1305. Il livello AEAD usato da TLS 1.3 e QUIC."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementazioni in puro Verum di AES-GCM e ChaCha20-Poly1305. Le suite restano non verificate nell'inventario di conformità; i test a risposta nota dell'interprete passano mentre AOT nativo condivide limiti di abbassamento dei campi di array di byte impaccati."
locale: "it"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/it/docs/stdlib/security/aead"
---

# `core.security.aead` — cifratura autenticata {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — Cifratura autenticata con dati associati in puro Verum**

## Avvio rapido {#quick-start}

Sigilla e apri un messaggio con `chacha20_poly1305_seal` / `chacha20_poly1305_open`, e verifica che la manomissione dei dati associati (AAD) faccia fallire l'autenticazione:

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // La manomissione degli AAD fa fallire l'autenticazione in modo netto
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## Che cos'è AEAD e perché è importante? {#what-is-aead-and-why-does-it-matter}

**AEAD** è l'acronimo di **A**uthenticated **E**ncryption with
**A**ssociated **D**ata (cifratura autenticata con dati associati). È il modo moderno e *non opzionale* per
cifrare dati che potrebbero essere manomessi in transito.

Uno schema AEAD esegue tre cose in una sola chiamata:

1. **Cifra** il testo in chiaro → testo cifrato (usando una chiave condivisa + un nonce
   univoco).
2. **Autentica** il testo cifrato — produce un tag breve (16 byte)
   che il ricevente verifica.
3. **Autentica i dati associati (AAD)** — byte aggiuntivi che
   *non* vengono cifrati ma *sono* coperti dal tag (intestazioni di pacchetto,
   metadati di instradamento, …).

Se il testo cifrato o gli AAD sono stati modificati in transito, la decifratura fallisce
in modo netto con un errore `TagMismatch` — il testo in chiaro non viene mai esposto.
Ciò previene intere classi di attacchi:

- **Bit-flipping** nel testo cifrato (attacco classico alla modalità CTR).
- Attacchi **padding-oracle** (attacco classico alla modalità CBC).
- Attacchi **chosen-ciphertext** in generale.

TLS 1.3 (RFC 8446) richiede AEAD. QUIC (RFC 9001) richiede AEAD.
Le vecchie suite di cifratura CBC «encrypt-then-MAC» di TLS 1.2 sono
deprecate perché rappresentano un adattamento posticcio verso AEAD che in molte implementazioni sbagliava sottilmente la verifica del MAC.

Se stai cifrando dati che verranno memorizzati o trasmessi: usa
un AEAD. Non AES grezzo + HMAC grezzo. Non CBC + HMAC-then-encrypt.
AEAD. Sempre.

## Due AEAD, un'unica forma di API {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                 API AEAD (stessa forma per entrambi)             │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Puro Verum        │              │  Puro Verum (ARX)        │
   │  Default TLS/QUIC  │              │  Software tempo costante │
   └────────────────────┘              └──────────────────────────┘
```

Entrambi gli AEAD espongono lo stesso contratto `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)`, restituendo
`Result<(), GcmError>` per AES-GCM e `Result<(), AeadError>` per
ChaCha20-Poly1305.

## Quale AEAD dovrei usare? {#which-aead-should-i-use}

| Scenario | Raccomandazione |
|---|---|
| Server con AES-NI, cifratura in blocco | AES-128-GCM o AES-256-GCM |
| Client mobile, attento alla batteria | ChaCha20-Poly1305 |
| Sistema embedded senza accelerazione AES | ChaCha20-Poly1305 |
| Serve sicurezza a lungo termine (50+ anni) | AES-256-GCM |
| Archivi dati a riposo | entrambi — AES-256-GCM è comune |
| Interoperabilità con TLS 1.3 | negoziato all'handshake |
| Interoperabilità con QUIC | eredita la negoziazione TLS 1.3 |

In caso di dubbio, **segui ciò che raccomanda la specifica del protocollo**. Per
nuovi progetti privi di vincoli di protocollo, **AES-128-GCM sugli host
con AES-NI, ChaCha20-Poly1305 sugli host privi** — che è ciò che
TLS 1.3 negozia effettivamente nella pratica.

## Le tre regole ferree — da leggere due volte {#the-three-hard-rules-read-twice}

1. **Non riutilizzare mai un nonce con la stessa chiave.** Neppure una volta. Il riutilizzo del nonce
   compromette sia AES-GCM sia ChaCha20-Poly1305 in modo *catastrofico*
   — l'attaccante può recuperare la chiave di autenticazione e falsificare
   messaggi arbitrari. La libreria standard fornisce AES-GCM e
   ChaCha20-Poly1305; schemi resistenti all'uso improprio del nonce come
   AES-GCM-SIV e XChaCha20-Poly1305 a nonce esteso non sono attualmente
   forniti. Per ogni cifrario distribuito, i nonce devono essere **univoci per
   (chiave, messaggio)**.

2. **Non troncare mai il tag.** Il tag completo a 16 byte costituisce la
   garanzia di autenticazione. Troncare a 8 o 12 byte
   indebolisce drasticamente il limite contro la falsificazione.

3. **Non esporre mai testo in chiaro parziale da una decifratura fallita.** La
   libreria garantisce già questo comportamento: `decrypt` verifica il tag *prima*
   di rivelare qualsiasi testo in chiaro. Se chiami direttamente le primitive di livello inferiore,
   devi preservare questa invariante.

Non sono peculiarità specifiche di Verum — sono regole universali degli AEAD.
Ogni distribuzione AEAD sicura le rispetta.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### Che cos'è AES-GCM? {#what-is-aes-gcm}

AES-GCM abbina AES in **modalità Counter** (per la riservatezza) con
**GHASH** (un MAC polinomiale su GF(2^128)). Definito in
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D).
Standardizzato in TLS dalla versione 1.2 in poi e obbligatorio in TLS 1.3.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — forma identica; la chiave è &AesKey256 (32 byte)
```

### IV a 12 byte — la convenzione TLS/QUIC {#12-byte-iv-the-tls-quic-convention}

La nostra API accetta **solo** IV a 12 byte. NIST SP 800-38D consente anche
IV di lunghezza arbitraria tramite una derivazione interna `GHASH(IV || 0^s || len(IV))`,
ma:

- Gli IV a 12 byte usano la costruzione diretta `J_0 = IV || 0x00000001`
  (più veloce, più semplice).
- Ogni protocollo moderno (TLS 1.3, QUIC, materiale sorgente GCM-SIV,
  IPsec ESP) si standardizza su 12 byte.
- Lunghezze di IV non standard sono una trappola di uso improprio: la derivazione GHASH
  di ripiego costa un blocco AES-ECB aggiuntivo e confonde il
  modello di unicità del nonce.

Esponendo soltanto il percorso a 12 byte rendiamo più difficile introdurre
accidentalmente un riutilizzo del nonce.

### Esempio rapido {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // Sigilla
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … invia ct + tag (e aad) sul canale …

    // Apri
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 byte, dal tuo archivio chiavi
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// API encrypt/decrypt identica a Aes128Gcm
```

### Algoritmo — per specialisti {#algorithm-for-professionals}

#### Configurazione {#setup}

```
H    = E_K(0^128)                    # "sottochiave di hash" — chiave GHASH
J_0  = IV || 0x00 0x00 0x00 0x01     # contatore iniziale (caso IV a 96 bit)
```

#### Cifratura {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # modalità counter a partire da J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # il tag di autenticazione
```

- `GCTR_K(counter, plain)` applica XOR a `plain` con `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` è l'hash polinomiale in GF(2^128) con chiave H;
  polinomio di riduzione `x^128 + x^7 + x^2 + x + 1`.

#### Decifratura {#decrypt}

Verifica *prima* il tag:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

Il confronto del tag utilizza
[`constant_time_eq`](/it/docs/stdlib/subtle) — essenziale per
prevenire attacchi temporali che altrimenti consentirebbero a un attaccante di falsificare
i tag byte per byte.

### Dettagli interni e implementazione di GHASH {#ghash-internals-and-implementation}

GHASH è un hash universale di Wegman-Carter in GF(2^128). Per ogni
blocco da 16 byte, esegue lo XOR nell'accumulatore, quindi moltiplica
l'accumulatore per `H` in GF(2^128). Il polinomio di riduzione è
rappresentato in ordine di bit invertito come `0xE1` nel byte alto di un blocco
da 16 byte — vedi `core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` è un'implementazione in **puro Verum** senza
shim FFI in C e senza flag separati per l'accelerazione hardware.
Poiché il cifrario a blocchi AES sottostante in puro Verum utilizza tabelle
di lookup S-box, preferisci `ChaCha20Poly1305` quando è richiesta un'esecuzione
in puro software a tempo costante su hardware condiviso.

Per il framing wire a singola chiamata (`ciphertext || tag`), il modulo fornisce
anche `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal` e
`aes256_gcm_open`.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### Che cos'è? {#what-is-it}

La costruzione AEAD RFC 8439 che abbina ChaCha20 a Poly1305. La
bellezza di questo design:

- **Poly1305 è un MAC monouso** — ma la costruzione deriva una
  chiave Poly1305 fresca per ogni messaggio da `ChaCha20(key, counter=0, nonce)`.
- Ogni coppia univoca (chiave, nonce) ottiene la propria chiave Poly1305
  indipendente. La disciplina della chiave monouso è automatica — non devi
  preoccupartene.
- I dati vengono cifrati con `ChaCha20(key, counter=1..N, nonce)`.
- Tutto gira soltanto su ADD, XOR e moltiplicazione intera nelle
  primitive sottostanti. **Naturalmente a tempo costante in software.**

Questo lo rende l'AEAD di elezione per dispositivi mobili e sistemi embedded.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Aliasing del tipo di nonce: `ChaChaNonce` da `cipher/chacha20.vr` è
anch'esso `[Byte; 12]`, quindi può essere usato in modo intercambiabile con il
tipo `[Byte; 12]` dei parametri AEAD.

### Esempio rapido {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### Algoritmo — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# Deriva la chiave Poly1305 monouso dal primo blocco ChaCha20.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Cifra il testo in chiaro partendo da counter=1.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# Costruisci l'input per il MAC.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Calcola il tag.
tag = Poly1305(poly_key, mac_data)
```

Verifica: ricalcola `tag` dal testo cifrato+AAD ricevuti,
confronta con il tag ricevuto sul canale usando `constant_time_eq`, quindi e solo
allora decifra con `ChaCha20_XOR`.

### Note di implementazione {#implementation-notes}

`core.security.aead.chacha20_poly1305` viene eseguito interamente in puro Verum
su `core.security.cipher.chacha20` e `core.mac.poly1305`, senza lookup su
tabelle e senza flag separati per l'accelerazione hardware.
Per il framing `ciphertext || tag` a singola chiamata, usa
`chacha20_poly1305_seal` e `chacha20_poly1305_open`.

### Vettori di test — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## Considerazioni sulla sicurezza — comuni a entrambi gli AEAD {#security-considerations-shared-by-both-aeads}

### Unicità del nonce — la regola n. 1 {#nonce-uniqueness-the-1-rule}

Sia AES-GCM sia ChaCha20-Poly1305 **si rompono in modo catastrofico** se una
coppia (chiave, nonce) cifra due messaggi diversi:

- L'attaccante esegue lo XOR dei due testi cifrati e ottiene lo XOR dei due
  testi in chiaro — violazione classica dei cifrari a flusso.
- Peggio ancora, l'attaccante può recuperare la chiave di autenticazione e falsificare
  messaggi arbitrari per quella coppia (chiave, nonce).

Strategie per garantire l'unicità:

1. **Nonce basati su contatore** — mantieni un contatore a 64 bit per chiave,
   serializzalo negli 8 byte bassi del nonce a 12 byte. La costruzione più
   comune in TLS / QUIC.
2. **Nonce casuali a 96 bit** — ~2^48 nonce prima della collisione al limite
   del paradosso del compleanno. Accettabile per qualche miliardo di messaggi per chiave.
3. **XOR con un numero di sequenza** — TLS 1.3 esegue in realtà lo XOR del proprio
   numero di sequenza dei record con un IV statico fisso per chiave. Questo è
   deterministico ma garantisce l'unicità finché il numero di sequenza
   non effettua un wrap.

L'API di Verum **non** impone l'unicità del nonce — è responsabilità
del chiamante. Se hai dubbi, verifica come lo gestisce il tuo
protocollo di destinazione.

### Limiti di lunghezza dei messaggi {#message-length-limits}

- **AES-GCM**: massimo `2^36 - 32 = ~64 GiB` per messaggio. Il limite
  deriva dal contatore a 32 bit + dimensione di blocco di 128 bit. Ruota le chiavi
  prima di avvicinarti a questa soglia.
- **ChaCha20-Poly1305**: massimo `2^38 - 64 = 274_877_906_880` byte (~256 GiB) per messaggio (`(2^32 - 1) × 64`, poiché il contatore `0` deriva la chiave Poly1305 monouso).

Nella pratica, TLS 1.3 ruota le chiavi *molto* al di sotto di questi limiti
(ogni 2^24 ≈ 16 M di record).

### Falsificazione del tag {#tag-forgery}

Entrambi gli AEAD hanno tag a 128 bit. La falsificazione richiede 2^128 tentativi in
media — computazionalmente infattibile. Non troncare il tag.

### Semantica dei dati associati autenticati (AAD) {#authenticated-associated-data-aad-semantics}

- Gli AAD sono autenticati ma **non cifrati**. Viaggiano in
  chiaro.
- Uso tipico: intestazioni di protocollo (tipo di record TLS, numero di pacchetto
  QUIC, metadati di instradamento).
- AAD + testo in chiaro sono legati crittograficamente. Modificando l'uno o l'altro
  senza la chiave → `TagMismatch`.

NON inserire segreti negli AAD. Sono in chiaro.

### Quando ChaCha20-Poly1305 è leggermente più sicuro {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 ha un vantaggio architetturale rispetto ad AES-GCM:
NON necessita di un'implementazione AES a tempo costante (che è difficile
in software). Sulle piattaforme prive di AES-NI, l'implementazione AES di riferimento
diventa il percorso vulnerabile al cache-timing; ChaCha20 è naturalmente
sicuro rispetto ai tempi di esecuzione.

Per questa ragione, AWS raccomanda ChaCha20-Poly1305 per la cifratura lato
client su dispositivi mobili e Google lo ha fortemente preferito per
QUIC su Android.

---

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | AEAD ChaCha20-Poly1305 |

## Moduli correlati {#related-modules}

- [`core.security.cipher.aes`](/it/docs/stdlib/security/cipher#aes) — il cifrario a blocchi sottostante.
- [`core.security.cipher.chacha20`](/it/docs/stdlib/security/cipher#chacha20) — il cifrario a flusso sottostante.
- [`core.mac.poly1305`](/it/docs/stdlib/mac#poly1305) — il MAC monouso all'interno di ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/it/docs/stdlib/subtle) — verifica del tag a tempo costante.
- [`core.security.kdf.hkdf`](/it/docs/stdlib/security/kdf) — tipicamente usato per derivare la chiave AEAD da un segreto condiviso.

## Riferimenti {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — AEAD ChaCha20-Poly1305
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — l'interfaccia AEAD
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — suite di cifratura TLS ChaCha20-Poly1305
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — utilizzo AEAD in TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — protezione dei pacchetti QUIC
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)
