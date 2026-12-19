---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: "Blockchiffre- (AES) und Stromchiffre-Primitive (ChaCha20). Werden intern von den AEAD-Konstruktionen verwendet; direkter Einsatz ist selten erforderlich."
locale: "de"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "a4d2d9c38557dbd6"
slug: "/de/docs/stdlib/security/cipher"
---

# `core.security.cipher` — symmetrische Chiffren {#core-security-cipher-symmetric-ciphers}

## Zwei Chiffren, beide über AEAD genutzt {#two-ciphers-both-used-through-aead}

Verum liefert zwei symmetrische Chiffren aus jeweils einer anderen *Familie*:

- **AES** — eine *Blockchiffre*. Verschlüsselt jeweils einen Block fester
  Größe (16 Byte). Blockchiffren werden erst zu brauchbaren
  Verschlüsselungsverfahren, wenn sie in einen *Modus* eingebettet sind
  (CTR, GCM, CBC, ECB, …).
- **ChaCha20** — eine *Stromchiffre*. Erzeugt einen Schlüsselstrom, der per
  XOR mit dem Klartext verknüpft wird. Verschlüsselt nativ beliebige
  Längen; keine Blöcke, kein Padding.

In produktivem Verum-Code werden Sie diese kaum direkt aufrufen —
Sie verwenden die [`aead`](/de/docs/stdlib/security/aead)-Schicht, die
jede Chiffre mit einem Authentifikator kombiniert und die vollständige
`seal`/`open`-API bereitstellt, die TLS 1.3 und QUIC benötigen.

Dieses Modul existiert aus folgenden Gründen:

1. Die AEAD-Konstruktionen benötigen einen sauberen, isolierten,
   auditierbaren Chiffrenkern. Die Trennung der Chiffre von der
   Authentifizierung sorgt für einen klareren Audit-Pfad.
2. Einige Protokolle nutzen berechtigterweise rohe Chiffren — z. B.
   verwendet der **Header-Schutz** von QUIC AES-ECB (Einzelblock, kein
   Modus), um Paketnummern zu maskieren. Das baut direkt auf `aes.vr` auf
   und umgeht die AEAD-Schicht.
3. Selten benötigt eine Anwendung eine eigene Schlüsselstrom-XOR-Nutzung
   (z. B. benutzerdefinierte strombasierte Protokolle).

Wenn Sie Anwendungsdaten verschlüsseln möchten, **überspringen Sie diese
Seite und verwenden Sie [`aead`](/de/docs/stdlib/security/aead).**

## Welche Chiffre darunter? {#which-cipher-underneath}

Die Wahl zeigt sich nur in der AEAD-Schicht:

| AEAD | Zugrundeliegende Chiffre | Am besten auf |
|---|---|---|
| AES-128-GCM | AES-128 | x86_64 mit AES-NI, ARMv8 mit AES Crypto Ext |
| AES-256-GCM | AES-256 | ebenso — höhere Sicherheitsmarge |
| ChaCha20-Poly1305 | ChaCha20 | Hosts ohne AES-Hardware (Mobilgeräte, Embedded, ältere CPUs) |

Empfehlung für die Produktion:

- Bevorzugen Sie **AES-128-GCM**, wenn Hardware-AES in Ihrer gesamten Flotte
  verfügbar ist.
- Bevorzugen Sie **ChaCha20-Poly1305**, wenn Sie auf heterogener Hardware
  oder Mobilgeräten deployen oder wenn Sie ein vorhersagbares
  Konstantzeit-Verhalten in reiner Software wünschen.
- **AES-256-GCM** — verwenden Sie es, wenn Sie eine 256-Bit-Sicherheitsmarge
  benötigen (langlebige Daten, paranoides Bedrohungsmodell). Etwas langsamer,
  gleiche Hardware-Unterstützung.

Die meisten Browser bevorzugen ChaCha20-Poly1305 auf Mobilgeräten und
AES-GCM auf dem Desktop. TLS 1.3 lässt den Server anhand der
Client-Präferenzen verhandeln.

---

## AES — `core.security.cipher.aes` {#aes}

### Was ist AES? {#what-is-aes}

AES (Advanced Encryption Standard) ist die weltweit am weitesten
verbreitete symmetrische Chiffre. NIST FIPS 197, 2001. Blockgröße 128 Bit,
Schlüssellängen 128/192/256 Bit. Verum unterstützt 128 und 256 — AES-192
wird bewusst weggelassen, da kein modernes Protokoll es aushandelt.

AES allein ist kein Verschlüsselungsverfahren — es ist eine pseudozufällige
Permutation (PRP). Sie übergeben ihm einen 16-Byte-Block + einen Schlüssel,
und es liefert einen verschlüsselten 16-Byte-Block zurück. Um längere
Daten zu verschlüsseln, kombinieren Sie es mit einem **Betriebsmodus** —
CTR für AEAD, CBC für Altbestände, ECB nur für seltene Spezialzwecke
(QUIC-Header-Schutz).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Feste Konstanten
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — Anzahl der Runden
    AES128_NK,                   // 4  — Schlüssellänge in u32-Wörtern
    AES128_RK_WORDS,             // 44 — Gesamtzahl der Rundenschlüssel-u32-Wörter

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Typisierte Schlüssel und Rundenschlüssel-Zustand
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Operationen
    aes128_encrypt_block,
    aes256_encrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Konzepte — Rundenschlüssel, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES verarbeitet jeden 16-Byte-Block durch:

1. Eine **initiale Schlüsseladdition** (XOR des Blocks mit Rundenschlüssel 0).
2. Eine Anzahl von **vollständigen Runden** (9 für AES-128, 13 für AES-256),
   jeweils bestehend aus:
   - **SubBytes** — Ersetzen jedes Bytes über die feste S-Box mit 256
     Einträgen.
   - **ShiftRows** — Rotieren der Byte-Positionen in der Zustandsmatrix.
   - **MixColumns** — Multiplizieren jeder Spalte mit einem festen Polynom
     in GF(2^8). Verteilt jedes Byte über eine Spalte.
   - **AddRoundKey** — XOR mit dem nächsten Rundenschlüssel.
3. Eine **Schlussrunde**, die der vollständigen Runde entspricht, jedoch ohne
   MixColumns.

Die Folge der Rundenschlüssel (44 `UInt32` für AES-128, 60 für AES-256)
wird einmalig aus dem Chiffrenschlüssel über `RoundKeys*.expand` expandiert.
Durch das Speichern muss `encrypt_block` die Ableitung nicht wiederholen —
es wird pro TLS-Handshake millionenfach aufgerufen.

### Kurzes Beispiel — einen Block verschlüsseln {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Appendix C.1 — der kanonische AES-128-Testvektor.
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

### Warum keine Entschlüsselungsfunktion? {#why-no-decrypt-function}

Aus gutem Grund. Die von dieser Bibliothek unterstützten AEAD-Modi (GCM)
sind **Counter-Modus-basiert** — sie benötigen niemals `aes_decrypt_block`,
da die Entschlüsselung denselben CTR-Schlüsselstrom per XOR mit dem
Chiffretext verknüpft. Jedes moderne AEAD funktioniert so;
AES-Entschlüsselungsrunden (InvSubBytes / InvShiftRows / InvMixColumns) sind
ein Relikt aus dem CBC-Modus, den wir nicht ausliefern.

Falls Sie AES-Entschlüsselung benötigen (für CBC-Altbestände), öffnen Sie ein
Issue — das ist eine Erweiterung von etwa 100 Zeilen, wir liefern sie aber
standardmäßig nicht aus, um Entwickler von CBC weg hin zu AEAD zu lenken.

### Warum kein AES-192? {#why-no-aes-192}

AES-192 bietet Sicherheit zwischen AES-128 und AES-256 auf Kosten einer
unhandlichen Schlüsselgröße (24 Byte), die in Hardware aufwendig und in
Protokollen selten ist. TLS 1.3 handelt kein AES-192 aus; QUIC ebenfalls
nicht; niemand fragt danach. Der Verzicht darauf hält die Audit-Fläche
kleiner.

### Algorithmus-Vertiefung — für Profis {#algorithm-deep-dive-for-professionals}

#### Schlüsselexpansion (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Für AES-128 (`Nk = 4`, `Nr = 10`, insgesamt `Nk × (Nr+1) = 44` u32-Wörter):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Für AES-256 (`Nk = 8`, `Nr = 14`, insgesamt `4 * 15 = 60` Wörter) führt die
Schleife zusätzlich `if i mod Nk == 4: temp = SubWord(temp)` aus, um der
Spezifikation zu entsprechen — dieses zusätzliche `SubWord` alle 4 Wörter
gleicht die längere Schlüsselplan-Berechnung aus.

Verums `RoundKeys*.expand` ist eine direkte Übersetzung.

#### Rundenfunktion (FIPS 197 §5.1) {#round-function-fips-197-5-1}

Verum kombiniert **SubBytes + ShiftRows** zu einem einzigen indizierten
S-Box-Lesezugriff (die verschobenen Positionen sind zum Zeitpunkt der
Code-Erzeugung bekannt, sodass wir direkt den richtigen Offset lesen).

**MixColumns** ist als Multiplikation mit dem Polynom
`{03}x^3 + {01}x^2 + {01}x + {02}` in GF(2^8) kodiert. Der Helfer `xtime`
implementiert die Multiplikation mit `{02}` (Linksverschiebung mit
bedingtem XOR des Reduktionspolynoms `{1b}`); `xtime(x) ^ x` ergibt
`{03}x`. Die vollständige Spaltentransformation benötigt daher nur XOR und
eine Handvoll `xtime`-Aufrufe pro Byte.

#### Körperarithmetik {#field-arithmetic}

Elemente von GF(2^8) werden als `Byte` (vorzeichenlos 8-Bit) dargestellt.
Das Reduktionspolynom für AES ist `x^8 + x^4 + x^3 + x + 1` (= 0x11b als
9-Bit-Wert, den `xtime` implizit anwendet). Die gesamte Arithmetik basiert
auf XOR, mit Ausnahme der bedingten Reduktion, die über die MSB-Maske
verzweigungsfrei ausgeführt wird.

### Seitenkanäle {#side-channels}

Verums Referenz-AES verwendet die Standard-S-Box mit 256 Bytes. **Diese ist
auf gemeinsam genutzter Hardware anfällig für Cache-Timing-Angriffe** — ein
Angreifer auf derselben physischen CPU kann beobachten, auf welche
S-Box-Cache-Lines pro Verschlüsselung zugegriffen wurde, und
Schlüsselbytes statistisch rekonstruieren.

Aktivieren Sie für die Produktion `@cfg(feature = "crypto-accel")` — dies
ersetzt `aes{128,256}_encrypt_block` und `RoundKeys*.expand` durch
Hardware-Primitive:

- **Intel AES-NI** — `aesenc`, `aesdec`, `aeskeygenassist`. Nativ
  konstant in der Laufzeit; Single-Cycle-Durchsatz auf modernen CPUs.
- **Intel VAES (AVX-512)** — paralleles 4-fach-AES; ~4× schneller als
  skalares AES-NI bei Massenoperationen.
- **ARMv8 AES Crypto Extensions** — `aese`, `aesd`, `aesmc`, `aesimc` —
  gleichwertige Garantien auf modernem Apple Silicon, Neoverse usw.

Alle diese Befehle laufen hardwarebedingt in konstanter Zeit. Die
Referenz bleibt als kanonische „goldene“ Implementierung erhalten, gegen die
beschleunigte Pfade mittels Property-Tests in
`vcs/specs/L1-core/security/run/` differenziell getestet werden.

### Leistung {#performance}

| Plattform | Referenz (reines Verum) | Beschleunigt |
|---|---|---|
| x86_64 Zen 4 + AES-NI | ~80 MiB/s | ~8 GiB/s |
| x86_64 Zen 4 + VAES-512 | ~80 MiB/s | ~20 GiB/s |
| ARMv8 Neoverse N1 + AES Ext | ~50 MiB/s | ~6 GiB/s |
| ARMv8 Apple M2 Ext | ~60 MiB/s | ~10 GiB/s |

Für Einzelblock-Operationen (QUIC-Header-Schutz, 8–12 Blöcke pro Paket)
reicht selbst die Referenz aus — der Overhead ist vernachlässigbar. Für
Massendaten (AEAD-Verschlüsselung im Megabyte-Bereich) ist der
beschleunigte Pfad auf Hot-Paths obligatorisch.

### Testvektoren — FIPS 197 Appendix C {#test-vectors-fips-197-appendix-c}

Stichproben bestehen bytegenau. Siehe `vcs/specs/L1-core/security/aes_gcm.vr`
für Oberflächentests und die KAT-gestützten Läufe in `run/`.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### Was ist ChaCha20? {#what-is-chacha20}

ChaCha20 ist eine Stromchiffre von Daniel J. Bernstein, standardisiert in
[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439). Hauptmerkmale:

- 256-Bit-Schlüssel, 96-Bit-Nonce (IETF-Variante), 32-Bit-Zähler.
- Erzeugt einen 64-Byte-Schlüsselstromblock pro `(key, counter, nonce)`.
- Verschlüsselung = Klartext XOR Schlüsselstrom. Entschlüsselung ist
  identisch.
- **Von Natur aus konstant in der Software-Laufzeit.** Keine Tabellen,
  keine datenabhängigen Verzweigungen. Nur ADD / XOR / ROT auf
  32-Bit-Wörtern.

Bevorzugte Wahl für:

- Plattformen ohne AES-Hardware (die meisten Mobilgeräte, einige
  Embedded-Systeme, ältere x86-CPUs).
- Situationen, in denen vorhersagbare konstante Laufzeit wichtig ist.
- Die TLS-1.3-Cipher-Suite `TLS_CHACHA20_POLY1305_SHA256`.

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

### Kurzes Beispiel — roher Schlüsselstrom {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Kurzes Beispiel — eine Nachricht verschlüsseln {#quick-example-encrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn encrypt(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let mut ct = List.with_capacity(pt.len());
    chacha20_xor(key, 1, nonce, pt, &mut ct);   // counter=1 gemäß RFC 8439
    ct
}

// Entschlüsselung ist identisch — XOR ist seine eigene Umkehrfunktion
let pt_again = encrypt(&key, &nonce, &ct);
```

### Startwert des Zählers {#counter-starting-value}

- Zähler **0** ist für die Ableitung des Einmal-Poly1305-Schlüssels in der
  ChaCha20-Poly1305-AEAD reserviert.
- Zähler **1** ist der Punkt, an dem die Nutzdatenverschlüsselung beginnt.

Wenn Sie rohes ChaCha20 außerhalb des AEAD verwenden, starten Sie bei
`counter=0`, wenn Sie den gesamten Schlüsselstrom benötigen; starten Sie bei
`counter=1`, wenn Sie für die Interoperabilität den RFC-8439-Konventionen
folgen.

### Algorithmus — für Profis {#algorithm-for-professionals}

#### Die Zustandsmatrix (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 arbeitet auf einer 4×4-Matrix aus `UInt32`:

```
row 0:  c   c   c   c       Konstanten "expand 32-byte k" in Little-Endian
row 1:  k0  k1  k2  k3      Schlüsselwörter 0..4
row 2:  k4  k5  k6  k7      Schlüsselwörter 4..8
row 3:  n0  n1  n2  n3      n0 = Zähler, n1..n3 = Nonce
```

#### Quarter-Round {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Eine Runde wendet die Quarter-Round an auf:

- Vier Spalten-Quartette: `(0,4,8,12)`, `(1,5,9,13)`, `(2,6,10,14)`,
  `(3,7,11,15)`.
- Vier Diagonal-Quartette: `(0,5,10,15)`, `(1,6,11,12)`, `(2,7,8,13)`,
  `(3,4,9,14)`.

Insgesamt 20 Runden (= 10 Spalten + 10 Diagonalen). Nach den Runden wird der
Ausgangszustand wieder addiert und im Little-Endian-Format serialisiert →
64 Byte.

#### Zähler- und Nonce-Fortschreibung {#counter-and-nonce-evolution}

Pro Block wird `counter` um 1 erhöht (mit Überlauf; eine Bereitstellung,
die mit derselben Nonce 2^32 Blöcke erreicht, verletzt das Protokoll). Die
Nonce bleibt für die gesamte Nachricht konstant.

### Leistung {#performance-1}

| Plattform | Referenz (reines Verum) | Beschleunigt |
|---|---|---|
| x86_64 AVX2 | ~300 MiB/s | ~2.5 GiB/s |
| x86_64 AVX-512 | ~300 MiB/s | ~5 GiB/s |
| ARMv8 NEON | ~250 MiB/s | ~2 GiB/s |

ChaCha20 lässt sich natürlich vektorisieren — 4 Spalten passen in
SIMD-Register und werden parallel verarbeitet. Die Ersetzung durch
`@cfg(feature = "crypto-accel")` bindet an die Standardimplementierungen
für SSE3 / AVX2 / AVX-512 / NEON.

### Seitenkanäle {#side-channels-1}

ChaCha20 ist in Software von Natur aus konstant in der Laufzeit — keine
Tabellenzugriffe, keine Verzweigungen über Geheimnisse. Die
Referenzimplementierung bewahrt dies. Es ist keine spezielle Hardware
erforderlich; selbst vektorisierte Varianten bleiben laufzeitkonstant.

### Testvektoren — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Dateilayout {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/cipher/aes.vr` | AES-128 + AES-256 Kern |
| `core/security/cipher/chacha20.vr` | ChaCha20-Block + XOR-Strom |

## Verwandte Module {#related-modules}

- [`core.security.aead.aes_gcm`](/de/docs/stdlib/security/aead#aes-gcm)
  — AES im GCM-Modus, mit Authentifizierung.
- [`core.security.aead.chacha20_poly1305`](/de/docs/stdlib/security/aead#chacha20-poly1305)
  — ChaCha20 kombiniert mit Poly1305.
- [`core.mac.poly1305`](/de/docs/stdlib/mac#poly1305)
  — der Einmal-Authentifikator, der im AEAD mit ChaCha20 kombiniert wird.

## Referenzen {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — ChaCha20-Spezifikation
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — das Standardwerk zum AES-Design.
