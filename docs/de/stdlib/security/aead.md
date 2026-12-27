---
sidebar_position: 6
title: "aead — AEAD-Chiffren (AES-GCM, ChaCha20-Poly1305)"
description: "Authentifizierte Verschlüsselung mit assoziierten Daten. AES-128/256-GCM und ChaCha20-Poly1305. Die von TLS 1.3 und QUIC verwendete AEAD-Schicht."
status: unverified
status_detail: "Ring 1.5 (Byte-Primitiv). Reine Verum-Implementierungen für AES-GCM und ChaCha20-Poly1305. Suiten bleiben im Konformitätsinventar unverifiziert; Known-Answer-Tests bestehen im Interpreter, während natives AOT die Absenkungsbeschränkungen gepackter Byte-Array-Felder teilt."
locale: "de"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/de/docs/stdlib/security/aead"
---

# `core.security.aead` — Authentifizierte Verschlüsselung {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — Authentifizierte Verschlüsselung mit assoziierten Daten in reinem Verum**

## Schnellstart {#quick-start}

Versiegeln und öffnen Sie eine Nachricht mit `chacha20_poly1305_seal` / `chacha20_poly1305_open` und stellen Sie sicher, dass eine Manipulation der assoziierten Daten (AAD) die Authentifizierung fehlschlagen lässt:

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

    // Eine Manipulation der AAD lässt die Authentifizierung sauber fehlschlagen
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## Was ist AEAD und warum ist es wichtig? {#what-is-aead-and-why-does-it-matter}

**AEAD** steht für **A**uthenticated **E**ncryption with
**A**ssociated **D**ata (authentifizierte Verschlüsselung mit assoziierten
Daten). Es ist das moderne, *nicht optionale* Verfahren zum Verschlüsseln von
Daten, die während der Übertragung manipuliert werden könnten.

Ein AEAD-Verfahren erledigt drei Dinge in einem Aufruf:

1. **Verschlüsselt** Klartext → Geheimtext (mithilfe eines gemeinsamen
   Schlüssels + einer eindeutigen Nonce).
2. **Authentifiziert** den Geheimtext — erzeugt einen kurzen Tag (16 Bytes),
   den der Empfänger überprüft.
3. **Authentifiziert assoziierte Daten (AAD)** — zusätzliche Bytes, die *nicht*
   verschlüsselt werden, aber durch den Tag *geschützt sind* (Paket-Header,
   Routing-Metadaten, …).

Wurden Geheimtext oder AAD auf dem Transportweg verändert, schlägt die
Entschlüsselung sauber mit dem Fehler `TagMismatch` fehl — der Klartext wird
niemals offengelegt. Dies verhindert ganze Klassen von Angriffen:

- **Bit-Flipping** im Geheimtext (klassischer CTR-Modus-Angriff).
- **Padding-Oracle**-Angriffe (klassischer CBC-Modus-Angriff).
- **Chosen-Ciphertext**-Angriffe im Allgemeinen.

TLS 1.3 (RFC 8446) schreibt AEAD vor. QUIC (RFC 9001) schreibt AEAD vor. Die
alten „Encrypt-then-MAC“-CBC-Cipher-Suites von TLS 1.2 sind veraltet, weil sie
ein nachträglich angeflanschtes AEAD darstellten, bei dem die MAC-Verifikation
in vielen Implementierungen subtil fehlerhaft umgesetzt wurde.

Wenn Sie Daten verschlüsseln, die gespeichert oder übertragen werden: Verwenden
Sie ein AEAD. Nicht rohes AES + rohes HMAC. Nicht CBC + HMAC-then-encrypt.
Immer AEAD.

## Zwei AEADs, eine API-Form {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                 AEAD-API (gleiche Form für beide)                │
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
   │  Reines Verum      │              │  Reines Verum (ARX)      │
   │  TLS/QUIC-Standard │              │  Zeitkonstante Software  │
   └────────────────────┘              └──────────────────────────┘
```

Beide AEADs bieten denselben Vertrag `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)` und liefern
`Result<(), GcmError>` für AES-GCM bzw. `Result<(), AeadError>` für
ChaCha20-Poly1305 zurück.

## Welches AEAD sollte ich verwenden? {#which-aead-should-i-use}

| Szenario | Empfehlung |
|---|---|
| Server mit AES-NI, Massenverschlüsselung | AES-128-GCM oder AES-256-GCM |
| Mobiler Client, akkuschonend | ChaCha20-Poly1305 |
| Embedded ohne AES-Beschleunigung | ChaCha20-Poly1305 |
| Langzeitsicherheit (50+ Jahre) erforderlich | AES-256-GCM |
| Speicherung ruhender Daten (Data at Rest) | eines von beiden — AES-256-GCM ist üblich |
| Interoperabilität mit TLS 1.3 | beim Handshake ausgehandelt |
| Interoperabilität mit QUIC | erbt TLS-1.3-Aushandlung |

Im Zweifel **folgen Sie den Empfehlungen der Protokollspezifikation**. Für neue
Entwürfe ohne Protokollvorgaben gilt: **AES-128-GCM auf Hosts mit AES-NI,
ChaCha20-Poly1305 auf Hosts ohne** — was TLS 1.3 in der Praxis genau so
aushandelt.

## Die drei eisernen Regeln — zweimal lesen {#the-three-hard-rules-read-twice}

1. **Verwenden Sie niemals eine Nonce mit demselben Schlüssel wieder.** Nicht
   ein einziges Mal. Nonce-Wiederverwendung bricht sowohl AES-GCM als auch
   ChaCha20-Poly1305 *katastrophal* — der Angreifer kann den
   Authentifizierungsschlüssel rekonstruieren und beliebige Nachrichten
   fälschen. Die Standardbibliothek stellt AES-GCM und ChaCha20-Poly1305
   bereit; Verfahren mit Nonce-Missbrauchsresistenz wie AES-GCM-SIV und
   XChaCha20-Poly1305 mit erweitertem Nonce werden derzeit nicht bereitgestellt.
   Für jedes ausgelieferte Verfahren müssen Nonces **pro (Schlüssel, Nachricht)
   eindeutig** sein.

2. **Kürzen Sie niemals den Tag.** Der vollständige 16-Byte-Tag ist die
   Authentifizierungsgarantie. Eine Kürzung auf 8 oder 12 Bytes schwächt die
   Fälschungsschranke dramatisch.

3. **Geben Sie niemals teilweisen Klartext aus einer fehlgeschlagenen Entschlüsselung preis.**
   Die Bibliothek erzwingt dies bereits: `decrypt` verifiziert den Tag
   *zuerst*, bevor irgendein Klartext ausgegeben wird. Wenn Sie die
   Low-Level-Primitive direkt aufrufen, müssen Sie diese Invariante wahren.

Dies sind keine Verum-spezifischen Eigenheiten — es sind universelle
AEAD-Regeln. Jeder sichere AEAD-Einsatz befolgt sie.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### Was ist AES-GCM? {#what-is-aes-gcm}

AES-GCM kombiniert AES im **Counter-Modus** (für Vertraulichkeit) mit
**GHASH** (einem Polynomial-Hash-MAC über GF(2^128)). Definiert in
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D).
Standardisiert in TLS ab Version 1.2 und verpflichtend in TLS 1.3.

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

// Aes256Gcm — identische Form; der Schlüssel ist &AesKey256 (32 Bytes)
```

### 12-Byte-IV — die TLS/QUIC-Konvention {#12-byte-iv-the-tls-quic-convention}

Unsere API akzeptiert **ausschließlich** 12-Byte-IVs. NIST SP 800-38D erlaubt
zwar auch IVs beliebiger Länge über eine interne Ableitung
`GHASH(IV || 0^s || len(IV))`, aber:

- 12-Byte-IVs nutzen die direkte Konstruktion `J_0 = IV || 0x00000001`
  (schneller, einfacher).
- Jedes moderne Protokoll (TLS 1.3, QUIC, GCM-SIV-Quellmaterial, IPsec ESP)
  standardisiert auf 12 Bytes.
- Nicht-standardisierte IV-Längen sind eine Missbrauchsfalle: Die
  Fallback-GHASH-Ableitung kostet einen zusätzlichen AES-ECB-Block und
  verkompliziert das Modell für Nonce-Eindeutigkeit.

Indem wir nur den 12-Byte-Pfad bereitstellen, erschweren wir versehentliche
Nonce-Wiederverwendung.

### Schnellbeispiel {#quick-example}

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

    // Versiegeln
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … ct + tag (und aad) über das Netz senden …

    // Öffnen
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 Bytes, aus Ihrem Key Store
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// identische encrypt/decrypt-API wie Aes128Gcm
```

### Algorithmus — für Profis {#algorithm-for-professionals}

#### Einrichtung {#setup}

```
H    = E_K(0^128)                    # "Hash-Unterschlüssel" — GHASH-Schlüssel
J_0  = IV || 0x00 0x00 0x00 0x01     # Anfangszähler (96-Bit-IV-Fall)
```

#### Verschlüsselung {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # Counter-Modus beginnend bei J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # der Authentifizierungs-Tag
```

- `GCTR_K(counter, plain)` verknüpft `plain` per XOR mit `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` ist der Polynomial-Hash in GF(2^128) mit Schlüssel H;
  Reduktionspolynom `x^128 + x^7 + x^2 + x + 1`.

#### Entschlüsselung {#decrypt}

Überprüfen Sie *zuerst* den Tag:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

Der Tag-Vergleich verwendet
[`constant_time_eq`](/de/docs/stdlib/subtle) — unerlässlich, um Timing-Angriffe
zu verhindern, die es einem Angreifer sonst ermöglichen würden, Tags Byte für
Byte zu fälschen.

### GHASH-Interna und Implementierung {#ghash-internals-and-implementation}

GHASH ist ein universeller Wegman-Carter-Hash in GF(2^128). Für jeden
16-Byte-Block wird dieser per XOR in den Akkumulator eingerechnet und der
Akkumulator anschließend mit `H` in GF(2^128) multipliziert. Das
Reduktionspolynom wird bitumgekehrt als `0xE1` im höchsten Byte eines
16-Byte-Blocks dargestellt — siehe `core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` ist eine **reine Verum-Implementierung** ohne
C-FFI-Shims und ohne separate Feature-Flags für Hardwarebeschleunigung.
Da die zugrunde liegende reine Verum-AES-Blockchiffre S-Box-Nachschlagetabellen
verwendet, bevorzugen Sie `ChaCha20Poly1305`, wenn eine zeitkonstante reine
Softwareausführung auf gemeinsam genutzter Hardware erforderlich ist.

Für Wire-Framing in einem einzigen Aufruf (`ciphertext || tag`) stellt das
Modul außerdem `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal` und
`aes256_gcm_open` bereit.

---


## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### Was ist das? {#what-is-it}

Die RFC-8439-AEAD-Konstruktion, die ChaCha20 mit Poly1305 kombiniert. Die
Eleganz dieses Entwurfs:

- **Poly1305 ist ein Einmal-MAC** — die Konstruktion leitet jedoch pro Nachricht
  einen frischen Poly1305-Schlüssel aus `ChaCha20(key, counter=0, nonce)` ab.
- Jedes eindeutige (Schlüssel, Nonce)-Paar erhält seinen eigenen unabhängigen
  Poly1305-Schlüssel. Einmal-Schlüsseldisziplin ist automatisch gewährleistet —
  Sie müssen nicht selbst daran denken.
- Daten werden mit `ChaCha20(key, counter=1..N, nonce)` verschlüsselt.
- Alles basiert in den zugrunde liegenden Primitiven ausschließlich auf ADD,
  XOR und Ganzzahlmultiplikation. **In Software von Natur aus zeitkonstant.**

Das macht es zum AEAD der Wahl für Mobilgeräte und Embedded-Systeme.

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

Nonce-Typ-Aliasing: `ChaChaNonce` aus `cipher/chacha20.vr` ist ebenfalls
`[Byte; 12]`, sodass es austauschbar mit dem `[Byte; 12]`-Typ der
AEAD-Parameter verwendet werden kann.

### Schnellbeispiel {#quick-example-1}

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

### Algorithmus — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# Einmal-Poly1305-Schlüssel aus dem ersten ChaCha20-Block ableiten.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Klartext ab counter=1 verschlüsseln.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# MAC-Eingabe aufbauen.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Tag berechnen.
tag = Poly1305(poly_key, mac_data)
```

Verifikation: `tag` aus dem empfangenen Geheimtext+AAD neu berechnen, mit
`constant_time_eq` gegen den übermittelten Tag prüfen und dann — und nur dann —
mit `ChaCha20_XOR` entschlüsseln.

### Implementierungshinweise {#implementation-notes}

`core.security.aead.chacha20_poly1305` läuft vollständig in reinem Verum auf
Basis von `core.security.cipher.chacha20` und `core.mac.poly1305`, ohne
Tabellennachschläge und ohne separate Feature-Flags für Hardwarebeschleunigung.
Für Framing von `ciphertext || tag` in einem einzigen Aufruf verwenden Sie
`chacha20_poly1305_seal` und `chacha20_poly1305_open`.

### Testvektoren — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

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

## Sicherheitsbetrachtungen — gemeinsam für beide AEADs {#security-considerations-shared-by-both-aeads}

### Nonce-Eindeutigkeit — Regel Nr. 1 {#nonce-uniqueness-the-1-rule}

Sowohl AES-GCM als auch ChaCha20-Poly1305 **brechen katastrophal**, wenn ein
(Schlüssel, Nonce)-Paar zwei verschiedene Nachrichten verschlüsselt:

- Ein Angreifer bildet das XOR der beiden Geheimtexte und erhält das XOR der
  beiden Klartexte — der klassische Bruch einer Stromchiffre.
- Schlimmer noch: Der Angreifer kann den Authentifizierungsschlüssel
  rekonstruieren und beliebige Nachrichten für dieses (Schlüssel, Nonce)-Paar
  fälschen.

Strategien zur Sicherstellung der Eindeutigkeit:

1. **Zählerbasierte Nonces** — führen Sie einen 64-Bit-Zähler pro Schlüssel
   und serialisieren Sie ihn in die unteren 8 Bytes der 12-Byte-Nonce. Die
   häufigste Konstruktion in TLS / QUIC.
2. **Zufällige 96-Bit-Nonces** — ~2^48 Nonces vor einer Kollision gemäß
   Geburtstagsschranke. Akzeptabel für einige Milliarden Nachrichten pro
   Schlüssel.
3. **XOR mit einer Sequenznummer** — TLS 1.3 verknüpft seine
   Record-Sequenznummer per XOR mit einem festen statischen IV pro Schlüssel.
   Dies ist deterministisch und stellt dennoch Eindeutigkeit sicher, solange
   die Sequenznummer nicht überläuft.

Verums API erzwingt die Nonce-Eindeutigkeit **nicht** — dies liegt in der
Verantwortung des Aufrufers. Wenn Sie unsicher sind, schlagen Sie nach, wie
Ihr Zielprotokoll dies handhabt.

### Grenzen der Nachrichtenlänge {#message-length-limits}

- **AES-GCM**: max. `2^36 - 32 = ~64 GiB` pro Nachricht. Die Grenze ergibt
  sich aus dem 32-Bit-Zähler + der 128-Bit-Blockgröße. Rotieren Sie Schlüssel,
  bevor Sie sich dieser Grenze nähern.
- **ChaCha20-Poly1305**: max. `2^38 - 64 = 274_877_906_880` Bytes (~256 GiB) pro Nachricht (`(2^32 - 1) × 64`, da Zähler `0` den Einmal-Poly1305-Schlüssel ableitet).

In der Praxis rotiert TLS 1.3 Schlüssel *weit* unterhalb dieser Grenzen
(alle 2^24 ≈ 16 Mio. Records).

### Tag-Fälschung {#tag-forgery}

Beide AEADs besitzen 128-Bit-Tags. Eine Fälschung erfordert im Durchschnitt
2^128 Versuche — rechnerisch undurchführbar. Kürzen Sie nicht.

### Semantik authentifizierter assoziierter Daten (AAD) {#authenticated-associated-data-aad-semantics}

- AAD werden authentifiziert, aber **nicht verschlüsselt**. Sie werden im
  Klartext übertragen.
- Typische Verwendung: Protokoll-Header (TLS-Record-Typ, QUIC-Paketnummer,
  Routing-Metadaten).
- AAD + Klartext sind kryptografisch aneinander gebunden. Wird eines von beiden
  ohne den Schlüssel verändert → `TagMismatch`.

Legen Sie KEINE Geheimnisse in AAD ab. Es ist Klartext.

### Wann ChaCha20-Poly1305 etwas sicherer ist {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 hat einen architektonischen Vorteil gegenüber AES-GCM: Es
benötigt KEINE zeitkonstante AES-Implementierung (die in Software schwer
umzusetzen ist). Auf Plattformen ohne AES-NI wird das Referenz-AES zum
Cache-Timing-anfälligen Pfad; ChaCha20 ist von Natur aus timing-sicher.

Aus diesem Grund empfiehlt AWS ChaCha20-Poly1305 für clientseitige
Verschlüsselung auf Mobilgeräten, und Google hat es für QUIC unter Android
klar bevorzugt.

---

## Dateilayout {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305-AEAD |

## Verwandte Module {#related-modules}

- [`core.security.cipher.aes`](/de/docs/stdlib/security/cipher#aes) — die zugrunde liegende Blockchiffre.
- [`core.security.cipher.chacha20`](/de/docs/stdlib/security/cipher#chacha20) — die zugrunde liegende Stromchiffre.
- [`core.mac.poly1305`](/de/docs/stdlib/mac#poly1305) — der Einmal-MAC innerhalb von ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/de/docs/stdlib/subtle) — zeitkonstante Tag-Verifikation.
- [`core.security.kdf.hkdf`](/de/docs/stdlib/security/kdf) — typischerweise zur Ableitung des AEAD-Schlüssels aus einem gemeinsamen Geheimnis verwendet.

## Referenzen {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — die AEAD-Schnittstelle
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — ChaCha20-Poly1305-TLS-Cipher-Suite
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — TLS-1.3-AEAD-Nutzung
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC-Paketschutz
- Rogaway, „Authenticated encryption and the GCM security proof“ (2004)
