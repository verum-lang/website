---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: "Schlüsselbasierte Message Authentication Codes — HMAC-SHA-2-Familie und der Einmal-Authentifikator Poly1305."
locale: "de"
canonicalId: "stdlib/mac"
canonicalSha256: "192120d0b561beed"
slug: "/de/docs/stdlib/mac"
---

# `core.mac` — Message Authentication Codes (schlüsselbasiert) {#core-mac-message-authentication-codes-keyed}

## Was ist ein MAC und wozu brauchen wir ihn? {#what-is-a-mac-and-why-do-we-need-one}

Ein **Message Authentication Code** (MAC) ist ein Tag fester Größe,
der berechnet wird aus:

- einer **Nachricht** (beliebige Bytes) und
- einem **geheimen Schlüssel** (geteilt zwischen Sender und Empfänger).

Das Tag beweist jedem, der denselben Schlüssel besitzt, zwei Dinge:

1. **Authentizität** — die Nachricht stammt tatsächlich von jemandem mit dem Schlüssel.
2. **Integrität** — die Nachricht wurde bei der Übertragung nicht verändert.

Ohne einen MAC kann ein Angreifer, der Bytes auf der Leitung verändern kann,
Nachrichten fälschen oder manipulieren. TLS, QUIC, HTTP-Cookies, API-Tokens,
Software-Updates — alle stützen sich im Kern auf MACs.

### MAC vs. Hash vs. Signatur {#mac-vs-hash-vs-signature}

Einsteiger verwechseln diese Konzepte oft. Der Unterschied ist entscheidend:

| Verfahren | Geheimnis? | Öffentlicher Prüfer? | Verwendung |
|---|---|---|---|
| Hash (SHA-256) | ❌ Kein Schlüssel | Jeder kann berechnen | Prüfsummen, Dateiidentität |
| MAC (HMAC) | ✅ Geteiltes Geheimnis | Nur Schlüsselinhaber | TLS-Record-Integrität, Cookies |
| Signatur (Ed25519) | ✅ Privater Schlüssel (Unterzeichner), öffentlicher Schlüssel (Prüfer) | Jeder mit öffentlichem Schlüssel | Zertifikatssignaturen, Software-Signierung |

Verwenden Sie einen MAC, wenn **beide** Seiten ein Geheimnis teilen. Verwenden Sie eine Signatur, wenn
**nur der Unterzeichner** Tags erzeugen können soll.

### Zwei enthaltene MACs {#two-macs-ship-here}

Die Standardbibliothek von Verum liefert zwei MACs mit, die jeweils für einen anderen Zweck optimal sind:

- **[HMAC](#hmac)** — der universelle schlüsselbasierte Hash. Baut auf
  SHA-2 auf. Funktioniert mit jeder Schlüsselgröße und jeder Nachrichtengröße. Wird für
  TLS-1.3-HKDF, JWT HS256/384/512, Cookie-Signierung und praktisch alles Weitere verwendet.
- **[Poly1305](#poly1305)** — ein **Einmal**-Authentifikator.
  Extrem schnell, aber der Schlüssel darf **genau einmal** verwendet werden. Kombinieren Sie ihn
  mit einer Stromchiffre (ChaCha20), um ein vollständiges AEAD zu erhalten. Wird
  innerhalb von `chacha20_poly1305` verwendet.

Wenn Sie unsicher sind, welchen Sie wählen sollen: Verwenden Sie **HMAC-SHA-256**. Das ist in
95 % der Fälle die richtige Antwort.

---

## HMAC {#hmac}

### Schlüssel über mehrere Nachrichten wiederverwenden {#reuse-a-key-across-messages}

Importieren Sie `core.mac.hmac.PreparedHmacSha256`, wenn mehrere Nachrichten denselben
Schlüssel verwenden. `PreparedHmacSha256.new(key)` nimmt das innere und äußere Schlüssel-Padding einmalig auf.
Jeder Aufruf von `mac(data)` entleiht diesen Zustand und gibt ein frisches 32-Byte-Tag zurück.
Behandeln Sie den vorbereiteten Zustand als geheimes Schlüsselmaterial. PBKDF2-HMAC-SHA-256 nutzt
diese Operation für aufeinanderfolgende Runden.

Der VBC-Known-Answer-Test prüft Tags für verschiedene Nachrichten unter einem Schlüssel,
einen Schlüssel länger als der SHA-256-Block und ein mehrblockiges PBKDF2-Ergebnis.
Die native Ausführung erfordert eine gesonderte Validierung für ihre Array-Behandlung.
[Verum Known-Answer-Programm](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Native Array-Speicherung](/de/docs/architecture/codegen#storage-of-array-call-results).

### Was ist HMAC? {#what-is-hmac}

HMAC, definiert in [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
ist eine Konstruktion, die jede Hashfunktion (SHA-256, SHA-384,
SHA-512, ...) in einen MAC verwandelt. Es ist der De-facto-Industriestandard zur
Authentifizierung von Nachrichten mit einem geteilten Schlüssel.

Der Algorithmus (für die Intuition):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

wobei `H` der zugrunde liegende Hash ist. Das doppelte Hashing mit unterschiedlichem
XOR-Padding wehrt Length-Extension-Angriffe ab, die eine naive Konstruktion
`H(key || message)` sonst brechen würden.

### API {#api}

`core.mac` von Verum bietet drei Streaming-HMAC-Typen (einen
pro SHA-2-Variante) sowie drei One-Shot-Hilfsfunktionen:

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### Streaming — für große Nachrichten {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize gibt [Byte; 48] zurück
// HmacSha512 — finalize gibt [Byte; 64] zurück
```

#### One-Shot — komfortabel für kleine Nachrichten {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Schnellstart — ein Cookie signieren {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// aus Secrets geladen, NICHT fest einprogrammiert
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec` gehört nicht zum Verum-Vokabular
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ constant_time_eq, NICHT `==`. Siehe Abschnitt „Sicherheitsüberlegungen“ unten.
    constant_time_eq(&expected, tag)
}
```

### Streaming — für große Nachrichten {#streaming-for-large-messages-1}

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

### Welche HMAC-Variante? {#which-hmac-variant}

| Sie implementieren... | Verwenden Sie |
|---|---|
| TLS 1.3 AES-128-GCM-SHA256 Handshake | HMAC-SHA-256 |
| TLS 1.3 AES-256-GCM-SHA384 Handshake | HMAC-SHA-384 |
| JWT mit HS256 | HMAC-SHA-256 |
| JWT mit HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Generisches API-Token | HMAC-SHA-256 (kürzestes noch ausreichendes Tag) |
| Eigenes Protokoll, Zukunftssicherheit | HMAC-SHA-512 (langfristige Sicherheitsreserve) |

### Algorithmus — für Profis {#algorithm-for-professionals}

RFC 2104 §2. Gegeben Blockgröße `B` (hashabhängig: 64 für SHA-256,
128 für SHA-384/512) und Ausgabegröße `L`:

```
1. If len(key) > B:   key' = H(key)         # Schlüssel vorab hashen
   else if len(key) < B:  key' = key || 0x00...0   # mit Nullen auf B auffüllen
   else:                 key' = key

2. ipad = 0x36...0x36 (B Bytes)
   opad = 0x5C...0x5C (B Bytes)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

Verums `HmacSha256.new` berechnet `(key' XOR ipad)` vorab und
initialisiert den inneren Hashzustand bereits bei der Konstruktion, sodass `update`-Aufrufe
direkt in die innere Kompression speisen — null Mehraufwand
pro Byte gegenüber einfachem SHA-256.

### Testvektoren — RFC 4231 {#test-vectors-rfc-4231}

Alle drei Varianten bestehen jeden Testvektor in
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Stichprobe:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Sicherheitsüberlegungen {#security-considerations}

- **Vergleich in konstanter Zeit zwingend erforderlich.** Der Vergleich von Tags mit `==`
  öffnet einen Timing-Seitenkanal — ein Angreifer kann das Tag
  Byte für Byte durch Messung der Antwortzeit ermitteln. Verwenden Sie immer
  [`constant_time_eq`](/de/docs/stdlib/subtle).

- **Schlüssellänge.** RFC 2104 empfiehlt Schlüssel ≥ L (Ausgabegröße) Bytes.
  Kürzere Schlüssel funktionieren, verringern jedoch den Brute-Force-Abstand. Schlüssel länger als
  B (Blockgröße) werden vorab auf L Bytes gehasht.

- **HMAC vs. `hash(key || msg)`.** Letzteres ist bei
  Merkle-Damgård-Hashes (SHA-2) wegen Length-Extension gebrochen.
  Basteln Sie niemals einen eigenen MAC. Verwenden Sie HMAC.

- **Konstantzeit-Hash darunter.** Alle drei SHA-2-Varianten sind
  nativ in konstanter Zeit implementiert (verzweigungsfrei über Eingabebytes). Dadurch erbt HMAC
  diese Eigenschaft.

- **Algorithmus-Agilität.** Nachgelagerte Protokolle (TLS 1.3, JWT usw.)
  handeln die HMAC-Variante zur Laufzeit aus. Ihr Code sollte
  die jeweils zur ausgehandelten Cipher-Suite passende Variante akzeptieren.

### Häufige Fehler {#common-mistakes}

1. **HMAC auf nicht vertrauenswürdigen Daten verwenden, ohne zuerst zu verifizieren.** Wenn der
   Payload-Parser bei fehlerhaften Eingaben abstürzt, wird die Tag-Prüfung nie
   ausgeführt. Immer: Länge parsen → Tag verifizieren → Body parsen.

2. **Wiederverwendung eines Schlüssels über Protokolle hinweg.** HMAC-Schlüssel sollten
   *domänensepariert* sein: ein Schlüssel pro Protokoll, bei Bedarf über HKDF aus einem
   Hauptschlüssel abgeleitet.

3. **Kürzen des Tags.** Einige Protokolle kürzen HMAC-SHA-256 auf
   16 Bytes („HMAC-SHA-256-128“). Dies senkt das Sicherheitsniveau
   von 128 Bit auf 64 Bit (Geburtstags-Schranke). Kürzen Sie nicht, es sei denn,
   eine Spezifikation verlangt es ausdrücklich (TLS 1.3 oder JWT JWS ist in Ordnung; Ihr
   Ad-hoc-Protokoll nicht).

---

## Poly1305 {#poly1305}

### Was ist Poly1305? {#what-is-poly1305}

Poly1305, definiert in [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
ist ein **Wegman-Carter-Einmal-Authentifikator**. Er erzeugt ein 16-Byte-Tag
aus einem 32-Byte-Schlüssel und einer Nachricht beliebiger Länge und ist:

- **Sehr schnell** — in Software ~10× schneller als HMAC-SHA-256.
- **Einmalig** — der Schlüssel darf **genau einmal** verwendet werden. Jemals. Die Wiederverwendung
  eines Schlüssels ermöglicht es einem Angreifer, ihn aus zwei Tags wiederherzustellen.

Die „Einmal“-Einschränkung klingt beängstigend, ist aber leicht einzuhalten: Kombinieren Sie
Poly1305 mit einer Stromchiffre, die für jede Nachricht aus einem
(Schlüssel, Nonce)-Paar einen frischen Schlüssel ableitet. Genau das tut
ChaCha20-Poly1305 AEAD — der Poly1305-Schlüssel besteht aus den ersten 32
Bytes von `ChaCha20(key, counter=0, nonce)`.

### Wann sollte Poly1305 direkt verwendet werden? {#when-to-use-poly1305-directly}

Praktisch nie. Verwenden Sie stattdessen das [`chacha20_poly1305`
AEAD](/de/docs/stdlib/security/aead) — es übernimmt die
nachrichtenweise Schlüsselableitung für Sie und kombiniert Authentifizierung mit
Verschlüsselung.

Der Typ `Poly1305` ist öffentlich zugänglich, weil:

- Sie möglicherweise ein **eigenes AEAD** implementieren, das Poly1305
  anders einsetzt (z. B. als innere Schicht eines verschachtelten Authentifizierungsschemas
  oder als Variante für akademische Forschung).
- Sie möglicherweise ein Protokoll integrieren (z. B. die Felder `mac1` /
  `mac2` von Wireguard), das Poly1305 direkt mit einem transienten Schlüssel nutzt.

Trifft nichts davon zu: Greifen Sie zu `chacha20_poly1305` oder HMAC.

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

// One-Shot
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Kurzes Beispiel {#quick-example}

```verum
// ⚠ Verwenden Sie NIEMALS denselben Schlüssel zweimal mit Poly1305!
// Reale Verwendung: `poly_key` über ChaCha20(master_key, counter=0, nonce) ableiten.
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... Empfänger berechnet dasselbe Tag neu und vergleicht mit constant_time_eq ...
```

### Algorithmus — für Profis {#algorithm-for-professionals-1}

RFC 8439 §2.5. Arbeitet im Primkörper GF(2^130 − 5):

```
1. 32-Byte-Schlüssel in r (untere 16 B) und s (obere 16 B) aufteilen.
2. r clampen: oberste 4 Bits der Bytes 3,7,11,15 und unterste 2 Bits von 4,8,12 löschen.
3. Akkumulator a = 0.
4. Für jeden 16-Byte-Block m der Eingabe (letzter Block mit Nullen aufgefüllt, mit
   angehängtem 0x01 nach dem letzten Inhaltsbyte):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (Little-Endian serialisieren)
```

Der Term `2^128` in Schritt 4 ist das implizite „1“-Bit, das jedem
vollen Block angehängt wird; kurze Abschlussblöcke erhalten das Bit explizit innerhalb
des aufgefüllten Blocks.

Verums Referenzimplementierung speichert `a` als fünf 26-Bit-Limbs in `UInt32`, führt
die Multiplikation mit schulbuchmäßiger Lazy-Reduktion in `UInt64`-Zwischenwerte
aus und propagiert den Übertrag einmal pro Block. Die abschließende
Reduktion verwendet eine konstante bedingte Subtraktion über eine Carry-Maske
(keine geheimnisabhängigen Verzweigungen).

`@cfg(feature = "crypto-accel")` ersetzt die innere Multiplikation durch
AVX2-/NEON-vektorisierte Varianten mit Lazy-Reduktion — typischer
Durchsatz 2–4 GiB/s gegenüber ~100 MiB/s in der Referenzimplementierung.

### Begründung für das Clamping {#clamping-rationale}

Das Clamping von `r` (Maskieren bestimmter Bits auf 0) macht Poly1305
informationstheoretisch einmalsicher. Das Clamping stellt sicher, dass
die Verteilung von `r * (a + m + 2^128) mod p` über gleichförmig
zufälliges geclamptes `r` nahezu gleichförmig ist — die Standard-Schranke
für universelles Hashing nach Wegman-Carter greift.

Das Überspringen oder Verändern des Clampings **zerstört das Sicherheitsargument**.
`Poly1305.new` clampt automatisch — umgehen Sie dies nicht.

### Sicherheitsüberlegungen {#security-considerations-1}

- **Einmalschlüssel, ohne Ausnahme.** Die Wiederverwendung desselben `(r, s)` mit
  zwei verschiedenen Nachrichten ermöglicht es einem Angreifer, `r` wiederherzustellen und
  beliebige Tags zu fälschen. Die AEAD-Konstruktion existiert genau deshalb, um
  dies zu verhindern, indem pro Nonce ein frischer Schlüssel abgeleitet wird.

- **Tag-Länge beträgt 16 Bytes.** Nicht kürzen. Das 128-Bit-Tag ist die
  Standardausgabe von Poly1305; kürzere Tags senken die Sicherheit unter den
  akzeptablen Schwellenwert.

- **Verifikation in konstanter Zeit.** Dieselbe Regel wie bei HMAC — vergleichen Sie Tags
  mit [`constant_time_eq`](/de/docs/stdlib/subtle), nicht mit `==`.

- **Poly1305 ist kein Hash.** Der `(r, s)`-Schlüssel ist integraler Bestandteil der
  Sicherheit; ein ungeschlüsseltes Poly1305 hat keine Bedeutung.

### Testvektoren — RFC 8439 {#test-vectors-rfc-8439}

Stichprobe (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = already embedded in the test; full 32-byte key:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Dateilayout {#file-layout}

| Datei | Aufgabe |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Verwandte Module {#related-modules}

- [`core.hash.crypto`](/de/docs/stdlib/hash) — das SHA-2-Primitiv,
  auf dem HMAC aufbaut.
- [`core.security.kdf.hkdf`](/de/docs/stdlib/security/kdf) — verwendet HMAC
  als zugrunde liegende PRF.
- [`core.security.aead`](/de/docs/stdlib/security/aead) — das
  ChaCha20-Poly1305-AEAD, über das Poly1305 tatsächlich in
  TLS / QUIC eingesetzt wird.
- [`core.subtle.constant_time`](/de/docs/stdlib/subtle) —
  Tag-Vergleich in konstanter Zeit (zwingend erforderlich).

## Referenzen {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, „Keying Hash Functions for Message
  Authentication“ (1996) — der HMAC-Sicherheitsbeweis.
- Bernstein, „The Poly1305-AES message-authentication code“ (2005).
