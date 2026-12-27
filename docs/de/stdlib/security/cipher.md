---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: "Blockchiffre- (AES) und Stromchiffre-Primitive (ChaCha20). Werden intern von den AEAD-Konstruktionen verwendet; direkter Einsatz ist selten erforderlich."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Reine Verum-Implementierungen von AES-128/256 und ChaCha20. Konformitätssuiten sind im Inventar weiterhin unverifiziert; Einzelblock-AES-Vektoren gemäß FIPS 197 bestehen im Interpreter und unter AOT, und ChaCha20 besteht im Interpreter."
locale: "de"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/de/docs/stdlib/security/cipher"
---

# `core.security.cipher` — symmetrische Chiffren {#core-security-cipher-symmetric-ciphers}

**Ring 1.5 (`byte-primitive`) — AES-128/256-Blockchiffre und ChaCha20-Stromchiffre in reinem Verum**

## Schnellstart {#quick-start}

Verschlüsseln und entschlüsseln Sie einen einzelnen 16-Byte-Block anhand des Testvektors aus NIST FIPS 197 Anhang B (für Anwendungsdaten sollten Sie [`core.security.aead`](/de/docs/stdlib/security/aead) bevorzugen):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // Schlüssel und Klartextblock aus NIST FIPS 197 Anhang B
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
    // Der Geheimtext gemäß FIPS 197 Anhang B beginnt mit 0x39, 0x25, 0x84, 0x1d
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

## Zwei Chiffren, beide über AEAD genutzt {#two-ciphers-both-used-through-aead}

Verum liefert zwei symmetrische Chiffren aus jeweils einer anderen *Familie*:

- **AES** — eine *Blockchiffre*. Verschlüsselt oder entschlüsselt jeweils einen
  Block fester Größe (16 Byte). Blockchiffren werden erst zu brauchbaren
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
   verwendet der **Header-Schutz** von QUIC Einzelblock-AES (ohne Modus), um
   Paketnummern zu maskieren. Das baut direkt auf `aes.vr` auf und umgeht
   die AEAD-Schicht.
3. Selten benötigt eine Anwendung eine eigene Schlüsselstrom-XOR-Nutzung
   (z. B. benutzerdefinierte strombasierte Protokolle).

Wenn Sie Anwendungsdaten verschlüsseln möchten, **überspringen Sie diese
Seite und verwenden Sie [`aead`](/de/docs/stdlib/security/aead).**

## Welche Chiffre darunter? {#which-cipher-underneath}

Die Wahl zeigt sich hauptsächlich in der AEAD-Schicht:

| AEAD | Zugrundeliegende Chiffre | Konstantzeit-Verhalten in Software |
|---|---|---|
| AES-128-GCM | AES-128 | Tabellenbasierte Referenz in reinem Verum (siehe [Seitenkanäle](#side-channels)) |
| AES-256-GCM | AES-256 | Tabellenbasierte Referenz in reinem Verum (256-Bit-Schlüssel) |
| ChaCha20-Poly1305 | ChaCha20 | Von Natur aus laufzeitkonstant in reiner Software (nur ARX, keine Tabellenzugriffe) |

Auswahlhinweise:

- Bevorzugen Sie **ChaCha20-Poly1305**, wenn Sie vorhersagbares
  Konstantzeit-Verhalten in reiner Software benötigen oder auf heterogener
  Hardware deployen.
- Verwenden Sie **AES-128-GCM** oder **AES-256-GCM**, wenn die
  Protokollkompatibilität AES-GCM verlangt (z. B. TLS-1.3- / QUIC-Suites)
  oder eine 256-Bit-Schlüsselmarge vorgeschrieben ist.

---

## AES — `core.security.cipher.aes` {#aes}

### Was ist AES? {#what-is-aes}

AES (Advanced Encryption Standard) ist die weltweit am weitesten
verbreitete symmetrische Chiffre. NIST FIPS 197, 2001. Blockgröße 128 Bit,
Schlüssellängen 128/192/256 Bit. Verum unterstützt 128 und 256 — AES-192
wird bewusst weggelassen, da kein modernes Protokoll es aushandelt.

AES allein ist kein Verschlüsselungsverfahren — es ist eine pseudozufällige
Permutation (PRP). Sie übergeben ihm einen 16-Byte-Block + einen Schlüssel,
und es liefert einen transformierten 16-Byte-Block zurück. Um längere
Daten zu verschlüsseln, kombinieren Sie es mit einem **Betriebsmodus** —
CTR/GCM für AEAD, CBC für Altbestände, Einzelblock-ECB nur für seltene
Spezialzwecke (QUIC-Header-Schutz).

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
wird einmalig aus dem Chiffrenschlüssel über `RoundKeys128.expand` oder
`RoundKeys256.expand` expandiert. Durch das Speichern können
Blockoperationen auf eine erneute Ableitung bei jedem Block verzichten.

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

### Einzelblock-Entschlüsselung (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` und `aes256_decrypt_block` implementieren die inverse
Chiffre nach FIPS 197 §5.3 (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` →
`InvMixColumns`) und durchlaufen **denselben** expandierten
`RoundKeys128`- / `RoundKeys256`-Schlüsselplan in umgekehrter
Rundenreihenfolge, sodass Aufrufer keinen separaten Entschlüsselungs-Schlüsselplan
benötigen.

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

Moderne AEAD-Modi wie AES-GCM basieren auf dem Counter-Modus und rufen sowohl
für die Verschlüsselung als auch für die Entschlüsselung ausschließlich
`aes128_encrypt_block` / `aes256_encrypt_block` auf. Die inversen
Blockfunktionen sind für Aufrufer vorgesehen, die mit Blockmodus-Protokollen
interoperieren; für Anwendungsdaten bevorzugen Sie stets
[`core.security.aead`](/de/docs/stdlib/security/aead).

### Warum kein AES-192? {#why-no-aes-192}

AES-192 bietet Sicherheit zwischen AES-128 und AES-256 auf Kosten einer
unhandlichen Schlüsselgröße (24 Byte), die in Protokollen selten vorkommt.
TLS 1.3 handelt kein AES-192 aus, und QUIC handelt es ebenfalls nicht aus.
Der Verzicht darauf hält die Audit-Fläche kleiner.

### Algorithmus-Vertiefung — für Profis {#algorithm-deep-dive-for-professionals}

#### Schlüsselexpansion (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Für AES-128 (Nk = 4, Nr = 10, insgesamt `Nk × (Nr+1) = 44` u32-Wörter):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Für AES-256 (Nk = 8, Nr = 14, insgesamt `4 * 15 = 60` Wörter) führt die
Schleife zusätzlich `if i mod Nk == 4: temp = SubWord(temp)` aus, um der
Spezifikation zu entsprechen — dieses zusätzliche SubWord alle 4 Wörter
gleicht den längeren Schlüsselplan aus.

Verums `RoundKeys128.expand` und `RoundKeys256.expand` sind direkte
Übersetzungen.

#### Rundenfunktion (FIPS 197 §5.1 & §5.3) {#round-function-fips-197-5-1-5-3}

Die Vorwärtsrunde liest die 16 Zustandsbytes durch die 256-Byte-Vorwärts-S-Box
(`SBOX`), bildet die ShiftRows-Spaltenindizes direkt ab, wendet MixColumns an
und verknüpft den Rundenschlüssel per XOR.

**MixColumns** multipliziert jede Spalte mit `{03}x^3 + {01}x^2 + {01}x + {02}`
in GF(2^8). Der Helfer `xtime` implementiert die Multiplikation mit `{02}`
(Linksverschiebung mit Reduktionspolynom `{1b}`); `xtime(x) ^ x` ergibt
`{03}x`. Die inverse Runde verwendet `INV_SBOX` und setzt `xtime` zusammen, um
die GF(2^8)-Multiplikatoren `{09}`, `{0b}`, `{0d}`, `{0e}` für `InvMixColumns`
zu bilden.

#### Körperarithmetik {#field-arithmetic}

Elemente von GF(2^8) werden als `Byte` (vorzeichenlos 8-Bit) dargestellt. Das
Reduktionspolynom für AES ist `x^8 + x^4 + x^3 + x + 1` (= `0x11b` als
9-Bit-Wert). `xtime` verschiebt um 1 nach links, maskiert auf 8 Bit, prüft das
höchstwertige Bit (`b & 0x80`) und verknüpft bei gesetztem Bit bedingt per XOR
mit `0x1B`.

### Seitenkanäle {#side-channels}

`core/security/cipher/aes.vr` liefert die Referenzimplementierung in reinem
Verum mit 256-Byte-Lookup-Tabellen (`SBOX` und `INV_SBOX`) sowie einer
datenabhängigen Verzweigung in `xtime`. **Tabellenzugriffe in eine
256-Byte-S-Box sind auf gemeinsam genutzter Hardware anfällig für
Cache-Timing-Angriffe** — ein Angreifer auf derselben physischen CPU kann
Cache-Line-Zugriffe beobachten und Schlüsselbytes statistisch rekonstruieren.
Eine Ersetzung durch Hardware-AES-NI oder ARMv8 Crypto Extensions ist nicht
Teil des reinen Verum-Referenzmoduls.

Wenn konstante Software-Laufzeit auf gemeinsam genutzter oder nicht
vertrauenswürdiger Hardware ohne Hardware-AES-Instruktionen erforderlich ist,
bevorzugen Sie **ChaCha20** (über
[`core.security.aead.chacha20_poly1305`](/de/docs/stdlib/security/aead#chacha20-poly1305)),
das ausschließlich laufzeitkonstante ARX-Operationen verwendet.

### Testvektoren — FIPS 197 Appendix C {#test-vectors-fips-197-appendix-c}

Einzelblock-Verschlüsselungs- und Entschlüsselungs-Roundtrip-Vektoren für
AES-128 (FIPS 197 Appendix C.1) und AES-256 (Appendix C.3) stimmen sowohl im
Interpreter als auch bei AOT-Ausführung mit den veröffentlichten FIPS-197-Ausgaben
überein.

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

- Plattformen ohne AES-Hardware (Mobilgeräte, Embedded, ältere CPUs).
- Situationen, in denen vorhersagbare konstante Software-Laufzeit zählt.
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

### Kurzes Beispiel — eine Nachricht verschlüsseln und entschlüsseln {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 gemäß RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // Entschlüsselung ist identisch — XOR ist seine eigene Umkehrfunktion
    xor_stream(key, nonce, ct.as_slice())
}
```

### Startwert des Zählers {#counter-starting-value}

- Zähler **0** ist für die Ableitung des Einmal-Poly1305-Schlüssels in der
  ChaCha20-Poly1305-AEAD reserviert.
- Zähler **1** ist der Punkt, an dem die Nutzdatenverschlüsselung beginnt.

Wenn Sie rohes ChaCha20 außerhalb des AEAD verwenden, starten Sie bei
`counter = 0`, wenn Sie den gesamten Schlüsselstrom benötigen; starten Sie bei
`counter = 1`, wenn Sie für die Interoperabilität den RFC-8439-Konventionen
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

Eine Doppelrunde wendet die Quarter-Round an auf:

- Vier Spalten-Quartette: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Vier Diagonal-Quartette: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Insgesamt 20 Runden (= 10 Spalten + 10 Diagonalen). Nach den Runden wird der
Ausgangszustand wieder addiert (32-Bit-Addition mit Überlauf) und im
Little-Endian-Format serialisiert → 64 Byte.

#### Zähler- und Nonce-Fortschreibung {#counter-and-nonce-evolution}

Pro Block wird `counter` um 1 erhöht (mit Überlauf; Aufrufer wie TLS und QUIC
erzwingen das Maximum von 2^32 × 64 Byte Klartext pro Nonce, sodass ein Zähler
unter demselben Schlüssel/Nonce-Paar niemals überläuft). Die Nonce bleibt für
die gesamte Nachricht konstant.

### ChaCha20-Seitenkanalprofil {#chacha20-side-channel-profile}

ChaCha20 ist in Software nativ konstant in der Laufzeit — keine
Tabellenzugriffe, keine Verzweigungen über Geheimnisse.
`core/security/cipher/chacha20.vr` implementiert die Runden ausschließlich mit
32-Bit-Addition mit Überlauf, XOR und Bitrotation und bewahrt so eine
konstante Laufzeit in reinem Verum ohne spezielle Hardware.

### Testvektoren — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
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
| `core/security/cipher/aes.vr` | AES-128- + AES-256-Kern für Blockverschlüsselung und -entschlüsselung |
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
