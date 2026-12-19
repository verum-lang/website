---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Schlüsselbasierte Nachrichtenauthentifizierungscodes — HMAC-SHA-2-Familie und der Einmal-Authentifikator Poly1305."
status: unverified
locale: "de"
canonicalId: "stdlib/mac"
canonicalSha256: "a0971a9da5da4c8e"
slug: "/de/docs/stdlib/mac"
---

# `core.mac` — Nachrichtenauthentifizierungscodes (schlüsselbasiert) {#core-mac-message-authentication-codes-keyed}

## Was ist ein MAC und wofür wird er benötigt? {#what-is-a-mac-and-why-do-we-need-one}

Ein **Message Authentication Code** (MAC) ist ein Tag fester Größe,
der aus Folgendem berechnet wird:

- einer **Nachricht** (beliebige Bytes) und
- einem **geheimen Schlüssel** (geteilt zwischen Sender und Empfänger).

Das Tag beweist jedem, der denselben Schlüssel besitzt, zwei Dinge:

1. **Authentizität** — die Nachricht stammt tatsächlich von jemandem mit dem Schlüssel.
2. **Integrität** — die Nachricht wurde während der Übertragung nicht verändert.

Ohne MAC kann ein Angreifer, der Bytes auf der Leitung modifizieren kann,
Nachrichten fälschen oder manipulieren. TLS, QUIC, HTTP-Cookies, API-Tokens,
Software-Updates — alle stützen sich unter der Haube auf MACs.

### MAC vs. Hash vs. Signatur {#mac-vs-hash-vs-signature}

Einsteiger verwechseln diese häufig. Der Unterschied ist entscheidend:

| Verfahren | Geheimnis? | Öffentlicher Prüfer? | Einsatzbereich |
|---|---|---|---|
| Hash (SHA-256) | ❌ Kein Schlüssel | Jeder kann berechnen | Prüfsummen, Dateiidentität |
| MAC (HMAC) | ✅ Geteiltes Geheimnis | Nur Schlüsselinhaber | TLS-Record-Integrität, Cookies |
| Signatur (Ed25519) | ✅ Privater Schlüssel (Unterzeichner), öffentlicher Schlüssel (Prüfer) | Jeder mit öffentlichem Schlüssel | Zertifikatssignaturen, Softwaresignierung |

Verwenden Sie einen MAC, wenn **beide** Seiten ein Geheimnis teilen. Verwenden Sie eine Signatur, wenn
**nur der Unterzeichner** in der Lage sein soll, Tags zu erzeugen.

### Zwei MACs sind hier enthalten {#two-macs-ship-here}

Die Standardbibliothek von Verum liefert zwei aus, die jeweils für unterschiedliche Aufgaben optimiert sind:

- **[HMAC](#hmac)** — der universell einsetzbare schlüsselbasierte Hash. Auf Basis
  von SHA-2 aufgebaut. Funktioniert mit jeder Schlüssel- und jeder Nachrichtengröße. Genutzt von
  TLS 1.3 HKDF, JWT HS256/384/512, Cookie-Signierung und praktisch
  allem Übrigen.
- **[Poly1305](#poly1305)** — ein **Einmal-Authentifikator** (*one-time authenticator*).
  Extrem schnell, aber der Schlüssel darf **genau einmal** verwendet werden. Kombinieren Sie ihn
  mit einer Stromchiffre (ChaCha20), um ein vollständiges AEAD-Verfahren zu erhalten. Wird
  innerhalb von `chacha20_poly1305` verwendet.

Wenn Sie unsicher sind, welches Verfahren Sie wählen sollen: Verwenden Sie **HMAC-SHA-256**. Das ist in
95 % der Fälle die richtige Antwort.

---

## HMAC {#hmac}

### Schlüssel über mehrere Nachrichten hinweg wiederverwenden {#reuse-a-key-across-messages}

Binden Sie `core.mac.hmac.PreparedHmacSha256` ein, wenn mehrere Nachrichten denselben
Schlüssel verwenden. `PreparedHmacSha256.new(key)` absorbiert das innere und äußere Keyed-Padding einmalig.
Jeder Aufruf von `mac(data)` leiht sich diesen Zustand aus und gibt ein frisches 32-Byte-Tag zurück.
Behandeln Sie den vorbereiteten Zustand als geheimes Schlüsselmaterial. PBKDF2-HMAC-SHA-256 verwendet
diese Operation für aufeinanderfolgende Runden.

Der VBC-Known-Answer-Test prüft Tags für verschiedene Nachrichten unter einem Schlüssel,
einen Schlüssel länger als der SHA-256-Block sowie ein Mehrblock-PBKDF2-Ergebnis.
Die native Ausführung erfordert eine separate Validierung ihrer Array-Verarbeitung.
[Verum-Known-Answer-Programm](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Native Array-Speicherung](/de/docs/architecture/codegen#storage-of-array-call-results).

### Was ist HMAC? {#what-is-hmac}

HMAC, definiert in [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
ist eine Konstruktion, die jede Hashfunktion (SHA-256, SHA-384,
SHA-512, ...) in einen MAC verwandelt. Es ist der De-facto-Industriestandard zur
Authentifizierung von Nachrichten mit einem geteilten Schlüssel.

Der Algorithmus (zur Veranschaulichung):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

wobei `H` der zugrunde liegende Hash ist. Das doppelte Hashing mit unterschiedlichem
XOR-Padding wehrt Length-Extension-Angriffe ab, die andernfalls eine naive
`H(key || message)`-Konstruktion brechen würden.

### API {#api}

Verums `core.mac` liefert drei Streaming-HMAC-Typen (einen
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

### Schnelleinstieg — ein Cookie signieren {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// Aus Secrets geladen, NICHT fest einprogrammiert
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

| Sie implementieren... | Verwenden |
|---|---|
| TLS 1.3 AES-128-GCM-SHA256 Handshake | HMAC-SHA-256 |
| TLS 1.3 AES-256-GCM-SHA384 Handshake | HMAC-SHA-384 |
| JWT mit HS256 | HMAC-SHA-256 |
| JWT mit HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Allgemeines API-Token | HMAC-SHA-256 (kürzestes noch ausreichendes Tag) |
| Eigenes Protokoll, Sicherheitsmarge für die Zukunft | HMAC-SHA-512 (langfristige Sicherheitsmarge) |

### Algorithmus — für Profis {#algorithm-for-professionals}

RFC 2104 §2. Gegeben die Blockgröße `B` (hashabhängig: 64 für SHA-256,
128 für SHA-384/512) und die Ausgabegröße `L`:

```
1. If len(key) > B:   key' = H(key)         # Schlüssel vorab hashen
   else if len(key) < B:  key' = key || 0x00...0   # Mit Nullen auf B auffüllen
   else:                 key' = key

2. ipad = 0x36...0x36 (B Bytes)
   opad = 0x5C...0x5C (B Bytes)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

Verums `HmacSha256.new` berechnet `(key' XOR ipad)` vorab und
initialisiert den inneren Hash-Zustand bereits bei der Konstruktion, sodass `update`-Aufrufe
direkt in die innere Kompression speisen — ohne Mehraufwand
pro Byte gegenüber einfachem SHA-256.

### Testvektoren — RFC 4231 {#test-vectors-rfc-4231}

Alle drei Varianten bestehen jeden Vektor in
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Stichprobe:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Sicherheitsüberlegungen {#security-considerations}

- **Konstantzeit-Vergleich zwingend erforderlich.** Der Vergleich von Tags mit `==`
  öffnet einen Timing-Seitenkanal — ein Angreifer kann das Tag
  Byte für Byte durch Messung der Antwortzeit ermitteln. Verwenden Sie immer
  [`constant_time_eq`](/de/docs/stdlib/subtle).

- **Schlüssellänge.** RFC 2104 empfiehlt Schlüssel mit ≥ L (Ausgabegröße) Bytes.
  Kürzere Schlüssel funktionieren, verringern jedoch den Schutz gegen Brute-Force-Angriffe. Schlüssel, die länger als
  B (Blockgröße) sind, werden vorab auf L Bytes gehasht.

- **HMAC vs. `hash(key || msg)`.** Letzteres ist bei
  Merkle-Damgård-Hashes (SHA-2) aufgrund von Length-Extension gebrochen.
  Bauen Sie niemals selbst einen MAC. Verwenden Sie HMAC.

- **Darunterliegender Konstantzeit-Hash.** Alle drei SHA-2-Varianten arbeiten
  nativ in konstanter Zeit (verzweigungsfrei über Eingabebytes). HMAC
  erbt diese Eigenschaft.

- **Algorithmus-Agilität.** Nachgelagerte Protokolle (TLS 1.3, JWT usw.)
  handeln die HMAC-Variante zur Laufzeit aus. Ihr Code sollte jeweils die
  Variante akzeptieren, die zur ausgehandelten Cipher-Suite passt.

### Häufige Fehler {#common-mistakes}

1. **Verwendung von HMAC auf nicht vertrauenswürdigen Daten ohne vorherige Verifizierung.** Wenn der
   Payload-Parser bei fehlerhafter Eingabe abstürzt, läuft die Tag-Prüfung nie.
   Immer in dieser Reihenfolge: Länge parsen → Tag verifizieren → Rumpf parsen.

2. **Wiederverwendung eines Schlüssels über Protokolle hinweg.** HMAC-Schlüssel sollten
   *domänengetrennt* sein: ein Schlüssel pro Protokoll, bei Bedarf über HKDF aus einem
   Masterschlüssel abgeleitet.

3. **Kürzen des Tags.** Manche Protokolle kürzen HMAC-SHA-256 auf
   16 Bytes („HMAC-SHA-256-128“). Das schwächt das Sicherheitsniveau
   von 128 Bit auf 64 Bit (Geburtstagsgrenze). Kürzen Sie nicht, sofern
   eine Spezifikation es nicht ausdrücklich verlangt (TLS 1.3 für JWT JWS ist in Ordnung; Ihr
   Ad-hoc-Protokoll nicht).

---

## Poly1305 {#poly1305}

### Was ist Poly1305? {#what-is-poly1305}

Poly1305, definiert in [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
ist ein **Wegman-Carter-Einmal-Authentifikator**. Er erzeugt ein 16-Byte-Tag
aus einem 32-Byte-Schlüssel und einer Nachricht beliebiger Länge und ist:

- **Sehr schnell** — etwa 10× schneller als HMAC-SHA-256 in Software.
- **Einmalig** — der Schlüssel darf **genau einmal** verwendet werden. Jemals. Die Wiederverwendung
  eines Schlüssels ermöglicht es dem Angreifer, ihn aus zwei Tags wiederherzustellen.

Die Einschränkung „einmalig“ klingt abschreckend, lässt sich aber leicht erfüllen: Kombinieren Sie
Poly1305 mit einer Stromchiffre, die für jede Nachricht aus einem
`(key, nonce)`-Paar einen frischen Schlüssel ableitet. Genau das macht
das AEAD-Verfahren ChaCha20-Poly1305 — der Poly1305-Schlüssel besteht aus den ersten 32
Bytes von `ChaCha20(key, counter=0, nonce)`.

### Wann Poly1305 direkt verwenden? {#when-to-use-poly1305-directly}

Praktisch nie. Verwenden Sie stattdessen das [`chacha20_poly1305`-AEAD](/de/docs/stdlib/security/aead) — es übernimmt die
nachrichtenweise Schlüsselableitung für Sie und kombiniert Authentifizierung mit
Verschlüsselung.

Der Typ `Poly1305` ist aus folgenden Gründen öffentlich verfügbar:

- Sie implementieren möglicherweise ein **eigenes AEAD**, das Poly1305
  anders einsetzt (z. B. als innere Schicht eines verschachtelten Authentifizierungsschemas
  oder als Variante für die akademische Forschung).
- Sie binden möglicherweise ein Protokoll an (z. B. WireGuards `mac1`- /
  `mac2`-Felder), das Poly1305 direkt mit einem kurzlebigen Schlüssel nutzt.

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
// ⚠ Denselben Schlüssel NIEMALS zweimal mit Poly1305 verwenden!
// Praxisverwendung: `poly_key` über ChaCha20(master_key, counter=0, nonce) ableiten.
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... Empfänger berechnet dasselbe Tag neu und vergleicht mit constant_time_eq ...
```

### Algorithmus — für Profis {#algorithm-for-professionals-1}

RFC 8439 §2.5. Arbeitet im Primkörper GF(2^130 − 5):

```
1. Den 32-Byte-Schlüssel in r (untere 16 B) und s (obere 16 B) aufteilen.
2. r clampen: obere 4 Bits der Bytes 3,7,11,15 und untere 2 Bits von 4,8,12 löschen.
3. Akkumulator a = 0.
4. Für jeden 16-Byte-Block m der Eingabe (letzter Block mit Nullen aufgefüllt,
   mit abschließendem 0x01 nach dem letzten Inhaltsbyte):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (Little-Endian serialisieren)
```

Der Term `2^128` in Schritt 4 ist das implizite „1“-Bit, das jedem
vollständigen Block angehängt wird; kurze Schlussblöcke erhalten das Bit explizit im
aufgefüllten Block.

Verums Referenzimplementierung speichert `a` als fünf 26-Bit-Limbs in `UInt32`, führt die
Multiplikation per Schulmethode mit verzögerter Reduktion (Lazy Reduction) in `UInt64`-Zwischenwerten
aus und propagiert den Übertrag einmal pro Block. Die abschließende
Reduktion nutzt eine bedingte Subtraktion in konstanter Zeit über eine Carry-Maske
(keine geheimnisabhängigen Verzweigungen).

`@cfg(feature = "crypto-accel")` ersetzt die innere Multiplikation durch
AVX2- / NEON-vektorisierte Varianten mit verzögerter Reduktion — typischer
Durchsatz 2–4 GiB/s gegenüber ~100 MiB/s in der Referenzimplementierung.

### Begründung des Clampings {#clamping-rationale}

Das Clamping von `r` (Maskieren bestimmter Bits auf 0) macht Poly1305
informationstheoretisch einmalsicher. Das Clamping stellt sicher, dass
die Verteilung von `r * (a + m + 2^128) mod p` über gleichförmig
zufällig geclampte `r` nahezu gleichförmig ist — es greift die klassische
Wegman-Carter-Schranke für universelle Hashfunktionen.

Das Überspringen oder Ändern des Clampings **zerstört das Sicherheitsargument**.
`Poly1305.new` clampt automatisch — umgehen Sie dies nicht.

### Sicherheitsüberlegungen {#security-considerations-1}

- **Einmalschlüssel, ohne Ausnahme.** Die Wiederverwendung desselben `(r, s)` mit
  zwei verschiedenen Nachrichten erlaubt es einem Angreifer, `r` wiederherzustellen und
  beliebige Tags zu fälschen. Die AEAD-Konstruktion existiert genau deshalb, um
  dies durch Ableitung eines frischen Schlüssels pro Nonce zu verhindern.

- **Tag-Länge beträgt 16 Bytes.** Nicht kürzen. Ein 128-Bit-Tag ist die
  Standardausgabe von Poly1305; kürzere Tags senken die Sicherheit unter die
  akzeptable Schwelle.

- **Verifikation in konstanter Zeit.** Gleiche Regel wie bei HMAC — vergleichen Sie Tags
  mit [`constant_time_eq`](/de/docs/stdlib/subtle), nicht mit `==`.

- **Poly1305 ist kein Hash.** Der `(r, s)`-Schlüssel ist integraler Bestandteil der
  Sicherheit; schlüsselloses Poly1305 hat keine Bedeutung.

### Testvektoren — RFC 8439 {#test-vectors-rfc-8439}

Stichprobe (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = bereits im Test eingebettet; vollständiger 32-Byte-Schlüssel:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Dateilayout {#file-layout}

| Datei | Rolle |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Verwandte Module {#related-modules}

- [`core.hash.crypto`](/de/docs/stdlib/hash) — das SHA-2-Primitiv,
  auf dem HMAC aufbaut.
- [`core.security.kdf.hkdf`](/de/docs/stdlib/security/kdf) — nutzt HMAC
  als zugrunde liegende PRF.
- [`core.security.aead`](/de/docs/stdlib/security/aead) — das
  ChaCha20-Poly1305-AEAD, über das Poly1305 in TLS / QUIC tatsächlich eingesetzt wird.
- [`core.subtle.constant_time`](/de/docs/stdlib/subtle) —
  Tag-Vergleich in konstanter Zeit (zwingend erforderlich).

## Referenzen {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Bezeichner und Testvektoren für HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 für IETF-Protokolle](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, „Keying Hash Functions for Message
  Authentication“ (1996) — der Sicherheitsbeweis für HMAC.
- Bernstein, „The Poly1305-AES message-authentication code“ (2005).
