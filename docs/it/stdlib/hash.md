---
sidebar_position: 6
title: "hash — digest raggruppati per garanzia"
description: "checksum / fast / crypto / legacy. I quattro non sono intercambiabili, e la riga mount dichiara su quale fai affidamento."
status: partial
status_detail: "Le implementazioni in puro Verum nei sottomoduli checksum, fast, crypto e legacy sono coperte sotto l'interprete in core-tests/hash/{checksum,fast,legacy,crypto} con vettori a risposta nota per IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE e BLAKE3; la parità AOT nativa tra i consumatori di array fissi resta tracciata."
locale: "it"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/it/docs/stdlib/hash"
---

# `core.hash` — funzioni di hash, raggruppate per la garanzia offerta {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Ring 1.5 (`byte-primitive`) — Digest di byte in puro Verum senza dipendenze da piattaforma o syscall**

Una funzione di hash si sceglie in base alla proprietà di cui hai bisogno, e le
quattro proprietà seguenti **non** sono intercambiabili. `core.hash` è suddiviso
per garanzia — non per famiglia di algoritmi o epoca — in modo che la riga
`mount` nel punto di chiamata dichiari su cosa faccia affidamento il chiamante, e
una sostituzione non sicura risulti visibile in code review senza aprire
l'implementazione.

## Scegliere una famiglia di hash {#choosing-a-hash-family}

| Sottomodulo | Garanzia | Usa per | Non usare mai per |
|---|---|---|---|
| `core.hash.checksum` | Rileva la corruzione accidentale | Integrità su rete e archivio contro il rumore | Qualsiasi cosa toccata da un avversario |
| `core.hash.fast` | Veloce, ben distribuito, non crittografico | Tabelle hash, sketch, sharding, chiavi di cache | Indirizzamento per contenuto, deduplica, firme |
| `core.hash.crypto` | Resistente alle collisioni e alla preimmagine | Commitment, firme, schemi di chiavi, indirizzamento per contenuto | — |
| `core.hash.legacy` | Crittografico per progetto, violato in pratica | Solo dove un protocollo wire impone il digest esatto | Qualsiasi proprietà di sicurezza |
| [`core.mac`](/it/docs/stdlib/mac) | Autenticazione di messaggi con chiave | Verificare autenticità e integrità con una chiave segreta (HMAC, Poly1305, SipHash) | Indirizzamento per contenuto senza chiave o checksum |

## Avvio rapido {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`, `crc32c` {#core-hash-checksum-crc32-crc32c}

I checksum rilevano inversioni di bit, scritture troncate e corruzione dei
supporti. Non offrono alcuna proprietà di sicurezza: calcolare un secondo input
con lo stesso CRC è semplice algebra lineare. Usali solo quando il modello di
minaccia è il rumore accidentale.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Polinomio riflesso standard `0xEDB88320` (`POLY`) con pre-XOR `0xFFFFFFFF` e
XOR finale `0xFFFFFFFF`, corrispondente a zlib, gzip e PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// Calcolo diretto (one-shot)
let digest: UInt32 = crc32(b"hello world");

// Streaming con peek non distruttivo e continuazione
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Continua da un digest finalizzato in precedenza
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Elemento | Firma | Note |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Polinomio riflesso IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Inizializza lo stato pre-XOR `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Inizializza lo stato interno grezzo (pre-XOR finale) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Assorbe byte nel CRC corrente |
| `Crc32.peek` | `fn(&self) -> UInt32` | Restituisce il valore finalizzato con XOR senza consumare l'accumulatore |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Restituisce il digest finale a 32 bit (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | CRC-32 in un solo passaggio |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Riprende da un valore CRC-32 finalizzato in precedenza |

### `crc32c` — Polinomio Castagnoli {#crc32c-castagnoli-polynomial}

Polinomio riflesso `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Offre un rilevamento
degli errori a distanza di Hamming più robusto rispetto a IEEE CRC-32 su frame
brevi; usato da SCTP (RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS e
checksum di oggetti cloud.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Elemento | Firma | Note |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Polinomio riflesso Castagnoli |
| `Crc32c.new` | `fn() -> Crc32c` | Inizializza lo stato pre-XOR (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Inizializza lo stato interno grezzo (pre-XOR finale) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Assorbe byte |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Ispezione non distruttiva del checksum finalizzato corrente |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Finalizzazione senza consumo |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Finalizzazione con consumo |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | CRC-32C in un solo passaggio |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Riprende da un valore CRC-32C finalizzato in precedenza |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Hash veloci, privi di chiave e non crittografici per tabelle hash, sketch di
cardinalità, sharding e chiavi di cache.

:::warning{title="Pericolo di hash-flooding"}
Poiché questi hash sono privi di chiave e pubblici, un avversario che controlla
le chiavi può provocare collisioni intenzionali e degradare le ricerche nelle
tabelle hash a tempo lineare. Attraverso confini non fidati, usa un hash con
chiave tramite [`core.mac.hmac`](/it/docs/stdlib/mac) oppure inizializza con un
seme da [`core.random.secure`](/it/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Hash a 64 bit di Yann Collet che utilizza un accumulatore a 4 corsie per input
di almeno 32 byte e un finalizzatore a valanga a 3 round. I percorsi streaming e
a passaggio singolo producono digest identici.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32 bit e 128 bit x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Compatibile a livello wire con `Murmur3Partitioner` di Cassandra, Guava e il
partizionamento di Apache Spark.

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128` memorizza `high: UInt64` e `low: UInt64`, accessibili tramite
`high(&self) -> UInt64` e `low(&self) -> UInt64`, e implementa `Clone`,
`PartialEq`, `Eq` e `Debug`. `Crc32`, `Crc32c`, `Fnv1a32` e `Fnv1a64`
implementano `Default`, `Clone`, `PartialEq`, `Eq` e `Debug`; `XxHash64`
implementa `Default` (seme `0`), `Clone` e `Debug`.

### `fnv` — FNV-1 e FNV-1a (32 bit e 64 bit) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Hash Fowler–Noll–Vo privi di tabelle con stato minimo, adatti a chiavi brevi.
Preferisci FNV-1a (XOR-poi-moltiplicazione) rispetto a FNV-1 a meno che un
formato wire non imponga specificamente FNV-1.

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| Elemento | Firma | Note |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | Costanti `UInt32` (`0x811C9DC5`, `0x01000193`) | Base e primo FNV standard a 32 bit |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | Costanti `UInt64` (`0xCBF29CE484222325`, `0x100000001B3`) | Base e primo FNV standard a 64 bit |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | FNV-1 / FNV-1a a 32 bit in un solo passaggio |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | FNV-1 / FNV-1a a 64 bit in un solo passaggio |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Hasher FNV-1a in streaming |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Crittograficamente violato per la resistenza alle collisioni"}
La resistenza alle collisioni di SHA-1 è violata in pratica (incluse collisioni a
prefisso scelto). Non usare mai `core.hash.legacy.sha1` per firme digitali,
certificati, commitment o deduplicazione indirizzata per contenuto. Usalo solo
dove un protocollo wire esterno impone byte SHA-1 (come l'handshake WebSocket
`Sec-WebSocket-Accept` della RFC 6455 o l'interoperabilità con oggetti Git
legacy).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Elemento | Firma | Note |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | Dimensione digest a 160 bit |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | Dimensione blocco a 512 bit |
| `Sha1.new` | `fn() -> Sha1` | Crea un nuovo stato streaming (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Clona lo stato a metà flusso per condividere il prefisso |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Assorbe byte di input |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Consuma lo stato e restituisce il digest a 20 byte |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | SHA-1 in un solo passaggio |

## `core.hash.crypto` — i digest resistenti alle collisioni {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Ambito di verifica del backend"}
Sotto l'interprete VBC, `core-tests/hash/{checksum,fast,legacy,crypto}`
verificano CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 e BLAKE3 (senza chiave, albero
multi-chunk, MAC con chiave, KDF e XOF) rispetto ai vettori di riferimento.

Ciò non stabilisce una certificazione CAVP completa né la parità AOT nativa su
ogni consumatore; i consumatori nativi di array fissi mantengono
[limiti di memorizzazione e flusso di controllo](/it/docs/architecture/codegen#storage-of-array-call-results).
Valida separatamente ciascun algoritmo e backend target.
:::

Tre famiglie di hash resistenti alle collisioni sono fornite in puro Verum
usando aritmetica intera priva di diramazioni senza dipendenze C esterne:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Predefinito per
  TLS 1.3, firme e digest wire standard.
- **SHA-3 e SHAKE** (`sha3`) — sponge Keccak-f[1600] FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Usato dagli schemi
  post-quantistici (ML-KEM, ML-DSA, SLH-DSA) e carichi di lavoro XOF.
- **BLAKE3** (`blake3`) — hash veloce a struttura ad albero con modalità senza
  chiave, MAC con chiave, KDF con associazione al contesto e XOF.

| Algoritmo | Blocco / rate | Output | Uso tipico |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | Predefinito HKDF TLS 1.3, firme, ID entry Rekor |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Hash interno Ed25519, HKDF-SHA512 |
| SHA3-256 | 136 B (rate) | 32 B | Digest sponge FIPS 202, pianificazione chiavi post-quantistica |
| SHA3-512 | 72 B (rate) | 64 B | Digest sponge ampio FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (rate) | Arbitrario (XOF) | Espansione di matrice e seme ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B / arbitrario (XOF) | Indirizzamento per contenuto, commitment Merkle, streaming veloce |

### Superficie API SHA-2 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Stato in streaming
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork copia le parole di concatenamento, il conteggio dei byte e il blocco parziale per condividere il prefisso
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// Passaggio singolo
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Modulo | Costanti | Metodi streaming | Passaggio singolo / helper |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, funzione libera `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, funzione libera `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, funzione libera `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` riutilizza gli helper interni `compress_words_buf` e
`compress_words_slice` di `core.hash.crypto.sha512` con i valori iniziali
FIPS 180-4 §5.3.4 e tronca l'output a 48 byte.

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### Vettori di test standard SHA-2 {#standard-sha-2-test-vectors}

Output attesi di riferimento FIPS 180-4 per autoverifica (non costituiscono
un'attestazione di certificazione CAVP completa su ogni backend):

| Input | Output SHA-256 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

---

## SHA-3 e SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implementa la sponge Keccak-f[1600] in puro Verum per
digest a lunghezza fissa (`Sha3_256`, `Sha3_512`) e funzioni a output estensibile
(`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Digest a lunghezza fissa in un solo passaggio (array o List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// SHA3-256 in streaming
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Output estensibile (XOF) tramite SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// XOF in un solo passaggio
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Tipo / Funzione | API | Note |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Rate `SHA3_256_RATE` (136 B), output `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | Stessa superficie con output `[Byte; 64]` | Rate `SHA3_512_RATE` (72 B), output `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Rate `SHAKE128_RATE` (168 B) e `SHAKE256_RATE` (136 B) |
| Abbreviazioni libere | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Wrapper a livello di modulo su `.digest` e `.xof` |

Chiamare `update` o `update_byte` su un'istanza `Shake128` o `Shake256` dopo
che è iniziato lo squeezing genera un panic.

---

## BLAKE3 {#blake3}

BLAKE3 fornisce un'unica primitiva di compressione a 7 round strutturata ad
albero che supporta tre modalità separate per dominio (digest senza chiave, MAC
con chiave e KDF con associazione al contesto) oltre all'output XOF di lunghezza
arbitraria.

### Scegliere BLAKE3 rispetto a SHA-2 {#choosing-blake3-vs-sha-2}

| Proprietà | BLAKE3 | SHA-2 |
|---|---|---|
| Compressione strutturata ad albero | Sì | No |
| Modalità MAC con chiave nativa | Sì (`blake3_keyed`) | Richiede wrapper HMAC |
| KDF nativa con associazione al contesto | Sì (`blake3_derive_key`) | Richiede wrapper HKDF |
| Output estensibile (XOF) | Sì (`finalize_xof`) | No |
| Suite di cifratura FIPS 180-4 / TLS 1.3 | No | Sì |

### Superficie API {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hash senza chiave in un solo passaggio
let h: [Byte; 32] = blake3(b"hello world");

// Hash con chiave (modalità MAC)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF con associazione al contesto
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Streaming
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — output di lunghezza arbitraria in uno slice o in una nuova List<Byte> allocata
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Modalità | Costruttore | Separazione di dominio | Caso d'uso |
|---|---|---|---|
| Digest senza chiave | `Blake3.new()` | IV predefinito | Indirizzamento per contenuto, alberi di Merkle, digest generici |
| MAC con chiave | `Blake3.new_keyed(key: &[Byte; 32])` | Flag `KEYED_HASH` | Tag autenticati |
| Derivazione chiavi | `Blake3.new_derive_key(context: &Text)` | Flag `DERIVE_KEY_*` | Sottochiavi indipendenti per stringa di contesto |

Costanti: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. Anche la funzione di compressione a basso livello è esposta come
`compress_reference`.

### Implementazione {#backend-dispatch}

`core.hash.crypto.blake3` esegue un'unica implementazione sequenziale in puro
Verum su chunk da 1024 byte e fusioni bilanciate dei genitori usando aritmetica
`UInt32` a tempo costante. Lo stesso codice in puro Verum viene eseguito sia
sotto l'interprete VBC sia sul backend AOT nativo senza dipendenze da librerie C
o SIMD esterne.

### Note sui canali laterali {#side-channel-notes}

- **Verifica dei tag MAC:** quando usi `blake3_keyed` come MAC, confronta sempre
  i tag con
  [`core.subtle.constant_time.constant_time_eq`](/it/docs/stdlib/subtle), mai
  con `==`.
- **Estensione della lunghezza:** SHA-256 e SHA-512 sono hash Merkle–Damgård e
  sono vulnerabili all'estensione della lunghezza se usati impropriamente come
  `hash(key || msg)`. Usa sempre [`core.mac.hmac`](/it/docs/stdlib/mac) per
  l'autenticazione SHA-2 con chiave. (SHA-3, SHAKE e BLAKE3 sono immuni
  all'estensione della lunghezza per costruzione.)

## Stato e struttura dei file {#status-file-layout}

| File | Stato | Ruolo |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — checksum CRC-32 / IEEE 802.3 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — checksum CRC-32C / Castagnoli (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 e FNV-1a (32 bit e 64 bit, one-shot e streaming) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32 bit e 128 bit x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — hash veloce non crittografico XXH64 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, condivide `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, espone `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (senza chiave, con chiave, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (solo compatibilità wire legacy) |

## Voci correlate {#see-also}

- [`core.mac`](/it/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} con chiave e Poly1305
- [`core.subtle`](/it/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` e azzeramento volatile
- [`core.security.kdf`](/it/docs/stdlib/security/kdf) — derivazione delle chiavi HKDF, PBKDF2 e Argon2id
- [`core.random`](/it/docs/stdlib/random) — generatori CSPRNG e PRNG con seme
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) e [specifica BLAKE3](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
