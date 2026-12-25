---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Codici di autenticazione dei messaggi con chiave — famiglia HMAC-SHA-2 e autenticatore monouso Poly1305."
status: unverified
locale: "it"
canonicalId: "stdlib/mac"
canonicalSha256: "1757ccaef6154c97"
slug: "/it/docs/stdlib/mac"
---

# `core.mac` — codici di autenticazione dei messaggi (con chiave) {#core-mac-message-authentication-codes-keyed}

## Che cos'è un MAC e perché ci serve? {#what-is-a-mac-and-why-do-we-need-one}

Un **Message Authentication Code** (MAC) è un tag di dimensione fissa
calcolato a partire da:

- un **messaggio** (byte arbitrari), e
- una **chiave segreta** (condivisa tra mittente e destinatario).

Il tag dimostra due cose a chiunque possieda la stessa chiave:

1. **Autenticità** — il messaggio proviene davvero da qualcuno che possiede la chiave.
2. **Integrità** — il messaggio non è stato alterato durante il transito.

Senza un MAC, un attaccante in grado di modificare i byte in transito può
falsificare o manomettere i messaggi. TLS, QUIC, cookie HTTP, token API,
aggiornamenti software — tutti si basano sui MAC sotto il cofano.

### MAC vs. hash vs. firma {#mac-vs-hash-vs-signature}

I principianti spesso li confondono. La differenza conta:

| Schema | Segreto? | Verificatore pubblico? | Uso |
|---|---|---|---|
| Hash (SHA-256) | Nessuna chiave | Chiunque può calcolarlo | Checksum, identità dei file |
| MAC (HMAC) | Segreto condiviso | Solo i detentori della chiave | Integrità dei record TLS, cookie |
| Firma (Ed25519) | Chiave privata (firmatario), chiave pubblica (verificatore) | Chiunque abbia la chiave pubblica | Firme di certificati, firma del software |

Usa un MAC quando **entrambe** le parti condividono un segreto. Usa una firma quando
**solo il firmatario** deve poter produrre i tag.

### Due MAC inclusi qui {#two-macs-ship-here}

La stdlib di Verum ne include due, ciascuno ottimale per un compito diverso:

- **[HMAC](#hmac)** — l'hash con chiave per uso generale. Costruito sopra
  SHA-2. Funziona con qualsiasi dimensione di chiave e di messaggio. Usato da
  TLS 1.3 HKDF, JWT HS256/384/512, firma dei cookie, praticamente
  ovunque.
- **[Poly1305](#poly1305)** — un autenticatore **monouso** (*one-time*).
  Estremamente veloce, ma la chiave può essere usata **esattamente una volta**. Abbinalo
  a un cifrario a flusso (ChaCha20) per ottenere un AEAD completo. Usato
  all'interno di `chacha20_poly1305`.

Se non sai quale scegliere: usa **HMAC-SHA-256**. È la
risposta giusta nel 95% dei casi.

---

## HMAC {#hmac}

### Riutilizzare una chiave tra più messaggi {#reuse-a-key-across-messages}

Importa (`mount`) `core.mac.hmac.PreparedHmacSha256` quando più messaggi usano la stessa
chiave. `PreparedHmacSha256.new(key)` assorbe una sola volta i pad interno ed esterno con chiave.
Ogni chiamata a `mac(data)` prende in prestito questo stato e restituisce un nuovo tag da 32 byte.
Tratta lo stato preparato come materiale crittografico segreto. PBKDF2-HMAC-SHA-256 usa
questa operazione per i round successivi.

Il test *known-answer* VBC verifica i tag per messaggi distinti sotto una stessa chiave,
una chiave più lunga del blocco SHA-256 e un risultato PBKDF2 multi-blocco.
L'esecuzione nativa richiede una validazione separata per la gestione degli array.
[Programma known-answer Verum](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Memorizzazione nativa degli array](/it/docs/architecture/codegen#storage-of-array-call-results).

### Che cos'è HMAC? {#what-is-hmac}

HMAC, definito in [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
è una costruzione che trasforma qualsiasi funzione hash (SHA-256, SHA-384,
SHA-512, ...) in un MAC. È lo standard de facto del settore per
autenticare i messaggi con una chiave condivisa.

L'algoritmo (per intuizione):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

dove `H` è l'hash sottostante. Il doppio hashing con padding XOR
differente sventa gli attacchi di estensione della lunghezza (*length-extension*) che altrimenti
comprometterebbero una costruzione ingenua `H(key || message)`.

### API {#api}

`core.mac` di Verum include tre tipi HMAC in streaming (uno
per ogni variante SHA-2) più tre helper one-shot:

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### Streaming — per messaggi grandi {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize restituisce [Byte; 48]
// HmacSha512 — finalize restituisce [Byte; 64]
```

#### One-shot — comodità per messaggi piccoli {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Avvio rapido — firma di un cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// caricata dai segreti, NON codificata staticamente
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec` non fa parte del vocabolario Verum
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ constant_time_eq, NON `==`. Vedi la sezione "Considerazioni sulla sicurezza" qui sotto.
    constant_time_eq(&expected, tag)
}
```

### Streaming — per messaggi grandi {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### Quale variante HMAC scegliere? {#which-hmac-variant}

| Stai implementando... | Usa |
|---|---|
| Handshake TLS 1.3 AES-128-GCM-SHA256 | HMAC-SHA-256 |
| Handshake TLS 1.3 AES-256-GCM-SHA384 | HMAC-SHA-384 |
| JWT con HS256 | HMAC-SHA-256 |
| JWT con HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Token API generico | HMAC-SHA-256 (tag più corto comunque adeguato) |
| Protocollo personalizzato, margine per il futuro | HMAC-SHA-512 (margine di sicurezza a lungo termine) |

### Algoritmo — per esperti {#algorithm-for-professionals}

RFC 2104 §2. Data la dimensione del blocco `B` (dipendente dall'hash: 64 per SHA-256,
128 per SHA-384/512) e la dimensione dell'output `L`:

```
1. If len(key) > B:   key' = H(key)         # pre-hash della chiave
   else if len(key) < B:  key' = key || 0x00...0   # zero-pad fino a B
   else:                 key' = key

2. ipad = 0x36...0x36 (B byte)
   opad = 0x5C...0x5C (B byte)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

`HmacSha256.new` di Verum precalcola `(key' XOR ipad)` e
pre-inizializza lo stato dell'hash interno al momento della costruzione, così le chiamate a `update`
alimentano direttamente la compressione interna — zero lavoro extra
per byte rispetto a SHA-256 semplice.

### Vettori di test — RFC 4231 {#test-vectors-rfc-4231}

Tutte e tre le varianti superano ogni vettore in
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Verifica rapida:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Considerazioni sulla sicurezza {#security-considerations}

- **Confronto a tempo costante obbligatorio.** Confrontare i tag con `==`
  apre un canale laterale temporale (*timing side-channel*) — l'attaccante può determinare il tag
  byte per byte misurando il tempo di risposta. Usa sempre
  [`constant_time_eq`](/it/docs/stdlib/subtle).

- **Lunghezza della chiave.** RFC 2104 raccomanda chiavi ≥ L (dimensione dell'output) byte.
  Chiavi più corte funzionano ma riducono il margine contro la forza bruta. Le chiavi più lunghe di
  B (dimensione del blocco) vengono sottoposte a pre-hash a L byte.

- **HMAC vs. `hash(key || msg)`.** Quest'ultima è vulnerabile per
  gli hash Merkle-Damgård (SHA-2) a causa dell'estensione della lunghezza.
  Non improvvisare mai un MAC. Usa HMAC.

- **Hash sottostante a tempo costante.** Tutte e tre le varianti SHA-2 sono
  nativamente a tempo costante (prive di diramazioni dipendenti dai byte in ingresso). Quindi HMAC
  eredita questa proprietà.

- **Agilità algoritmica.** I protocolli a valle (TLS 1.3, JWT, ecc.)
  negoziano la variante HMAC a runtime. Il tuo codice dovrebbe accettare
  qualunque variante corrisponda alla suite di cifratura negoziata.

### Errori comuni {#common-mistakes}

1. **Usare HMAC su dati non attendibili senza prima verificare.** Se il
   parser del payload va in crash su input malformati, la verifica del tag non viene mai
   eseguita. Sempre: analizza la lunghezza → verifica il tag → analizza il corpo.

2. **Riutilizzare una chiave tra protocolli diversi.** Le chiavi HMAC devono essere
   *separate per dominio*: una chiave per protocollo, derivata tramite HKDF da una
   chiave master se necessario.

3. **Troncare il tag.** Alcuni protocolli troncano HMAC-SHA-256 a
   16 byte ("HMAC-SHA-256-128"). Questo riduce il livello di sicurezza
   da 128 bit a 64 bit (limite del compleanno). Non troncare a meno che
   una specifica non lo richieda esplicitamente (TLS 1.3 per JWT JWS va bene; il tuo
   protocollo ad-hoc no).

---

## Poly1305 {#poly1305}

### Che cos'è Poly1305? {#what-is-poly1305}

Poly1305, definito in [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
è un **autenticatore monouso di Wegman-Carter**. Produce un tag da 16 byte
a partire da una chiave da 32 byte e un messaggio di lunghezza arbitraria, ed è:

- **Molto veloce** — ~10× più veloce di HMAC-SHA-256 via software.
- **Monouso** — la chiave deve essere usata **esattamente una volta**. Sempre. Riutilizzare
  una chiave consente all'attaccante di recuperarla da due tag.

La restrizione «monouso» sembra spaventosa ma è facile da soddisfare: abbina
Poly1305 a un cifrario a flusso che deriva una chiave nuova da una coppia
(chiave, nonce) per ogni messaggio. È esattamente ciò che fa l'AEAD
ChaCha20-Poly1305 — la chiave Poly1305 è data dai primi 32
byte di `ChaCha20(key, counter=0, nonce)`.

### Quando usare Poly1305 direttamente {#when-to-use-poly1305-directly}

Praticamente mai. Usa invece l'[AEAD `chacha20_poly1305`](/it/docs/stdlib/security/aead)
— gestisce per te la derivazione della chiave per messaggio e combina autenticazione e
cifratura.

Il tipo `Poly1305` è esposto pubblicamente perché:

- Potresti implementare un **AEAD personalizzato** che usa Poly1305
  in modo diverso (es. lo strato interno di uno schema di autenticazione annidato,
  o una modifica per ricerca accademica).
- Potresti integrare un protocollo (es. i campi `mac1` / `mac2` di WireGuard)
  che usa Poly1305 direttamente con una chiave transitoria.

Se nessuna delle due situazioni si applica: scegli `chacha20_poly1305` o HMAC.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Streaming
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// One-shot
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Esempio rapido {#quick-example}

```verum
// ⚠ NON usare la stessa chiave due volte con Poly1305!
// Uso reale: deriva `poly_key` tramite ChaCha20(master_key, counter=0, nonce).
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... il destinatario ricalcola lo stesso tag, confronta con constant_time_eq ...
```

### Algoritmo — per esperti {#algorithm-for-professionals-1}

RFC 8439 §2.5. Opera nel campo primo GF(2^130 − 5):

```
1. Dividi la chiave da 32 byte in r (16 B bassi) e s (16 B alti).
2. Clamp di r: azzera i 4 bit alti dei byte 3,7,11,15 e i 2 bit bassi di 4,8,12.
3. Accumulatore a = 0.
4. Per ogni blocco m da 16 byte dell'input (ultimo blocco con zero-padding e
   0x01 finale posizionato dopo l'ultimo byte di contenuto):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (serializza in little-endian)
```

Il termine `2^128` al passo 4 è il bit "1" implicito accodato a ogni
blocco completo; i blocchi finali più corti ricevono il bit posizionato esplicitamente all'interno
del blocco con padding.

L'implementazione di riferimento di Verum memorizza `a` come cinque limb da 26 bit in `UInt32`, esegue
la moltiplicazione con riduzione pigra (*lazy reduction*) scolastica in intermedi `UInt64`,
e propaga il riporto una volta per blocco. La riduzione finale
usa una sottrazione condizionale a tempo costante tramite una maschera di riporto
(nessuna diramazione dipendente dal segreto).

`@cfg(feature = "crypto-accel")` sostituisce la moltiplicazione interna con
varianti vettorizzate AVX2 / NEON che usano la riduzione pigra — throughput
tipico 2–4 GiB/s contro ~100 MiB/s del riferimento.

### Motivazione del clamping {#clamping-rationale}

Il clamping di `r` (mascherare determinati bit a 0) è ciò che rende Poly1305
sicuro in modo informazionale-teorico per uso singolo. Il clamp garantisce che
la distribuzione di `r * (a + m + 2^128) mod p` su `r` soggetto a clamp uniforme
casuale sia quasi uniforme — si applica il limite standard dell'hash universale di Wegman-Carter.

Saltare o modificare il clamp **distrugge l'argomento di sicurezza**.
`Poly1305.new` esegue il clamp automaticamente — non aggirarlo.

### Considerazioni sulla sicurezza {#security-considerations-1}

- **Chiave monouso, nessuna eccezione.** Riutilizzare la stessa `(r, s)` con
  due messaggi diversi consente all'attaccante di recuperare `r` e falsificare
  tag arbitrari. La costruzione AEAD esiste proprio per
  prevenirlo derivando una chiave nuova per ogni nonce.

- **La lunghezza del tag è 16 byte.** Non troncare. Il tag a 128 bit è
  l'output standard di Poly1305; tag più corti perdono sicurezza al di sotto della
  soglia accettabile.

- **Verifica a tempo costante.** Stessa regola di HMAC — confronta i tag
  con [`constant_time_eq`](/it/docs/stdlib/subtle), non con `==`.

- **Poly1305 non è un hash.** La chiave `(r, s)` è parte integrante della
  sicurezza; Poly1305 senza chiave non ha significato.

### Vettori di test — RFC 8439 {#test-vectors-rfc-8439}

Verifica rapida (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = già incorporata nel test; chiave completa da 32 byte:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Moduli correlati {#related-modules}

- [`core.hash.crypto`](/it/docs/stdlib/hash) — la primitiva SHA-2
  su cui si basa HMAC.
- [`core.security.kdf.hkdf`](/it/docs/stdlib/security/kdf) — usa HMAC
  come PRF sottostante.
- [`core.security.aead`](/it/docs/stdlib/security/aead) — l'AEAD
  ChaCha20-Poly1305, che è il modo in cui Poly1305 viene effettivamente usato in
  TLS / QUIC.
- [`core.subtle.constant_time`](/it/docs/stdlib/subtle) —
  confronto dei tag a tempo costante (obbligatorio).

## Riferimenti {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message
  Authentication" (1996) — la dimostrazione di sicurezza di HMAC.
- Bernstein, "The Poly1305-AES message-authentication code" (2005).
