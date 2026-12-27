---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: "Primitive per cifrario a blocchi (AES) e cifrario a flusso (ChaCha20). Usate internamente dalle costruzioni AEAD; usate raramente in modo diretto."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementazioni AES-128/256 e ChaCha20 in puro Verum. Le suite di conformità restano non verificate nell'inventario; i vettori AES FIPS 197 a blocco singolo vengono superati nell'interprete e in AOT, e ChaCha20 viene superato nell'interprete."
locale: "it"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/it/docs/stdlib/security/cipher"
---

# `core.security.cipher` — cifrari simmetrici {#core-security-cipher-symmetric-ciphers}

**Ring 1.5 (`byte-primitive`) — Cifrario a blocchi AES-128/256 e cifrario a flusso ChaCha20 in puro Verum**

## Avvio rapido {#quick-start}

Cifra e decifra un singolo blocco da 16 byte utilizzando il vettore di test NIST FIPS 197 Appendice B (per i dati applicativi, preferisci [`core.security.aead`](/it/docs/stdlib/security/aead)):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // Chiave e blocco di testo in chiaro NIST FIPS 197 Appendice B
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // Il testo cifrato FIPS 197 Appendice B inizia con 0x39, 0x25, 0x84, 0x1d
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## Due cifrari, entrambi usati tramite AEAD {#two-ciphers-both-used-through-aead}

Verum include due cifrari simmetrici, ciascuno di una *famiglia* diversa:

- **AES** — un *cifrario a blocchi*. Cifra o decifra un blocco di dimensione
  fissa (16 byte) alla volta. I cifrari a blocchi diventano schemi di cifratura
  utili solo quando sono racchiusi in una *modalità* (CTR, GCM, CBC, ECB, …).
- **ChaCha20** — un *cifrario a flusso*. Produce un keystream con cui eseguire
  lo XOR con il testo in chiaro. Cifra naturalmente qualsiasi lunghezza; niente
  blocchi, niente padding.

Nel codice Verum di produzione non li userai quasi mai direttamente — userai il
livello [`aead`](/it/docs/stdlib/security/aead), che abbina ciascun cifrario a
un autenticatore e produce l'API completa sealed/opened richiesta da TLS 1.3 e
QUIC.

Questo modulo esiste perché:

1. Le costruzioni AEAD necessitano di un nucleo di cifratura pulito, isolato e
   verificabile. Separare il cifrario dall'autenticazione rende più chiara la
   traccia di audit.
2. Alcuni protocolli utilizzano legittimamente cifrari grezzi — ad es. la
   **protezione dell'header** di QUIC usa AES a blocco singolo (senza modalità)
   per mascherare i numeri di pacchetto. Ciò si basa direttamente su `aes.vr`,
   aggirando il livello AEAD.
3. Raramente, un'applicazione richiede un uso personalizzato con XOR del
   keystream (ad es. protocolli personalizzati basati su flussi).

Se vuoi cifrare dati applicativi, **salta questa pagina e usa
[`aead`](/it/docs/stdlib/security/aead).**

## Quale cifrario c'è sotto? {#which-cipher-underneath}

La scelta emerge principalmente nel livello AEAD:

| AEAD | Cifrario sottostante | Comportamento software a tempo costante |
|---|---|---|
| AES-128-GCM | AES-128 | Implementazione di riferimento in pure Verum basata su tabelle (vedi [Canali laterali](#side-channels)) |
| AES-256-GCM | AES-256 | Implementazione di riferimento in pure Verum basata su tabelle (chiave a 256 bit) |
| ChaCha20-Poly1305 | ChaCha20 | Naturalmente a tempo costante in software puro (solo ARX, nessuna ricerca in tabella) |

Indicazioni per la scelta:

- Preferisci **ChaCha20-Poly1305** quando hai bisogno di un comportamento
  prevedibile a tempo costante in software puro o quando distribuisci su hardware
  eterogeneo.
- Usa **AES-128-GCM** o **AES-256-GCM** quando la compatibilità di protocollo
  richiede AES-GCM (ad es. suite TLS 1.3 / QUIC) o quando è imposto un margine
  di chiave a 256 bit.

---

## AES — `core.security.cipher.aes` {#aes}

### Che cos'è AES? {#what-is-aes}

AES (Advanced Encryption Standard) è il cifrario simmetrico più diffuso al
mondo. NIST FIPS 197, 2001. Dimensione del blocco 128 bit, dimensioni della
chiave 128/192/256 bit. Verum supporta 128 e 256 — AES-192 è omesso
intenzionalmente perché nessun protocollo moderno lo negozia.

AES da solo non è uno schema di cifratura — è una permutazione pseudocasuale
(PRP). Gli fornisci un blocco da 16 byte + una chiave, e restituisce un blocco
trasformato da 16 byte. Per cifrare dati più lunghi lo si combina con una
**modalità operativa** — CTR/GCM per AEAD, CBC per interoperabilità legacy, ECB
a blocco singolo solo per usi rari e specializzati (protezione dell'header QUIC).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Costanti fisse
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — numero di round
    AES128_NK,                   // 4  — lunghezza della chiave in parole u32
    AES128_RK_WORDS,             // 44 — parole u32 totali delle round-key

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Chiavi tipizzate e stato delle round-key
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Operazioni
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Concetti — chiavi di round, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES elabora ogni blocco da 16 byte attraverso:

1. Un'**addizione iniziale della chiave** (XOR del blocco con la round-key 0).
2. Un certo numero di **round completi** (9 per AES-128, 13 per AES-256),
   ciascuno composto da:
   - **SubBytes** — sostituisce ogni byte tramite la S-box fissa a 256 voci.
   - **ShiftRows** — ruota le posizioni dei byte nella matrice di stato.
   - **MixColumns** — moltiplica ogni colonna per un polinomio fisso in
     GF(2^8). Diffonde ogni byte lungo una colonna.
   - **AddRoundKey** — XOR con la round-key successiva.
3. Un **round finale** identico al round completo ma senza MixColumns.

La sequenza delle chiavi di round (44 `UInt32` per AES-128, 60 per AES-256)
viene espansa una sola volta dalla chiave del cifrario tramite
`RoundKeys128.expand` o `RoundKeys256.expand`. Memorizzarle consente alle
operazioni sui blocchi di evitare la ri-derivazione a ogni blocco.

### Esempio rapido — cifrare un blocco {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Appendice C.1 — il vettore di test canonico per AES-128.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### Decifratura a blocco singolo (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` e `aes256_decrypt_block` implementano il cifrario inverso
FIPS 197 §5.3 (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` → `InvMixColumns`)
percorrendo la **stessa** pianificazione espansa `RoundKeys128` / `RoundKeys256`
in ordine inverso dei round, così i chiamanti non hanno bisogno di una
pianificazione delle chiavi separata per la decifratura.

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

Le modalità AEAD moderne come AES-GCM sono basate su modalità contatore e
invocano soltanto `aes128_encrypt_block` / `aes256_encrypt_block` sia per la
cifratura sia per la decifratura. Le funzioni inverse a blocco esistono per i
chiamanti che interoperano con protocolli in modalità a blocchi; per i dati
applicativi, preferisci sempre [`core.security.aead`](/it/docs/stdlib/security/aead).

### Perché niente AES-192? {#why-no-aes-192}

AES-192 offre una sicurezza intermedia tra AES-128 e AES-256 al costo di una
dimensione della chiave scomoda (24 byte) e rara nei protocolli. TLS 1.3 non
negozia AES-192 e QUIC non lo negozia. Escluderlo mantiene più ridotta la
superficie di audit.

### Approfondimento dell'algoritmo — per specialisti {#algorithm-deep-dive-for-professionals}

#### Espansione della chiave (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Per AES-128 (Nk = 4, Nr = 10, totale `Nk × (Nr+1) = 44` parole u32):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Per AES-256 (Nk = 8, Nr = 14, totale `4 * 15 = 60` parole) il ciclo esegue
inoltre `if i mod Nk == 4: temp = SubWord(temp)` per rispettare la specifica —
questa `SubWord` extra ogni 4 parole compensa la pianificazione delle chiavi più
lunga.

`RoundKeys128.expand` e `RoundKeys256.expand` di Verum ne sono traduzioni dirette.

#### Funzione di round (FIPS 197 §5.1 & §5.3) {#round-function-fips-197-5-1-5-3}

Il round diretto legge i 16 byte di stato attraverso la S-box diretta a 256
byte (`SBOX`), mappa direttamente gli indici di colonna di ShiftRows, applica
MixColumns ed esegue lo XOR con la chiave di round.

**MixColumns** moltiplica ogni colonna per `{03}x^3 + {01}x^2 + {01}x + {02}`
in GF(2^8). L'helper `xtime` implementa la moltiplicazione per `{02}`
(scorrimento a sinistra con polinomio di riduzione `{1b}`); `xtime(x) ^ x`
produce `{03}x`. Il round inverso usa `INV_SBOX` e compone `xtime` per formare
i moltiplicatori in GF(2^8) `{09}`, `{0b}`, `{0d}`, `{0e}` per `InvMixColumns`.

#### Aritmetica del campo {#field-arithmetic}

Gli elementi di GF(2^8) sono rappresentati come `Byte` (8 bit senza segno). Il
polinomio di riduzione per AES è `x^8 + x^4 + x^3 + x + 1` (= `0x11b` come valore
a 9 bit). `xtime` esegue uno scorrimento a sinistra di 1 bit, maschera a 8 bit,
verifica il bit più significativo (`b & 0x80`) ed esegue condizionatamente lo
XOR con `0x1B` quando è impostato.

### Canali laterali {#side-channels}

`core/security/cipher/aes.vr` fornisce l'implementazione di riferimento in pure
Verum che utilizza tabelle di lookup a 256 byte (`SBOX` e `INV_SBOX`) e una
diramazione dipendente dai dati in `xtime`. **Le ricerche in tabella su una
S-box a 256 byte sono vulnerabili a timing della cache su hardware condiviso**
— un attaccante co-locato sulla stessa CPU fisica può osservare gli accessi
alle linee di cache e recuperare statisticamente i byte della chiave. La
sostituzione con istruzioni hardware AES-NI / ARMv8 Crypto Extension non fa parte
del modulo di riferimento in pure Verum.

Quando è richiesta un'esecuzione software a tempo costante su hardware condiviso o
non fidato privo di istruzioni AES hardware, preferisci **ChaCha20** (tramite
[`core.security.aead.chacha20_poly1305`](/it/docs/stdlib/security/aead#chacha20-poly1305)),
che impiega esclusivamente operazioni ARX a tempo costante.

### Vettori di test — FIPS 197 Appendice C {#test-vectors-fips-197-appendix-c}

I vettori di test round-trip per cifratura/decifratura a blocco singolo AES-128
(FIPS 197 Appendice C.1) e AES-256 (Appendice C.3) corrispondono agli output
FIPS 197 pubblicati sia nell'esecuzione tramite interprete sia in AOT.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### Che cos'è ChaCha20? {#what-is-chacha20}

ChaCha20 è un cifrario a flusso ideato da Daniel J. Bernstein, standardizzato
nella [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439). Caratteristiche
principali:

- Chiave a 256 bit, nonce a 96 bit (variante IETF), contatore a 32 bit.
- Produce un blocco di keystream da 64 byte per (chiave, contatore, nonce).
- Cifratura = testo in chiaro XOR keystream. La decifratura è identica.
- **Naturalmente a tempo costante in software.** Nessuna tabella, nessuna
  diramazione dipendente dai dati. Solo ADD / XOR / ROT su parole a 32 bit.

Scelta preferita per:

- Piattaforme prive di hardware AES (mobile, embedded, CPU meno recenti).
- Situazioni in cui conta un'esecuzione software prevedibile a tempo costante.
- La suite di cifratura `TLS_CHACHA20_POLY1305_SHA256` di TLS 1.3.

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### Esempio rapido — keystream grezzo {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Esempio rapido — cifrare e decifrare un messaggio {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 secondo RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // La decifratura è identica — XOR è inverso di se stesso
    xor_stream(key, nonce, ct.as_slice())
}
```

### Valore iniziale del contatore {#counter-starting-value}

- Il contatore **0** è riservato alla derivazione della chiave monouso Poly1305
  nell'AEAD ChaCha20-Poly1305.
- Il contatore **1** è il punto in cui inizia la cifratura del corpo.

Se usi ChaCha20 grezzo al di fuori dell'AEAD, inizia da `counter = 0` se ti
serve l'intero keystream; inizia da `counter = 1` se segui le convenzioni della
RFC 8439 per l'interoperabilità.

### Algoritmo — per specialisti {#algorithm-for-professionals}

#### La matrice di stato (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 opera su una matrice 4×4 di `UInt32`:

```
riga 0:  c   c   c   c       costanti "expand 32-byte k" in little-endian
riga 1:  k0  k1  k2  k3      parole chiave 0..4
riga 2:  k4  k5  k6  k7      parole chiave 4..8
riga 3:  n0  n1  n2  n3      n0 = contatore, n1..n3 = nonce
```

#### Quarter-round {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Un doppio round applica il quarter-round a:

- Quattro quartetti di colonna: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Quattro quartetti diagonali: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Totale 20 round (= 10 di colonna + 10 diagonali). Dopo i round, si somma
nuovamente lo stato iniziale (addizione a 32 bit con wrap-around) e si
serializza in little-endian → 64 byte.

#### Evoluzione di contatore e nonce {#counter-and-nonce-evolution}

Per ogni blocco, `counter` viene incrementato di 1 (con wrap-around; i chiamanti
come TLS e QUIC applicano il limite massimo di 2^32 × 64 byte di testo in chiaro
per nonce in modo che il contatore non vada mai in wrap con la stessa coppia
chiave/nonce). Il nonce rimane fisso per l'intero messaggio.

### Profilo dei canali laterali di ChaCha20 {#chacha20-side-channel-profile}

ChaCha20 è nativamente a tempo costante in software — nessuna ricerca in
tabella, nessuna diramazione sui segreti. `core/security/cipher/chacha20.vr`
implementa i round esclusivamente con addizione con wrap-around a 32 bit, XOR e
rotazione di bit, preservando l'esecuzione a tempo costante in pure Verum senza
hardware dedicato.

### Vettori di test — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 byte, crescenti)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/security/cipher/aes.vr` | Nucleo di cifratura e decifratura a blocchi AES-128 + AES-256 |
| `core/security/cipher/chacha20.vr` | Blocco ChaCha20 + flusso XOR |

## Moduli correlati {#related-modules}

- [`core.security.aead.aes_gcm`](/it/docs/stdlib/security/aead#aes-gcm)
  — AES in modalità GCM, con autenticazione.
- [`core.security.aead.chacha20_poly1305`](/it/docs/stdlib/security/aead#chacha20-poly1305)
  — ChaCha20 abbinato a Poly1305.
- [`core.mac.poly1305`](/it/docs/stdlib/mac#poly1305)
  — l'autenticatore monouso abbinato a ChaCha20 nell'AEAD.

## Riferimenti {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — Specifica ChaCha20
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — il libro di progettazione di AES.
