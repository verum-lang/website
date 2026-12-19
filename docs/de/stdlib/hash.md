---
sidebar_position: 6
title: "hash — Digests, gruppiert nach Garantie"
description: "checksum / fast / crypto / legacy. Die vier sind nicht austauschbar, und die mount-Zeile zeigt, worauf Sie sich verlassen."
locale: "de"
canonicalId: "stdlib/hash"
canonicalSha256: "1736ac7ef930d629"
slug: "/de/docs/stdlib/hash"
---

# `core.hash` — Hash-Funktionen, gruppiert nach ihrer Garantie {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

Eine Hash-Funktion wird nach der benötigten Eigenschaft ausgewählt, und die vier
unten aufgeführten Eigenschaften sind **nicht** austauschbar. Dieses Modul ist nach
Garantien aufgeteilt — nicht nach Algorithmusfamilien, nicht nach Ära — sodass die `mount`-Zeile
am Aufrufort bereits angibt, worauf sich der Aufrufer verlässt, und eine falsche
Wahl im Review sichtbar wird, ohne die Datei zu öffnen.

| Modul | Garantie | Verwenden für | Niemals verwenden für |
|---|---|---|---|
| `core.hash.checksum` | erkennt ZUFÄLLIGE Verfälschung | Übertragungs-/Speicherintegrität gegen Rauschen | alles, was ein Angreifer berührt |
| `core.hash.fast` | schnell, gut verteilt, NICHT-kryptografisch | Hash-Tabellen, Sketches, Sharding, Cache-Schlüssel | Inhaltsadressierung, Deduplizierung, Signaturen |
| `core.hash.crypto` | kollisions- und urbildresistent | Commitments, Signaturen, Key-Schedules, Inhaltsadressierung | — |
| `core.hash.legacy` | konstruktionsbedingt kryptografisch, in der Praxis GEBROCHEN | nur dort, wo ein Wire-Protokoll die Bytes vorschreibt | jegliche Sicherheitseigenschaft |

Schlüsselbasierte Authentifizierung ist kein Hash — siehe [`core.mac`](/de/docs/stdlib/mac).

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

Prüfsummen erkennen Bitfehler, abgeschnittene Schreibvorgänge und defekte Sektoren. Sie bieten
überhaupt keine Sicherheitseigenschaft: Eine zweite Eingabe mit derselben CRC zu erzeugen,
ist eine Übung in linearer Algebra, kein Angriff. Verwenden Sie sie, wenn der Gegenspieler
Rauschen ist.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

Schnell, ohne Schlüssel, nicht-kryptografisch. Der richtige Standard für Hash-Tabellen,
Kardinalitäts-Sketches, Sharding und Cache-Schlüssel.

**Die eine Gefahr:** Diese Funktionen sind ungeschlüsselt und ihre Interna sind öffentlich, sodass
ein Angreifer, der Eingaben wählt, Kollisionen berechnen und eine
Hash-Tabelle zu einer Liste degradieren kann — ein Denial-of-Service durch algorithmische Komplexität. Wenn
Eingaben eine Vertrauensgrenze überschreiten, schlüsseln Sie den Hash mit
[`core.mac.hmac`](/de/docs/stdlib/mac) oder setzen Sie den Seed des Sketches aus
[`core.random.secure`](/de/docs/stdlib/random).

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

Hier gibt es keine freie Wahl. Die Kollisionsresistenz von SHA-1 ist tot
(SHAttered, 2017; Chosen-Prefix-Kollisionen seit 2020). Die Urbildresistenz
besteht noch, weshalb RFC 6455 ihn weiterhin verwenden darf: Der
WebSocket-Accept-Key ist ein Handshake-Echo, das keine Sicherheitseigenschaft
aus dem Digest ableitet. Verwenden Sie SHA-1 niemals für Signaturen, Zertifikate,
Commitments oder Deduplizierung.

## `core.hash.crypto` — die kollisionsresistenten Digests {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="SHA-256-Validierung ist backend-spezifisch"}

Unter macOS arm64 läuft ein gewöhnlicher Interpreter-Aufruf von `Sha256.digest` durch und
stimmt mit jedem erwarteten Digest-Byte für eine Known-Answer-Eingabe über einen Block hinweg überein.
Dies prüft Updates, Kompression, Padding und Finalisierung in der
[`Sha256`-Implementierung](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr),
einschließlich ihrer abgeleiteten Längenkonvertierung `UInt64.to_be_bytes()`.

Dieses Ergebnis belegt weder vollständige Algorithmus-Konformität noch andere Hash-Implementierungen
oder eine native Digest-Ausführung. Native Array-Konsumenten behalten
[Speicher- und Kontrollflussgrenzen](/de/docs/architecture/codegen#storage-of-array-call-results).
Fokussierte LLVM/JIT-Konvertierungsprüfungen validieren kein vollständiges AOT-Digest-Programm.
Jeder Algorithmus und jedes Backend benötigt seine eigene Validierung.

:::

Zwei Hash-Familien werden als erstklassige Primitiven mitgeliefert:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Der
  Standard für TLS 1.3, der interne Hash von ML-DSA-65 und der erwartete Hash des
  älteren Signatur-Ökosystems.
* **BLAKE3** (`blake3`) — moderner schneller Hash mit drei Modi
  (keyless / keyed / kontextbindende KDF) und einem erweiterbaren Ausgabemodus
  (XOF). Standard für Inhaltsadressierung, modernes Merkle-Commitment
  und schnelles Streaming.

| Variante | Blockgröße | Ausgabegröße | Typische Verwendung |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS-1.3-HKDF-Standard, die meisten Signaturen, Prüfsummen, Rekor-v1-Eintrags-IDs |
| SHA-384 | 128 B | 48 B | Suite `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | interner Ed25519-Hash, HKDF-SHA512, Varianten mit breiter Ausgabe |
| BLAKE3 | 64 B | 32 B (Standard) / beliebig (XOF) | Inhaltsadressierung, IPFS CIDv1, Merkle-Commitment, schnelles Streaming |

Alle Varianten sind von Grund auf konstantzeitlich und leiten die Hot-Path-Kompression
über `@intrinsic`, sodass SIMD-/Hardware-Beschleunigungs-Backends
zur Link-Zeit aktiviert werden (`@cfg(feature = "crypto-accel")`
bindet SHA-NI / ARMv8 SHA-2 Crypto Extensions für SHA-2; BLAKE3
wählt gemäß dem Laufzeit-Feature-Flag-Satz zwischen den Backends
BLAKE3-Team-Upstream / NEON / AVX2 / AVX-512).

## API-Oberfläche {#api-surface}

### Typ + Konstruktoren {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// Streaming-Zustand
let mut s: Sha256 = Sha256.new();

// Einmalig (One-shot)
let digest: [Byte; 32] = Sha256.digest(data);
```

### Streaming-Operationen {#streaming-operations}

Verwenden Sie `update`, um Bytes einzuspeisen, und `finalize`, um einen Streaming-Zustand abzuschließen.
Bei SHA-256 kopiert `fork()` die Chaining-Wörter, den Byte-Zähler und den Teilblock.
Wenn mehrere Nachrichten ein gemeinsames Präfix teilen, absorbieren Sie es einmal und verzweigen Sie mit `fork`, bevor Sie
jedes Suffix anhängen. Das Finalisieren eines Zweigs lässt die anderen verfügbar.
Das Known-Answer-Programm prüft beide Digests nach einem `fork` innerhalb eines Blocks.
[SHA-256-Fork-Test](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Größenkonstanten {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (von SHA-512 geerbt)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Low-Level-Kompressionsprimitiv (SHA-512) {#low-level-compression-primitive-sha-512}

Freigegeben für SHA-384, SHA-512/256 und jedes andere auf SHA-512 basierende Verfahren,
das dieselbe Kompressionsfunktion nutzt:

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Grundlegende Verwendung {#basic-usage}

### Einmaliger Hash {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Streaming (für große Eingaben) {#streaming-for-large-inputs}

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

### SHA-512 für breitere Ausgaben {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // Angenommen, Sie möchten einen 512-Bit-Schlüssel zum Ableiten zweier 256-Bit-Unterschlüssel.
    Sha512.digest(&concat(password, salt))
}
```

## Algorithmusdetails {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- Verarbeitet 512-Bit-Blöcke (64 Bytes).
- 64 Runden pro Block.
- Acht 32-Bit-Arbeitsregister (H[0..8]).
- Big-Endian-Serialisierung für den finalen Digest.
- Initiale H-Werte — erste 32 Bits der Nachkommastellen der Quadratwurzeln
  der ersten 8 Primzahlen (2..19).
- Rundenkonstanten K[0..64] — erste 32 Bits der Nachkommastellen der
  Kubikwurzeln der ersten 64 Primzahlen.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- Verarbeitet 1024-Bit-Blöcke (128 Bytes).
- 80 Runden pro Block.
- Acht 64-Bit-Arbeitsregister.
- 128-Bit-Längenfeld im Padding (Übertragsfortpflanzung über
  `length_hi` + `length_lo` im Stream-Zustand).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

Identische Kompression wie SHA-512, unterscheidet sich nur in:

- Den initialen H-Werten (FIPS §5.3.4, aus den Nachkommastellen der
  Quadratwurzeln der Primzahlen 23..53).
- Die finale Ausgabe wird auf H[0..6] abgeschnitten (384 Bits = 48 Bytes).

Die Implementierung in `sha384.vr` besteht daher aus ~180 Zeilen —
größtenteils Stream-Boilerplate, das in der Struktur identisch zu SHA-512 ist — und
verwendet `sha512.compress_block` direkt wieder.

## Testvektoren {#test-vectors}

Die Tabellen unten geben erwartete Standardausgaben zur Überprüfung einer
Implementierung an. Sie belegen nicht, dass jede Variante und jedes Backend einen
vollständigen FIPS- oder NIST-CAVP-Konformitätslauf bestanden hat.

| Eingabe | SHA-256-Ausgabe (hex) |
|---|---|
| `""` (leer) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

VCS-Nachweis: `vcs/specs/L1-core/security/sha2_kat.vr` (Struktur) und
CAVP-gestützte Läufe unter `L1-core/security/run/` (bytegenau).

---

## BLAKE3 {#blake3}

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020) ist der
moderne schnelle Hash. Drei Modi aus einem einzigen Primitiv, parallelisierbare
baumstrukturierte Kompression, optionales XOF für beliebige Ausgabelängen.

### Wann BLAKE3 statt SHA-2 wählen {#when-to-choose-blake3-over-sha-2}

| Eigenschaft | BLAKE3 | SHA-2 |
|---|---|---|
| Durchsatz (modernes x86 + AVX-512) | 2–4 GiB/s/Kern | 0,5–1,5 GiB/s/Kern (mit SHA-NI) |
| Durchsatz (ARM NEON) | 1–2 GiB/s/Kern | ~1 GiB/s/Kern |
| Baumstrukturiert (parallel) | ✓ | ✗ |
| Keyed-Hash-Modus (ersetzt HMAC) | ✓ | benötigt HMAC-Wrapper |
| Kontextbindende KDF | ✓ (`derive_key`) | benötigt HKDF-Wrapper |
| Erweiterbare Ausgabe (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| TLS-1.3-Ciphersuite-ID | ✗ | ✓ |

Verwenden Sie BLAKE3 für Inhaltsadressierung, modernes Merkle-Commitment und schnelles
Streaming. Verwenden Sie SHA-2 dort, wo FIPS / NIST / TLS 1.3 es vorschreiben.

### API-Oberfläche {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Einmaliger schlüsselloser Hash.
let h: [Byte; 32] = blake3(b"hello world");

// Keyed-Hash (MAC-Modus) — ersetzt HMAC-BLAKE2.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// Kontextbindende KDF — unabhängige Unterschlüssel pro Verwendungs-Tag.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app 2026-05-06 token-signing".into(),
    &master_key,
);

// Streaming.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — Ausgabe beliebiger Länge.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Drei Modi — Domänentrennung {#three-modes-domain-separation}

Die drei Modi teilen sich eine einzige Kompressionsfunktion und unterscheiden sich nur
im **Flag-Byte**, das in den IV eingemischt wird:

| Modus | Konstruktor | Domänen-Flag | Anwendungsfall |
|---|---|---|---|
| schlüsselloser Hash | `Blake3.new()` | (keines) | Inhaltsadressierung, allgemeiner Digest |
| Keyed-Hash | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; ersetzt HMAC-BLAKE2 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; ersetzt HKDF für BLAKE3-gebundene Verfahren |

Die Flag-Byte-Trennung garantiert, dass
`blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` für jede
Eingabe gilt — die Verwendung des falschen Modus für einen gegebenen Schlüssel ist strukturell
erkennbar.

### Baumstruktur {#tree-structure}

Die Eingabe wird in 1024-Byte-**Chunks** aufgeteilt. Jeder Chunk verarbeitet 16
× 64-Byte-Blöcke über die Kompressionsfunktion und erzeugt einen 32-Byte-Chunk-CV
(Chaining Value). Benachbarte Chunk-CVs werden paarweise über einen
**Parent-Compression**-Aufruf zu einem Parent-CV zusammengeführt; der Baum ist nach
dem kanonischen Bao-Layout balanciert. `finalize` durchläuft die rechte Kante und
erzeugt den 32-Byte-Root-Digest (oder im XOF-Modus einen beliebig langen Datenstrom).

Bäume sind *parallelisierbar*: Unabhängige Chunks werden parallel komprimiert,
und der Merge-Durchlauf ist eine logarithmische Faltung.

### Backend-Dispatch {#backend-dispatch}

Hot-Loops werden über `@intrinsic("verum.crypto.blake3_*")` geleitet:

* `verum.crypto.blake3_compress` — Einzelblock-Kompressionsfunktion.
  Die Backend-Wahl (BLAKE3-Team-Upstream / NEON / AVX2 / AVX-512)
  wird durch den Laufzeit-Feature-Flag-Satz zur Link-Zeit ausgewählt.
* `verum.crypto.blake3_compress_chunks` — verarbeitet N aufeinanderfolgende
  Chunks parallel (nutzt SIMD-Lanes für Parallelität auf Chunk-Ebene).
* `verum.crypto.blake3_compress_parents` — gleiche Form für den
  Merge-Durchlauf.
* `verum.crypto.blake3_finalize_xof` — extrahiert `n` Bytes aus dem XOF-Zustand.

Wenn kein Backend-Feature-Flag ausgewählt ist, sorgt ein Referenzpfad in reinem
Verum (`compress_reference`) für Korrektheit. Der Referenzdurchsatz liegt auf
modernem x86-64 bei ~150–400 MB/s; ausreichend für Handshakes oder Hashing pro
Nachricht, aber nicht für Massendaten. Produktive Bereitstellungen sollten stets
ein beschleunigtes Backend aktivieren.

### Konstanten {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Konstante Laufzeit / Seitenkanäle {#constant-time-side-channels}

Die Kompression von BLAKE3 ist konstruktionsbedingt frei von Verzweigungen und
Speicherzugriffen, die von geheimen Daten abhängen (rein arithmetisches Mischen auf UInt32). Die
Implementierung wahrt diese Eigenschaft; kombinieren Sie die *Ausgabevergleichsstelle*
mit `core.subtle.constant_time_eq`, wenn Sie BLAKE3 als MAC (`keyed_hash`) verwenden.

### Referenz {#reference}

* BLAKE3-Spezifikation, „BLAKE3: one function, fast everywhere“,
  O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09.
  [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01 (informational).

## Leistung {#performance}

Referenzdurchsatz (reines Verum, ohne Beschleunigung):

| Plattform | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4,5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

Beschleunigt (`@cfg(feature = "crypto-accel")`):

| Plattform | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 mit SHA-NI | ~3 GB/s | — (keine HW-Beschl. in SHA-NI) |
| x86_64 mit AVX-512 | ~2,5 GB/s | ~2 GB/s |
| ARMv8 FEAT_SHA2 | ~4 GB/s | ~2 GB/s |

Verwenden Sie Streaming-`update` für Eingaben, die nicht bequem in den
Speicher passen; die bequeme Einmal-Funktion `digest` allokiert außer dem
Eingabe-Slice keinerlei zusätzliche Puffer.

## Hinweise zu Seitenkanälen {#side-channel-notes}

- **Timing-Sicherheit.** Die Referenzimplementierung ist über Eingabebytes hinweg
  verzweigungsfrei: Die Rundenschleife hat eine feste Iterationszahl,
  und es gibt keine Tabellenzugriffe, die durch geheime Daten indiziert werden (nur Bit-Operationen und
  Zugriffe mit festen Indizes auf H[] / K[]).

- **Length-Extension.** SHA-256 und SHA-512 sind Merkle-Damgård-Hashes
  und daher anfällig für Length-Extension-Angriffe, wenn sie direkt als
  schlüsselbasierter MAC (`hash(key || message)`) verwendet werden. Das ist KEIN
  Fehler des Hashes — sondern ein Protokollfehler. Verwenden Sie zur Authentifizierung
  immer [`core.mac.hmac`](/de/docs/stdlib/mac),
  das gegen Length-Extension ausgelegt ist.

- **Kollisionsresistenz.** SHA-256 ist weiterhin kryptografisch
  kollisionsresistent; öffentliche Urbild- und Zweiturbild-Angriffe
  bleiben außer Reichweite. SHA-1 ist für Signaturen veraltet, bleibt aber
  in `core.hash.legacy.sha1` für Protokolle verfügbar, die ihn verlangen
  (Git-SHA-1, Legacy-HMAC-SHA1 in TOTP usw.).

## Beziehung zu anderen Modulen {#relation-to-other-modules}

- [`core.mac.hmac`](/de/docs/stdlib/mac) verwendet SHA-2
  als Kompressionsfunktion.
- [`core.security.kdf.hkdf`](/de/docs/stdlib/security/kdf) baut auf
  HMAC-SHA-{256, 384, 512} auf.
- [`core.net.tls`](/de/docs/stdlib/net/tls/) verwendet SHA-256/SHA-384 in
  der TLS-1.3-Key-Schedule und dem Transkript-Hash.

## Dateistruktur {#file-layout}

| Datei | Rolle |
|---|---|
| `core/hash/legacy/sha1.vr` | SHA-1 (nur Legacy) |
| `core/hash/crypto/sha256.vr` | SHA-256 |
| `core/hash/crypto/sha384.vr` | SHA-384 (teilt sich den sha512-Kern) |
| `core/hash/crypto/sha512.vr` | SHA-512 (exportiert `compress_block`) |
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — **nicht-kryptografische** Prüfsumme |

## `crc32` — nicht-kryptografische Prüfsumme {#crc32-non-cryptographic-checksum}

Zusammen mit der SHA-2-Familie paketiert, weil es ein byteorientierter
Digest ist, aber **dies ist kein kryptografischer Hash** — Angreifer können
jede Zielprüfsumme trivial reproduzieren. Verwenden Sie SHA-256 oder HMAC, wenn
die Integritätsprüfung manipulationssicher sein muss.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// einmalig
let digest: UInt32 = crc32(b"hello world");

// Streaming
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Standard-Polynom nach IEEE 802.3 / RFC 1952 (gzip) `0xEDB88320` mit
gespiegelter Eingabe, gespiegelter Ausgabe, Vor-XOR `0xFFFFFFFF` und abschließendem
XOR `0xFFFFFFFF`. Stimmt mit `crc32` von zlib, der `crc32`-CLI, Pythons
`binascii.crc32` und Rusts `crc32fast.hash` überein.

## `crc32c` — Castagnoli-Polynom {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Gespiegeltes Polynom `0x82F63B78` (Castagnoli). Bessere Fehlererkennungseigenschaften
als CRC-32/IEEE über Nutzdaten von 27..127 Bit
(Koopman & Chakravarty 2004). Verwendet von SCTP (RFC 4960 §6.8),
iSCSI-Daten-Digest (RFC 7143 §10.4.3), den Dateisystemen ext4/btrfs/f2fs/XFS
sowie den Objektprüfsummen von Google Cloud Storage. Hardware-Instruktionen für SSE4.2 /
ARMv8 CRC32C können dies hinter einem nachgelagerten Intrinsic um ~10× beschleunigen.

## `xxhash` — schneller nicht-kryptografischer Hash XXH64 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

Yann Collets XXH64. Der Geschwindigkeits-Champion im nicht-kryptografischen Bereich: ~3 GB/s in
reinem Verum (4-spuriger Parallel-Akkumulator für Eingaben ≥ 32 Bytes;
Seed + PRIME64_5 für kleinere Eingaben; abschließende 3-Runden-Lawinenmischung).
Die Streaming-Ausgabe entspricht immer dem Einmalaufruf — der Pfad `update` /
`finalize` puffert Restblöcke identisch.

Verwendet von Facebook RocksDB für Blob-Datei-Integrität, LZ4-Frame-Format-Inhaltsprüfsummen,
ClickHouse-Analyse-Spalten-Hashing, Redis rax und Ceph. **Nicht** kryptografisch —
gegnerische Eingaben kollidieren trivial.

## `murmur3` — MurmurHash3 (32-Bit + 128-Bit) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Wire-kompatibel mit dem Cassandra
Murmur3Partitioner, Guava `Hashing.murmur3_*`, Apache-Spark-Partitionierung,
Apache Commons Codec und Rust `fastmurmur3`. Zwei
Varianten — 32-Bit für Hash-Tabellen, 128-Bit (x64-Variante), wenn
Geburtstagskollisionen in großem Maßstab relevant sind.

Derselbe Vorbehalt „nicht kryptografisch“ wie bei XXH64 — nur für Partitionsschlüssel,
BloomFilter-Fingerabdrücke und Deduplizierungs-Fingerabdrücke. Verwenden Sie SHA-256
oder HMAC gegenüber nicht vertrauenswürdigen Gegenstellen.

## Referenzen {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — informatorisches SHA-2
- [NIST-CAVP-Testvektoren](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
