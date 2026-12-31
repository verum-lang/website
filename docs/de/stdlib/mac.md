---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Schlüsselbasierte Nachrichtenauthentifizierungscodes — HMAC-SHA-{256, 384, 512, 1} und der Einmal-Authentifikator Poly1305."
status: partial
status_detail: "HMAC- und Poly1305-Implementierungen in reinem Verum. Interpreter-Konformitätssuiten in core-tests/mac/hmac und core-tests/mac/poly1305 verifizieren RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), Streaming-Chunk-Parität, Vorab-Hashing langer Schlüssel sowie Positiv-/Negativprüfungen der laufzeitkonstanten Verifikation; native AOT-Parität erfordert eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/de/docs/stdlib/mac"
---

# `core.mac` — Nachrichtenauthentifizierungscodes (schlüsselbasiert) {#core-mac-message-authentication-codes-keyed}

**Ring 1.5 (`byte-primitive`) — Schlüsselbasierte Nachrichtenauthentifizierungscodes in reinem Verum**

Ein **Message Authentication Code (MAC)** berechnet ein Tag fester Größe aus
einem gemeinsamen geheimen Schlüssel und einer Nachricht und beweist damit
sowohl **Authentizität** (von einem Schlüsselinhaber erzeugt) als auch
**Integrität** (unterwegs unverändert).

| Primitiv | Geheimnis? | Öffentlicher Prüfer? | Typische Verwendung |
|---|---|---|---|
| Hash (`core.hash.crypto`) | Keines | Jeder | Inhaltsidentität, Commitments |
| MAC (`core.mac`) | Gemeinsamer Schlüssel | Nur Schlüsselinhaber | Cookies, API-Tokens, HKDF/PBKDF2, AEAD-Tags |
| Signatur (`core.security.ecc`, `core.security.sig`) | Privater Signierschlüssel | Jeder mit öffentlichem Schlüssel | Zertifikate, Release-Signierung, JWT RS/EdDSA |

Zwei MAC-Familien werden in `core.mac` mitgeliefert:

- **[HMAC](#hmac)** (`core.mac.hmac`) — universeller schlüsselbasierter Hash
  über SHA-256, SHA-384, SHA-512 und Legacy-SHA-1. Funktioniert mit beliebiger
  Schlüssellänge und ist über Nachrichten hinweg wiederverwendbar. Wählen Sie
  standardmäßig **HMAC-SHA-256**.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — schneller 16-Byte-**Einmal**-Authentifikator,
  der innerhalb von `ChaCha20Poly1305` verwendet wird. Ein Poly1305-Schlüssel
  darf niemals mehr als eine Nachricht authentifizieren.

## Ein MAC-Primitiv wählen {#choosing-a-mac-primitive}

| Bedarf | API | Tag-Größe | Schlüsseldisziplin |
|---|---|---|---|
| Allgemeine Nachrichtenauthentifizierung (Cookies, Webhooks, API-Tokens, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` Bytes | Wiederverwendbarer gemeinsamer Schlüssel beliebiger Länge (Standardwahl) |
| Hochfrequentes Signieren/Verifizieren unter einem langlebigen Schlüssel | `PreparedHmacSha256` | `32` Bytes | Absorbiert innere/äußere Pad-Blöcke einmalig vorab; Wert als geheimes Material behandeln |
| MAC mit breiter Ausgabe oder Interoperabilität mit TLS 1.3 / JWT HS384 & HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` Bytes | Wiederverwendbarer gemeinsamer Schlüssel; die Blockgröße von SHA-512 beträgt `128` Bytes |
| Kompatibilität mit Altprotokollen (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` Bytes | Nur für Legacy-Wire-Interoperabilität; für neue Protokolle `hmac_sha256` bevorzugen |
| Eigenes AEAD oder garantiert einmaliger Authentifikator | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` Bytes | **Strikt einmaliger** 32-Byte-Schlüssel — Wiederverwendung bricht die Authentizität |
| Vertraulichkeit und Integrität gemeinsam (authentifizierte Verschlüsselung) | [`core.security.aead`](/de/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` Bytes | Verwaltet Nonce- und Tag-Ableitung pro Nachricht automatisch |

---

## HMAC {#hmac}

`core.mac.hmac` implementiert [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
in reinem Verum:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

Die Doppel-Hash-Konstruktion widersteht Length-Extension-Angriffen, die
naive `H(key || message)`-Schemata auf Merkle–Damgård-Hashes brechen.

### API-Oberfläche {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Typ / Funktion | Ausgabegröße | Methoden / Signatur | Typische Verwendung |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | Standard-MAC, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Vorabsorbierte innere/äußere Pads für wiederholte MACs und laufzeitkonstante Verifikation unter einem Schlüssel |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, Schlüsselableitung mit breiter Ausgabe |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Interoperabilität mit Altprotokollen (RFC 4226 HOTP, RFC 6238 TOTP) |

Alle `.verify(...)`-Methoden und die freien `verify_hmac_*`-Funktionen
delegieren direkt an
[`core.subtle.constant_time.constant_time_eq`](/de/docs/stdlib/subtle),
sodass Aufrufer niemals in vorzeitig abbrechende `==`-Vergleiche geraten.

### Schlüsselwiederverwendung mit `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Wenn viele Nachrichten denselben Schlüssel teilen, absorbiert
`PreparedHmacSha256.new(key)` die geschlüsselten inneren und äußeren Pads
einmalig und forkt diese Zustände bei jedem `mac(data)`-Aufruf, wodurch
wiederholtes Schlüssel-Padding und die Kompression des Startblocks vermieden
werden. Behandeln Sie einen `PreparedHmacSha256`-Wert als geheimes
Schlüsselmaterial. Die native AOT-Ausführung Array-zurückgebender
Krypto-Aufrufe erfordert eine gesonderte Validierung gemäß den
[nativen Array-Speichergrenzen](/de/docs/architecture/codegen#storage-of-array-call-results).

### Schnellstart — ein Cookie signieren und verifizieren {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Immer constant_time_eq verwenden, niemals `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Den 32-Byte-Schlüssel in der Produktion aus Ihrem Secret-Manager laden.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Streaming — große Nachrichten {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` und Altprotokoll-Interoperabilität {#hmacsha1-and-legacy-interop}

Obwohl SHA-1 bei digitalen Signaturen hinsichtlich der Kollisionsresistenz
gebrochen ist, hält RFC 6151 fest, dass die schlüsselbasierte Konstruktion von
HMAC nicht auf dieselbe Weise kollabiert. `HmacSha1` und `hmac_sha1` existieren
für Protokolle, die HMAC-SHA-1 vorschreiben (insbesondere die Standards für
RFC 4226 HOTP und RFC 6238 TOTP). Bevorzugen Sie für alle neuen Protokolle
`hmac_sha256`.

### Referenz-Testvektoren (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Für `key = 0x0b` 20-mal wiederholt und `data = b"Hi There"`:

| Algorithmus | Erwartetes Tag (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Sicherheitsaspekte {#security-considerations}

- **Laufzeitkonstante Verifikation ist Pflicht.** Vergleichen Sie Tags mit
  [`core.subtle.constant_time.constant_time_eq`](/de/docs/stdlib/subtle),
  niemals mit `==`.
- **Schlüssellänge.** RFC 2104 empfiehlt Schlüssel, die mindestens so lang wie
  die Hash-Ausgabe `L` sind. Schlüssel, die länger als die Blockgröße (`64` B
  für SHA-1/SHA-256, `128` B für SHA-384/SHA-512) sind, werden auf `L` Bytes
  vorab gehasht.
- **Vor dem Parsen verifizieren.** Authentifizieren Sie Wire-Frames, bevor Sie
  komplexe Body-Parser ausführen.
- **Schlüssel domänentrennen.** Leiten Sie je Protokoll separate HMAC-Schlüssel
  über HKDF ab, anstatt einen Schlüssel über mehrere Kontexte hinweg
  wiederzuverwenden.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` implementiert [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5),
einen Wegman–Carter-**Einmal**-Authentifikator in GF(2^130 − 5), der aus einem
32-Byte-Schlüssel ein 16-Byte-Tag erzeugt.

:::caution{title="Einmal-Schlüssel-Invariante — einen Poly1305-Schlüssel niemals wiederverwenden"}
Das Authentifizieren zweier unterschiedlicher Nachrichten unter demselben
32-Byte-Poly1305-Schlüssel legt den geheimen Parameter `r` offen und ermöglicht
beliebige Tag-Fälschungen. Anwendungscode sollte fast immer
[`core.security.aead.chacha20_poly1305`](/de/docs/stdlib/security/aead#chacha20-poly1305)
verwenden, das pro Nachricht aus `ChaCha20(key, counter = 0, nonce)` einen
frischen Einmalschlüssel ableitet. Nutzen Sie `Poly1305` nur direkt beim Bau
eines eigenen AEAD oder Protokolls, das einen garantiert einmaligen Schlüssel
bereitstellt.
:::

### API-Oberfläche {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Streaming
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// Einmalig
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Kurzes Beispiel {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Algorithmus- und Implementierungshinweise {#algorithm-and-implementation-notes}

1. Den 32-Byte-Einmalschlüssel in `r = key[0..16]` (untere 16 Bytes) und
   `s = key[16..32]` (obere 16 Bytes) aufteilen.
2. `Poly1305.new` klemmt `r` automatisch (löscht die oberen 4 Bits der Bytes
   3, 7, 11, 15 und die unteren 2 Bits der Bytes 4, 8, 12).
3. Jeder 16-Byte-Block wird über fünf 26-Bit-`UInt32`-Limbs mit
   `UInt64`-Zwischenprodukten und träger Übertragsweitergabe modulo 2^130 − 5
   akkumuliert.
4. Die abschließende Reduktion verwendet verzweigungsfreies Carry-Masking vor
   der Addition von `s` modulo 2^128 und der Little-Endian-Serialisierung.

`core.mac.poly1305` läuft vollständig in reinem Verum ohne C-FFI oder separate
Feature-Flags für Hardwarebeschleunigung.

### Referenz-Testvektor (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Dateilayout {#file-layout}

| Datei | Rolle |
|---|---|
| `core/mac/mod.vr` | Dachmodul, das `hmac` und `poly1305` exportiert |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` und Einmal-Funktionen |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` und `poly1305_mac` |

## Siehe auch {#see-also}

- [`core.hash`](/de/docs/stdlib/hash) — zugrunde liegende SHA-2- und Legacy-SHA-1-Digests
- [`core.security.kdf`](/de/docs/stdlib/security/kdf) — HKDF und PBKDF2 auf Basis von HMAC
- [`core.security.aead`](/de/docs/stdlib/security/aead) — ChaCha20-Poly1305-AEAD (empfohlener Wrapper für Poly1305)
- [`core.subtle`](/de/docs/stdlib/subtle) — laufzeitkonstanter Tag-Vergleich (`constant_time_eq`) und Nullung
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
