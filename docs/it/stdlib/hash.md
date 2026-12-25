---
sidebar_position: 6
title: "hash — digest raggruppati per garanzia"
description: "checksum / fast / crypto / legacy. I quattro non sono intercambiabili, e la riga mount dichiara su quale fai affidamento."
status: unverified
locale: "it"
canonicalId: "stdlib/hash"
canonicalSha256: "f84b4b37991587a6"
slug: "/it/docs/stdlib/hash"
---

# `core.hash` — funzioni di hash, raggruppate per la garanzia offerta {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

Una funzione di hash si sceglie in base alla proprietà di cui hai bisogno, e le quattro
proprietà seguenti **non** sono intercambiabili. Questo modulo è suddiviso per
garanzia — non per famiglia di algoritmi, né per epoca — in modo che la riga `mount`
nel punto di chiamata dichiari già su cosa faccia affidamento il chiamante e una scelta
errata risulti visibile in revisione senza dover aprire il file.

| modulo | garanzia | usa per | non usare mai per |
|---|---|---|---|
| `core.hash.checksum` | rileva la corruzione ACCIDENTALE | integrità su rete/archivio contro il rumore | qualsiasi cosa toccata da un attaccante |
| `core.hash.fast` | veloce, ben distribuito, NON crittografico | tabelle hash, sketch, sharding, chiavi di cache | indirizzamento per contenuto, deduplica, firme |
| `core.hash.crypto` | resistente alle collisioni e alla preimmagine | commitment, firme, schemi di derivazione chiavi, indirizzamento per contenuto | — |
| `core.hash.legacy` | crittografico per progetto, VIOLATO in pratica | solo dove un protocollo di trasporto impone i byte | qualsiasi proprietà di sicurezza |

L'autenticazione con chiave non è un hash — vedi [`core.mac`](/it/docs/stdlib/mac).

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

I checksum rilevano inversioni di bit, scritture troncate e settori danneggiati. Non offrono
alcuna proprietà di sicurezza: produrre un secondo input con lo stesso CRC
è un esercizio di algebra lineare, non un attacco. Usali quando l'avversario è
il rumore.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

Veloci, privi di chiave, non crittografici. La scelta predefinita corretta per tabelle hash,
sketch di cardinalità, sharding e chiavi di cache.

**L'unico rischio:** sono privi di chiave e i loro meccanismi interni sono pubblici, quindi
un avversario che sceglie gli input può calcolare collisioni e degradare una
tabella hash a una lista — un denial of service per complessità algoritmica. Quando
gli input attraversano un confine di fiducia, proteggi l'hash con una chiave tramite
[`core.mac.hmac`](/it/docs/stdlib/mac), oppure inizializza il seme dello sketch da
[`core.random.secure`](/it/docs/stdlib/random).

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

Qui nulla è una scelta libera. La resistenza alle collisioni di SHA-1 è morta
(SHAttered, 2017; collisioni a prefisso scelto dal 2020). La resistenza alla preimmagine
regge ancora, motivo per cui RFC 6455 può continuare a usarlo: la
chiave di accettazione WebSocket è un'eco dell'handshake che non trae alcuna proprietà
di sicurezza dal digest. Non usare mai SHA-1 per firme, certificati,
commitment o deduplicazione.

## `core.hash.crypto` — i digest resistenti alle collisioni {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="La validazione di SHA-256 è specifica per backend"}

Su macOS arm64, una normale chiamata `Sha256.digest` nell'interprete si completa e
corrisponde a ogni byte atteso del digest per un input known-answer che attraversa un blocco.
Ciò esercita gli aggiornamenti, la compressione, il padding e la finalizzazione nell'[implementazione
di `Sha256`](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr),
inclusa la conversione di lunghezza inferita `UInt64.to_be_bytes()`.

Questo risultato non stabilisce la conformità completa dell'algoritmo, né quella di altre
implementazioni di hash o dell'esecuzione nativa dei digest. I consumatori nativi di array mantengono
[limiti di memorizzazione e flusso di controllo](/it/docs/architecture/codegen#storage-of-array-call-results).
Verifiche mirate di conversione LLVM/JIT non convalidano un programma AOT completo di digest.
Ogni algoritmo e backend richiede la propria validazione.

:::

Tre famiglie di hash sono fornite come primitive di prima classe:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. L'opzione
  predefinita in TLS 1.3, ecosistemi di firma e digest standard su rete.
* **SHA-3 & SHAKE** (`sha3`) — spugna Keccak-f[1600] FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Usati da
  schemi post-quantistici (ML-KEM, ML-DSA, SLH-DSA) e carichi XOF.
* **BLAKE3** (`blake3`) — hash moderno veloce con tre modalità
  (senza chiave / con chiave / KDF con legame di contesto) e una modalità XOF
  a output estendibile. Predefinito per indirizzamento per contenuto, Merkle
  commitment moderni e streaming ad alta velocità.

| Variante | Dimensione blocco / rate | Dimensione output | Uso tipico |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | Predefinito HKDF TLS 1.3, la maggior parte delle firme, checksum, ID di voci Rekor v1 |
| SHA-384 | 128 B | 48 B | Suite `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Hash interno Ed25519, HKDF-SHA512, varianti ad output ampio |
| SHA3-256 | 136 B (rate) | 32 B | Digest a spugna FIPS 202, schemi di chiavi post-quantistici |
| SHA3-512 | 72 B (rate) | 64 B | Digest ampio a spugna FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (rate) | arbitraria (XOF) | Espansione di matrici e semi ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B (predefinito) / arbitraria (XOF) | indirizzamento per contenuto, IPFS CIDv1, Merkle commitment, streaming veloce |

Tutte e tre le famiglie — SHA-2 (`sha256`, `sha384`, `sha512`), SHA-3 / SHAKE
(`sha3`) e BLAKE3 (`blake3`) — sono implementate in puro Verum mediante
aritmetica intera priva di diramazioni e a tempo costante, senza dipendenze C
esterne e senza dispatch separato verso intrinseche crittografiche dell'host.

## Interfaccia API {#api-surface}

### Tipo + costruttori {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// Stato in streaming
let mut s: Sha256 = Sha256.new();

// One-shot
let digest: [Byte; 32] = Sha256.digest(data);
```

### Operazioni in streaming {#streaming-operations}

Usa `update` per alimentare i byte e `finalize` per consumare uno stato in streaming.
Per SHA-256, `fork()` copia le parole di concatenamento, il conteggio dei byte e il blocco parziale.
Quando più messaggi condividono un prefisso, assorbilo una volta e invoca `fork` prima di accodare
ciascun suffisso. Finalizzare un ramo lascia disponibili gli altri.
Il programma known-answer verifica entrambi i digest dopo un fork all'interno di un blocco.
[Test fork SHA-256](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Costanti di dimensione {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (ereditato da SHA-512)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Primitiva di compressione a basso livello (SHA-512) {#low-level-compression-primitive-sha-512}

Esposta per SHA-384, SHA-512/256 e qualsiasi altro schema basato su SHA-512
che condivida la funzione di compressione:

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Utilizzo di base {#basic-usage}

### Hash one-shot {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Streaming (per input di grandi dimensioni) {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### SHA-512 per output più ampi {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // Supponi di volere una chiave a 512 bit per derivare due sottochiavi a 256 bit.
    Sha512.digest(&concat(password, salt))
}
```

## Dettagli algoritmici {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- Elabora blocchi da 512 bit (64 byte).
- 64 round per blocco.
- Otto registri di lavoro a 32 bit (H[0..8]).
- Serializzazione big-endian per il digest finale.
- Valori iniziali H — primi 32 bit delle parti frazionarie delle radici
  quadrate dei primi 8 numeri primi (2..19).
- Costanti di round K[0..64] — primi 32 bit delle parti frazionarie delle
  radici cubiche dei primi 64 numeri primi.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- Elabora blocchi da 1024 bit (128 byte).
- 80 round per blocco.
- Otto registri di lavoro a 64 bit.
- Campo lunghezza a 128 bit nel padding (propagazione del riporto tra
  `length_hi` + `length_lo` nello stato dello stream).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

Compressione identica a SHA-512, con le uniche differenze in:

- Valori iniziali H (FIPS §5.3.4, presi dalle parti frazionarie delle
  radici quadrate dei primi 23..53).
- L'output finale viene troncato a H[0..6] (384 bit = 48 byte).

Il modulo `sha384.vr` è quindi un wrapper leggero in streaming che
riutilizza direttamente `sha512.compress_block`.

## Vettori di test {#test-vectors}

Le tabelle seguenti forniscono gli output standard attesi per verificare
un'implementazione. Non attestano che ogni variante e backend abbia
superato una suite completa di conformità FIPS o NIST CAVP.

| Input | Output SHA-256 (hex) |
|---|---|
| `""` (vuoto) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Input | Output SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Input | Output SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

Verifica VCS: `vcs/specs/L1-core/security/sha2_kat.vr` (struttura) ed
esecuzioni guidate da CAVP sotto `L1-core/security/run/` (esatte al byte).

---


## SHA-3 e SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implementa la spugna Keccak-f[1600] in puro Verum per
digest a lunghezza fissa (`Sha3_256`, `Sha3_512`) e funzioni a output estendibile
(`Shake128`, `Shake256`). Ogni hasher supporta `update` / `update_byte` in streaming
e la condivisione del prefisso tramite `fork()`.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// Digest one-shot a lunghezza fissa
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// SHA3-256 in streaming
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// Output estendibile (XOF) tramite SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

Costanti di rate e output: `SHA3_256_RATE` (136), `SHA3_256_OUTPUT_SIZE` (32),
`SHA3_512_RATE` (72), `SHA3_512_OUTPUT_SIZE` (64), `SHAKE128_RATE` (168) e
`SHAKE256_RATE` (136). Chiamare `update` o `update_byte` su un'istanza di `Shake128` o
`Shake256` dopo la fase di squeeze provoca un panic.

---

## BLAKE3 {#blake3}

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020) è l'hash
veloce moderno. Tre modalità da un'unica primitiva, compressione ad albero
parallelizzabile, XOF opzionale per lunghezza di output arbitraria.

### Quando scegliere BLAKE3 rispetto a SHA-2 {#when-to-choose-blake3-over-sha-2}

| Proprietà | BLAKE3 | SHA-2 |
|---|---|---|
| Throughput (x86 moderno + AVX-512) | 2–4 GiB/s/core | 0,5–1,5 GiB/s/core (con SHA-NI) |
| Throughput (ARM NEON) | 1–2 GiB/s/core | ~1 GiB/s/core |
| Strutturato ad albero (parallelo) | ✓ | ✗ |
| Modalità hash con chiave (sostituisce HMAC) | ✓ | richiede wrapper HMAC |
| KDF con legame di contesto | ✓ (`derive_key`) | richiede wrapper HKDF |
| Output estendibile (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| ID ciphersuite TLS 1.3 | ✗ | ✓ |

Usa BLAKE3 per indirizzamento per contenuto, Merkle commitment moderni e
streaming veloce. Usa SHA-2 dove FIPS / NIST / TLS 1.3 lo impongono.

### Interfaccia API {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hash one-shot senza chiave.
let h: [Byte; 32] = blake3(b"hello world");

// Hash con chiave (modalità MAC) — sostituisce HMAC-BLAKE2.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF con legame di contesto — sottochiavi indipendenti per etichetta d'uso.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// Streaming.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — output di lunghezza arbitraria.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Tre modalità — separazione dei domini {#three-modes-domain-separation}

Le tre modalità condividono una sola funzione di compressione e differiscono solo
nel **byte di flag** mescolato nell'IV:

| Modalità | Costruttore | Flag di dominio | Caso d'uso |
|---|---|---|---|
| hash senza chiave | `Blake3.new()` | (nessuno) | indirizzamento per contenuto, digest generico |
| hash con chiave | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; sostituisce HMAC-BLAKE2 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; sostituisce HKDF per schemi vincolati a BLAKE3 |

La separazione tramite byte di flag garantisce che
`blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` per qualsiasi
input — l'uso della modalità sbagliata per una determinata chiave è rilevabile
strutturalmente.

### Struttura ad albero {#tree-structure}

L'input viene suddiviso in **chunk** da 1024 byte. Ogni chunk elabora 16
blocchi da 64 byte tramite la funzione di compressione e produce un
chunk-CV (chaining value) da 32 byte. Chunk-CV adiacenti vengono fusi a coppie tramite una
chiamata di **compressione padre** in un parent-CV; l'albero è bilanciato
con il layout canonico stile Bao. `finalize` percorre il bordo destro
producendo il digest radice da 32 byte (oppure, in modalità XOF, un flusso
di lunghezza indefinita).

Gli alberi sono *parallelizzabili*: i chunk indipendenti comprimono in parallelo
e il passo di fusione è un fold logaritmico.

### Implementazione {#backend-dispatch}

`core.hash.crypto.blake3` utilizza un'unica implementazione in puro Verum
(`compress`) per la compressione dei blocchi, il concatenamento dei chunk, le fusioni
padre e l'estrazione dell'output XOF. Non effettua dispatch verso intrinseche
`verum.crypto.blake3_*` né librerie esterne C/SIMD.

L'intero albero BLAKE3 e la funzione di compressione a sette round eseguono
sequenzialmente in aritmetica `UInt32` a tempo costante, così che codice identico
in puro Verum venga eseguito sia sotto l'interprete VBC sia sotto il backend AOT nativo.

### Costanti {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Tempo costante / canali laterali {#constant-time-side-channels}

La compressione di BLAKE3 è per costruzione priva di diramazioni dipendenti da dati
segreti e di accessi in memoria dipendenti da segreti (mescolamento puramente aritmetico su UInt32). L'implementazione
rispetta questa proprietà; abbina il punto di *confronto dell'output*
a `core.subtle.constant_time_eq` quando usi BLAKE3 come
MAC (`keyed_hash`).

### Riferimenti {#reference}

* Specifica BLAKE3, "BLAKE3: one function, fast everywhere",
  O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09.
  [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01 (informativo).

## Prestazioni {#performance}

SHA-2, SHA-3/SHAKE e BLAKE3 vengono eseguiti tramite le rispettive implementazioni
in puro Verum senza librerie C esterne o librerie crittografiche hardware. Throughput di
riferimento rappresentativo in puro Verum:

| Piattaforma | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4,5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

Usa `update` in streaming per input che non rientrano comodamente in
memoria; la funzione di comodità one-shot `digest` non alloca buffer
aggiuntivi oltre alla slice di input.

## Note sui canali laterali {#side-channel-notes}

- **Sicurezza temporale.** L'implementazione di riferimento è priva di diramazioni
  sui byte di input: il ciclo dei round ha un numero fisso di iterazioni
  e nessuna lookup table viene indicizzata da dati segreti (solo operazioni bit a bit e
  accessi a indice fisso H[] / K[]).

- **Estensione della lunghezza (length-extension).** SHA-256 e SHA-512 sono hash
  Merkle-Damgård e pertanto vulnerabili ad attacchi di length-extension se usati
  direttamente come MAC con chiave (`hash(key || message)`). Questo NON è un
  difetto dell'hash — è un errore di protocollo. Per l'autenticazione,
  usa sempre [`core.mac.hmac`](/it/docs/stdlib/mac)
  che è progettato per resistere agli attacchi di length-extension.

- **Resistenza alle collisioni.** SHA-256 è tuttora crittograficamente
  resistente alle collisioni; gli attacchi pubblici di preimmagine e seconda preimmagine
  restano fuori portata. SHA-1 è deprecato per le firme ma
  rimane disponibile in `core.hash.legacy.sha1` per i protocolli
  che lo richiedono (Git SHA-1, HMAC-SHA1 legacy in TOTP, ecc.).

## Relazione con altri moduli {#relation-to-other-modules}

- [`core.mac.hmac`](/it/docs/stdlib/mac) usa SHA-2
  come propria funzione di compressione.
- [`core.security.kdf.hkdf`](/it/docs/stdlib/security/kdf) si basa su
  HMAC-SHA-{256, 384, 512}.
- [`core.net.tls`](/it/docs/stdlib/net/tls/) usa SHA-256/SHA-384 nello
  schema di chiavi TLS 1.3 e nell'hash di trascrizione.

## Disposizione dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — checksum non crittografico |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — checksum non crittografico |
| `core/hash/fast/fnv.vr` | FNV-1 e FNV-1a (32-bit e 64-bit) — hash veloce non crittografico |
| `core/hash/fast/murmur3.vr` | MurmurHash3 (32-bit e 128-bit) — hash veloce non crittografico |
| `core/hash/fast/xxhash.vr` | XXH64 — hash veloce non crittografico |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4, condivide `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4, espone `compress_block`) |
| `core/hash/crypto/sha3.vr` | SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | BLAKE3 (digest senza chiave, MAC con chiave, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | SHA-1 (solo per compatibilità di trasporto legacy) |

Gli ombrelli di modulo si trovano in `core/hash/mod.vr` e `core/hash/{checksum,fast,crypto,legacy}/mod.vr`.

## `crc32` — checksum non crittografico {#crc32-non-cryptographic-checksum}

Impacchettato accanto alla famiglia SHA-2 poiché è un digest orientato ai byte,
ma **questo non è un hash crittografico** — gli avversari possono
riprodurre banalmente qualsiasi checksum bersaglio. Usa SHA-256 o HMAC quando
il controllo di integrità deve essere resistente alle manomissioni.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// one-shot
let digest: UInt32 = crc32(b"hello world");

// streaming
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Polinomio standard IEEE 802.3 / RFC 1952 (gzip) 0xEDB88320 con
input riflesso, output riflesso, pre-XOR `0xFFFFFFFF` e XOR finale
`0xFFFFFFFF`. Corrisponde a `crc32` di zlib, alla CLI `crc32`, a
`binascii.crc32` di Python e a `crc32fast.hash` di Rust.

## `crc32c` — polinomio Castagnoli {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Polinomio riflesso `0x82F63B78` (Castagnoli). Proprietà di rilevamento
degli errori migliori rispetto a CRC-32/IEEE su payload da 27..127 bit
(Koopman & Chakravarty 2004). Utilizzato da SCTP (RFC 4960 §6.8),
digest dati iSCSI (RFC 7143 §10.4.3), filesystem ext4/btrfs/f2fs/XFS
e checksum degli oggetti di Google Cloud Storage. Le istruzioni hardware SSE4.2 /
ARMv8 CRC32C possono accelerare di ~10× dietro una futura intrinseca.

## `xxhash` — hash veloce non crittografico XXH64 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

XXH64 di Yann Collet. Il campione di velocità non crittografico: ~3 GB/s in
puro Verum (accumulatore parallelo a 4 corsie per input ≥ 32 byte;
seed + PRIME64_5 per input più piccoli; valanga finale a 3 round).
L'output in streaming è sempre uguale al one-shot — il percorso `update` /
`finalize` bufferizza le code in modo identico.

Utilizzato per l'integrità dei file blob in Facebook RocksDB, checksum di
contenuto nel formato frame LZ4, hashing di colonne analitiche in ClickHouse,
rax di Redis e Ceph. **Non** crittografico — gli input avversari collidono
banalmente.

## `murmur3` — MurmurHash3 (32-bit + 128-bit) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Compatibile a livello di trasporto con
Murmur3Partitioner di Cassandra, `Hashing.murmur3_*` di Guava, partizionamento di
Apache Spark, Apache Commons Codec e `fastmurmur3` di Rust. Due
varianti — 32-bit per le tabelle hash, 128-bit (variante x64) quando
le collisioni del paradosso del compleanno su larga scala contano.

Stessa avvertenza «non crittografico» di XXH64 — solo chiavi di partizione,
impronte di BloomFilter e impronte di deduplica. Usa SHA-256
o HMAC contro peer non fidati.

## `fnv` — FNV-1 e FNV-1a (32-bit + 64-bit) {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

Hash non crittografici Fowler–Noll–Vo senza lookup table e con
overhead di avvio minimo, adatti a chiavi brevi e target compatti.
Preferisci `fnv1a_*` (XOR-poi-moltiplicazione) rispetto a `fnv1_*` a meno che un formato
di trasporto non richieda specificamente FNV-1.

## Riferimenti {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — SHA-2 informativo
- [Vettori di test NIST CAVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
