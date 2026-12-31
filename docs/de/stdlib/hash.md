---
sidebar_position: 6
title: "hash — Digests, gruppiert nach Garantie"
description: "checksum / fast / crypto / legacy. Die vier Kategorien sind nicht austauschbar, und die mount-Zeile benennt, worauf Sie sich stützen."
status: partial
status_detail: "Reine Verum-Implementierungen in den Submodulen checksum, fast, crypto und legacy sind unter dem Interpreter über core-tests/hash/{checksum,fast,legacy,crypto} mit Known-Answer-Vektoren für IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE und BLAKE3 abgedeckt; native AOT-Parität bei Konsumenten fester Arrays bleibt nachverfolgt."
locale: "de"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/de/docs/stdlib/hash"
---

# `core.hash` — Hash-Funktionen, gruppiert nach der gegebenen Garantie {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Ring 1.5 (`byte-primitive`) — Byte-Digests in reinem Verum ohne Plattform- oder Syscall-Abhängigkeiten**

Eine Hash-Funktion wird nach der benötigten Eigenschaft ausgewählt, und die vier
unten stehenden Eigenschaften sind **nicht** austauschbar. `core.hash` ist nach
Garantie aufgeteilt — nicht nach Algorithmenfamilie oder Epoche —, sodass
bereits die `mount`-Zeile am Aufrufort angibt, worauf sich der Aufrufer stützt,
und eine unsichere Ersetzung im Code-Review auffällt, ohne die Implementierung
öffnen zu müssen.

## Eine Hash-Familie wählen {#choosing-a-hash-family}

| Submodul | Garantie | Verwenden für | Niemals verwenden für |
|---|---|---|---|
| `core.hash.checksum` | Erkennt zufällige Verfälschung | Leitungs- und Speicherintegrität gegen Rauschen | Alles, was ein Angreifer berührt |
| `core.hash.fast` | Schnell, gut verteilt, nicht-kryptografisch | Hash-Tabellen, Skizzen, Sharding, Cache-Schlüssel | Inhaltsadressierung, Deduplizierung, Signaturen |
| `core.hash.crypto` | Kollisions- und urbildresistent | Commitments, Signaturen, Key-Schedules, Inhaltsadressierung | — |
| `core.hash.legacy` | Konzeptionell kryptografisch, in der Praxis gebrochen | Nur dort, wo ein Wire-Protokoll genau diesen Digest vorschreibt | Jegliche Sicherheitseigenschaft |
| [`core.mac`](/de/docs/stdlib/mac) | Schlüsselbasierte Nachrichtenauthentifizierung | Echtheit und Integrität mit einem geheimen Schlüssel prüfen (HMAC, Poly1305, SipHash) | Schlüssellose Inhaltsadressierung oder Prüfsummen |

## Schnellstart {#quick-start}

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

Prüfsummen erkennen Bitkipper, abgeschnittene Schreibvorgänge und
Datenträgerkorruption. Sie bieten keinerlei Sicherheitseigenschaft: Eine zweite
Eingabe mit demselben CRC zu berechnen ist einfache lineare Algebra. Verwenden
Sie sie nur, wenn das Bedrohungsmodell zufälliges Rauschen ist.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Reflektiertes Standardpolynom `0xEDB88320` (`POLY`) mit Vor-XOR `0xFFFFFFFF`
und abschließendem XOR `0xFFFFFFFF`, kompatibel mit zlib, gzip und PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// Einmalig
let digest: UInt32 = crc32(b"hello world");

// Streaming mit nicht-destruktivem Peek und Fortsetzung
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Von einem zuvor finalisierten Digest aus fortfahren
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Element | Signatur | Hinweise |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Reflektiertes Polynom nach IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Initialisiert den Vor-XOR-Zustand `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Setzt den internen Rohzustand (vor abschließendem XOR) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Absorbiert Bytes in den laufenden CRC |
| `Crc32.peek` | `fn(&self) -> UInt32` | Gibt den finalisierten XOR-Wert zurück, ohne den Akkumulator zu verbrauchen |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Gibt den finalen 32-Bit-Digest zurück (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | Einmaliger CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Setzt von einem zuvor finalisierten CRC-32-Wert aus fort |

### `crc32c` — Castagnoli-Polynom {#crc32c-castagnoli-polynomial}

Reflektiertes Polynom `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Bietet auf kurzen
Frames eine stärkere Hamming-Distanz-Fehlererkennung als IEEE CRC-32; verwendet
von SCTP (RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS sowie
Cloud-Objektprüfsummen.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Element | Signatur | Hinweise |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Reflektiertes Castagnoli-Polynom |
| `Crc32c.new` | `fn() -> Crc32c` | Initialisiert den Vor-XOR-Zustand (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Setzt den internen Rohzustand (vor abschließendem XOR) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Absorbiert Bytes |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Nicht-destruktiver Blick auf die laufende finalisierte Prüfsumme |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Nicht-verbrauchende Finalisierung |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Verbrauchende Finalisierung |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | Einmaliger CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Setzt von einem zuvor finalisierten CRC-32C-Wert aus fort |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Schnelle, schlüssellose, nicht-kryptografische Hashes für Hash-Tabellen,
Kardinalitätsskizzen, Sharding und Cache-Schlüssel.

:::warning{title="Gefahr von Hash-Flooding"}
Da diese Hashes schlüssellos und öffentlich sind, kann ein Angreifer, der
Schlüssel kontrolliert, gezielt Kollisionen auslösen und Hash-Tabellen-Lookups
auf lineare Laufzeit verschlechtern. Über nicht vertrauenswürdige Grenzen hinweg
schlüsseln Sie den Hash mit [`core.mac.hmac`](/de/docs/stdlib/mac) oder
initialisieren Sie ihn mit einem Seed aus
[`core.random.secure`](/de/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Yann Collets 64-Bit-Hash mit einem 4-Spur-Akkumulator für Eingaben ab
32 Bytes und einem 3-Runden-Avalanche-Finalizer. Streaming- und
Einmal-Pfade liefern identische Digests.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32-Bit und 128-Bit x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Wire-kompatibel mit Cassandra `Murmur3Partitioner`, Guava und Apache Spark
Partitioning.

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

`Murmur3Hash128` speichert `high: UInt64` und `low: UInt64`, zugänglich über
`high(&self) -> UInt64` und `low(&self) -> UInt64`, und implementiert `Clone`,
`PartialEq`, `Eq` sowie `Debug`. `Crc32`, `Crc32c`, `Fnv1a32` und `Fnv1a64`
implementieren `Default`, `Clone`, `PartialEq`, `Eq` und `Debug`; `XxHash64`
implementiert `Default` (Seed `0`), `Clone` und `Debug`.

### `fnv` — FNV-1 und FNV-1a (32-Bit und 64-Bit) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Tabellenfreie Fowler–Noll–Vo-Hashes mit minimalem Zustand, geeignet für kurze
Schlüssel. Bevorzugen Sie FNV-1a (XOR-dann-Multiplikation) gegenüber FNV-1,
sofern ein Wire-Format nicht ausdrücklich FNV-1 vorschreibt.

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

| Element | Signatur | Hinweise |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | `UInt32`-Konstanten (`0x811C9DC5`, `0x01000193`) | Standard-32-Bit-FNV-Basis und -Primzahl |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | `UInt64`-Konstanten (`0xCBF29CE484222325`, `0x100000001B3`) | Standard-64-Bit-FNV-Basis und -Primzahl |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | Einmaliger 32-Bit-FNV-1 / -FNV-1a |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | Einmaliger 64-Bit-FNV-1 / -FNV-1a |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Streaming-FNV-1a-Hasher |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Kryptografisch gebrochen hinsichtlich Kollisionsresistenz"}
Die Kollisionsresistenz von SHA-1 ist in der Praxis gebrochen (einschließlich
Chosen-Prefix-Kollisionen). Verwenden Sie `core.hash.legacy.sha1` niemals für
digitale Signaturen, Zertifikate, Commitments oder inhaltsadressierte
Deduplizierung. Verwenden Sie es nur dort, wo ein externes Wire-Protokoll
SHA-1-Bytes vorschreibt (wie der WebSocket-`Sec-WebSocket-Accept`-Handshake
nach RFC 6455 oder die Interoperabilität mit älteren Git-Objekten).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Element | Signatur | Hinweise |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | 160-Bit-Digest-Größe |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | 512-Bit-Blockgröße |
| `Sha1.new` | `fn() -> Sha1` | Erzeugt einen neuen Streaming-Zustand (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Klont den laufenden Streaming-Zustand zum Teilen eines Präfixes |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Absorbiert Eingabebytes |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Verbraucht den Zustand und gibt den 20-Byte-Digest zurück |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | Einmaliges SHA-1 |

## `core.hash.crypto` — die kollisionsresistenten Digests {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Umfang der Backend-Verifikation"}
Unter dem VBC-Interpreter prüfen `core-tests/hash/{checksum,fast,legacy,crypto}`
CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384, SHA-512,
SHA3-256, SHA3-512, SHAKE128, SHAKE256 und BLAKE3 (schlüssellos,
Multi-Chunk-Baum, schlüsselbasierter MAC, KDF und XOF) gegen Referenzvektoren.

Dies begründet keine vollständige CAVP-Zertifizierung und keine native
AOT-Parität über jeden Konsumenten hinweg; native Konsumenten fester Arrays
unterliegen weiterhin [Speicher- und Kontrollflussgrenzen](/de/docs/architecture/codegen#storage-of-array-call-results).
Validieren Sie jeden Zielalgorithmus und jedes Backend gesondert.
:::

Drei kollisionsresistente Hash-Familien werden in reinem Verum mit
verzweigungsfreier Ganzzahlarithmetik ohne externe C-Abhängigkeiten
bereitgestellt:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Standard für
  TLS 1.3, Signaturen und übliche Wire-Digests.
- **SHA-3 und SHAKE** (`sha3`) — FIPS PUB 202 Keccak-f[1600]-Sponge
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Verwendet für
  Post-Quantum-Verfahren (ML-KEM, ML-DSA, SLH-DSA) und XOF-Workloads.
- **BLAKE3** (`blake3`) — schneller baumstrukturierter Hash mit schlüssellosem
  Modus, schlüsselbasiertem MAC, kontextbindender KDF und XOF-Ausgabe.

| Algorithmus | Block / Rate | Ausgabe | Typische Verwendung |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS-1.3-HKDF-Standard, Signaturen, Rekor-Eintrags-IDs |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Interner Ed25519-Hash, HKDF-SHA512 |
| SHA3-256 | 136 B (Rate) | 32 B | FIPS-202-Sponge-Digest, Post-Quantum-Key-Schedules |
| SHA3-512 | 72 B (Rate) | 64 B | Breiter FIPS-202-Sponge-Digest |
| SHAKE128 / SHAKE256 | 168 B / 136 B (Rate) | Beliebig (XOF) | Matrix- und Seed-Expansion bei ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B / beliebig (XOF) | Inhaltsadressierung, Merkle-Commitments, schnelles Streaming |

### SHA-2-API-Oberfläche {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Streaming-Zustand
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// fork kopiert Verkettungswörter, Byte-Zähler und Teilblock für gemeinsames Präfix
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// Einmalig
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Modul | Konstanten | Streaming-Methoden | Einmalig / Helfer |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, freies `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, freies `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, freies `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` verwendet die internen Hilfsfunktionen `compress_words_buf` und
`compress_words_slice` aus `core.hash.crypto.sha512` mit den Startwerten nach
FIPS 180-4 §5.3.4 wieder und kürzt die Ausgabe auf 48 Bytes.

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

### Standard-SHA-2-Testvektoren {#standard-sha-2-test-vectors}

Erwartete Referenzwerte nach FIPS 180-4 zur Selbstprüfung (kein Anspruch auf
vollständige CAVP-Zertifizierung über jedes Backend hinweg):

| Eingabe | SHA-256-Ausgabe (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Eingabe | SHA-384-Ausgabe (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Eingabe | SHA-512-Ausgabe (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 und SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implementiert den Keccak-f[1600]-Sponge in reinem Verum
für Digests fester Länge (`Sha3_256`, `Sha3_512`) und Funktionen mit
erweiterbarer Ausgabe (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Einmalige Digests fester Länge (Array oder List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Streaming SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Erweiterbare Ausgabe (XOF) über SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// Einmalige XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Typ / Funktion | API | Hinweise |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Rate `SHA3_256_RATE` (136 B), Ausgabe `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | Gleiche Oberfläche mit Ausgabe `[Byte; 64]` | Rate `SHA3_512_RATE` (72 B), Ausgabe `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Raten `SHAKE128_RATE` (168 B) und `SHAKE256_RATE` (136 B) |
| Freie Kurzformen | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Wrapper auf Modulebene über `.digest` und `.xof` |

Der Aufruf von `update` oder `update_byte` auf einer `Shake128`- oder
`Shake256`-Instanz nach Beginn der Ausgabephase (`squeeze`) löst eine Panic aus.

---

## BLAKE3 {#blake3}

BLAKE3 bietet ein einziges baumstrukturiertes 7-Runden-Kompressionsprimitiv mit
drei domänengetrennten Modi (schlüsselloser Digest, schlüsselbasierter MAC und
kontextbindende KDF) sowie beliebig langer XOF-Ausgabe.

### BLAKE3 vs. SHA-2 wählen {#choosing-blake3-vs-sha-2}

| Eigenschaft | BLAKE3 | SHA-2 |
|---|---|---|
| Baumstrukturierte Kompression | Ja | Nein |
| Nativer schlüsselbasierter MAC-Modus | Ja (`blake3_keyed`) | Erfordert HMAC-Wrapper |
| Native kontextbindende KDF | Ja (`blake3_derive_key`) | Erfordert HKDF-Wrapper |
| Erweiterbare Ausgabe (XOF) | Ja (`finalize_xof`) | Nein |
| FIPS 180-4 / TLS-1.3-Cipher-Suites | Nein | Ja |

### API-Oberfläche {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Einmaliger schlüsselloser Hash
let h: [Byte; 32] = blake3(b"hello world");

// Schlüsselbasierter Hash (MAC-Modus)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// Kontextbindende KDF
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Streaming
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — Ausgabe beliebiger Länge in ein Slice oder eine neu allokierte List<Byte>
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Modus | Konstruktor | Domänentrennung | Anwendungsfall |
|---|---|---|---|
| Schlüsselloser Digest | `Blake3.new()` | Standard-IV | Inhaltsadressierung, Merkle-Bäume, allgemeiner Digest |
| Schlüsselbasierter MAC | `Blake3.new_keyed(key: &[Byte; 32])` | `KEYED_HASH`-Flag | Authentifizierte Tags |
| Schlüsselableitung | `Blake3.new_derive_key(context: &Text)` | `DERIVE_KEY_*`-Flags | Unabhängige Unterschlüssel pro Kontextzeichenkette |

Konstanten: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. Die Low-Level-Kompressionsfunktion steht ebenfalls als
`compress_reference` zur Verfügung.

### Implementierung {#backend-dispatch}

`core.hash.crypto.blake3` führt eine einzige sequenzielle Implementierung in
reinem Verum über 1024-Byte-Chunks und balancierte Eltern-Merges mithilfe
laufzeitkonstanter `UInt32`-Arithmetik aus. Sowohl im VBC-Interpreter als auch
im nativen AOT-Backend wird identischer reiner Verum-Code ohne externe C- oder
SIMD-Bibliotheksabhängigkeiten ausgeführt.

### Hinweise zu Seitenkanälen {#side-channel-notes}

- **MAC-Tag-Verifikation:** Wenn Sie `blake3_keyed` als MAC verwenden,
  vergleichen Sie Tags immer mit
  [`core.subtle.constant_time.constant_time_eq`](/de/docs/stdlib/subtle),
  niemals mit `==`.
- **Length Extension:** SHA-256 und SHA-512 sind Merkle–Damgård-Hashes und bei
  falscher Verwendung als `hash(key || msg)` anfällig für
  Length-Extension-Angriffe. Verwenden Sie für schlüsselbasierte
  SHA-2-Authentifizierung stets [`core.mac.hmac`](/de/docs/stdlib/mac).
  (SHA-3, SHAKE und BLAKE3 sind konstruktionsbedingt immun gegen
  Length-Extension-Angriffe.)

## Status & Dateilayout {#status-file-layout}

| Datei | Status | Rolle |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32- / IEEE-802.3-Prüfsumme |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32C- / Castagnoli-Prüfsumme (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 und FNV-1a (32-Bit und 64-Bit, einmalig und Streaming) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32-Bit und 128-Bit x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — schneller nicht-kryptografischer XXH64-Hash |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, teilt `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, exponiert `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (schlüssellos, schlüsselbasiert, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (nur für Alt-Wire-Kompatibilität) |

## Siehe auch {#see-also}

- [`core.mac`](/de/docs/stdlib/mac) — schlüsselbasiertes HMAC-SHA-{1, 256, 384, 512} und Poly1305
- [`core.subtle`](/de/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` und flüchtiges Nullen
- [`core.security.kdf`](/de/docs/stdlib/security/kdf) — HKDF-, PBKDF2- und Argon2id-Schlüsselableitung
- [`core.random`](/de/docs/stdlib/random) — CSPRNG- und geseedete PRNG-Generatoren
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) und [BLAKE3-Spezifikation](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
