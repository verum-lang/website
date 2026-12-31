---
sidebar_position: 8
title: "subtle — Konstantzeit-Operationen, Nullung"
description: "Operationen, die dadurch definiert sind, was die Maschine NICHT tun darf — Laufzeitverhalten preisgeben oder ein Löschen wegoptimieren."
status: partial
status_detail: "core-tests/subtle/constant_time ist unter dem Interpreter stable, und core-tests/subtle/zeroize sowie core-tests/security/util/constant_time verfügen über partielle Interpreter-Abdeckung (wobei die Beibehaltung von flüchtigem memset auf Codegen-Ebene abgesichert ist); core-tests/security/util/zeroize bleibt unverified und die native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/de/docs/stdlib/subtle"
---

# `core.subtle` — Operationen, definiert durch das, was NICHT geschehen darf {#core-subtle-operations-defined-by-what-must-not-happen}

**Ring 1.5 (`byte-primitive`) — Seitenkanalbewusster Vergleich und flüchtige Speicherlöschung**

Gewöhnlicher Code wird durch den Wert spezifiziert, den er berechnet. Die
Primitive in `core.subtle` werden dadurch spezifiziert, was während der
Berechnung **nicht** geschehen darf — weshalb naive Umschreibungen Unit-Tests
bestehen, während sie in der Produktion Geheimnisse preisgeben.

- `core.subtle.constant_time` — Byte-Slice-Gleichheit, UTF-8-`Text`-Gleichheit
  und Drei-Wege-Byte-Slice-Vergleich, aufgebaut mit verzweigungsfreiem
  Bit-Masking statt kurzschließendem `==`.
- `core.subtle.zeroize` — flüchtige Speicherlöschungen (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`), die Dead-Store-Elimination über
  Optimierungsstufen hinweg überleben.

Zufallszahlen befinden sich in [`core.random`](/de/docs/stdlib/random), wo die
Wahl zwischen einem CSPRNG (`core.random.secure`) und einem reproduzierbaren
Generator (`core.random.deterministic`) explizit in der `mount`-Zeile getroffen
wird.

## Wahl einer seitenkanalsicheren Primitive {#choosing-a-subtle-primitive}

| Bedarf | Naive Alternative, die scheitert | Stattdessen verwenden |
|---|---|---|
| Geheimes Tag oder geheimen Schlüssel mit nicht vertrauenswürdigen Bytes vergleichen | `==` (bricht beim ersten abweichenden Byte ab) | [`constant_time_eq`](#constant-time-equality) |
| Geheime UTF-8-Zeichenketten vergleichen (Hex-Digests, Bearer-Tokens, Base64-MACs) | `==` auf `Text` (bricht beim ersten abweichenden Byte ab) | [`constant_time_eq_text`](#constant-time-equality) |
| Big-Integer- oder geheime Byte-Arrays fester Länge vergleichen | Lexikographische `<`- / `==`-Schleife | [`constant_time_compare`](#constant-time-equality) |
| Geheime Byte-Slices oder Puffer vor dem Drop löschen | Einfache Zuweisung oder nicht-flüchtiges `memset` (durch DSE entfernt) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Geheime UTF-8-`Text`-Puffer vor dem Drop löschen | Neu zuweisen oder `Text` ohne Löschen droppen lassen | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Ein schlüsselbasiertes HMAC- oder Poly1305-Authentifizierungs-Tag verifizieren | Tag berechnen und mit `==` prüfen | [`core.mac`](/de/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` delegieren an `constant_time_eq`) |

## Schnellstart {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Laufzeitkonstante Gleichheit {#constant-time-equality}

### Warum gewöhnliches `==` scheitert {#why-ordinary-fails}

Der Vergleich zweier Byte-Slices mit `==` bricht bei der ersten Abweichung ab.
Die Ausführungszeit skaliert mit der Länge des übereinstimmenden Präfixes,
sodass ein Angreifer, der wiederholte Anfragen sendet, ein geheimes MAC-Tag oder
Token Byte für Byte rekonstruieren kann.

### Verzweigungsfreie Implementierung auf Quellebene {#source-level-branchless-implementation}

`core.subtle.constant_time` vermeidet geheimnisabhängige Verzweigungen und
geheimnisindizierte Speicherzugriffe auf Verum-Quellebene:

- `constant_time_eq(a, b)` prüft zuerst die öffentlichen Längen, durchläuft dann
  jedes Byte unter Akkumulation von
  `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))` und prüft nach der
  Schleife einmalig `diff == 0`.
- `constant_time_eq_text(a, b)` delegiert direkt an
  `constant_time_eq(a.as_bytes(), b.as_bytes())` über die zugrunde liegenden
  UTF-8-Byte-Slices, sodass Vergleiche geheimer Zeichenketten denselben
  verzweigungsfreien Akkumulator nutzen.
- `constant_time_compare(a, b)` iteriert über jedes Byte gleich langer Slices
  und verwendet die verzweigungsfreie Nullmaske
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`,
  sodass der erste von null verschiedene Byte-Unterschied ohne Verzweigung
  innerhalb der Schleife festgehalten wird; erst am Ende wird der öffentliche
  Rückgabewert (`-1`, `0` oder `1`) klassifiziert.

### API-Oberfläche {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Funktion | Rückgabe | Verhalten bei ungleichen Längen |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Gibt sofort `false` zurück; die Länge wird als öffentlich behandelt |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Gibt sofort `false` zurück; die UTF-8-Byte-Länge wird als öffentlich behandelt |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Vergleicht Längen sofort (`-1`, wenn `a.len() < b.len()`, sonst `1`) |

:::warning{title="Aktuelle Codegen-Grenze für @verify(constant_time)"}
Alle drei Funktionen tragen im Quellcode `@verify(constant_time)`, um die
Absicht zu dokumentieren, und verwenden reine Verum-Bitmasken-Algorithmen, die
geheimnisabhängige Verzweigungen auf Quellebene vermeiden. **Eine automatische
Compiler-/Codegen-Verifikation der laufzeitkonstanten Maschinenabsenkung wird
derzeit noch nicht erzwungen**: LLVM-Optimierungspässe werden aktuell nicht
durch `@verify(constant_time)` automatisch gegatet oder auditiert, um zu
beweisen, dass keine Zielinstruktion eine geheimnisabhängige Verzweigung
einführt. Wo Laufzeitgarantien auf Hardwareebene kritisch sind, prüfen Sie
den erzeugten Ziel-Assembler für Ihre Plattform und Optimierungsstufe.
:::

### Wann verwenden {#when-to-use}

Verwenden Sie immer `constant_time_eq` (für Byte-Slices) oder
`constant_time_eq_text` (für UTF-8-`Text`-Werte) statt `==` beim Vergleich von:

- HMAC-, Poly1305- oder BLAKE3-schlüsselbasierten Authentifizierungstags (rohe
  Bytes, Hex oder Base64).
- Passwort-Hashes, Bearer-Tokens, API-Schlüsseln und Sitzungskennungen.
- Zertifikats-Fingerabdrücken und Signatur-Byte-Komponenten.

Die High-Level-AEAD-Entschlüsselung (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) ruft intern bereits `constant_time_eq` auf. Falls
die Längen selbst geheim sind, füllen Sie beide Eingaben vor dem Vergleich auf
eine gemeinsame feste Länge auf.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Nullung — Geheimnisse aus dem Speicher löschen {#zeroise-clearing-secrets-from-memory}

### Warum einfaches Nullen scheitert {#why-plain-zeroing-fails}

Das Schreiben von Nullen in einen Puffer kurz vor Verlassen des
Gültigkeitsbereichs ist ein toter Schreibvorgang (Dead Store):
Optimierungspässe (`DeadStoreElimination`, `MemCpyOpt`) dürfen nicht-flüchtige
Schreibzugriffe vollständig entfernen und hinterlassen so Schlüssel oder Klartext
im Prozessspeicher, im Swap oder in Crash-Dumps.

### API-Oberfläche — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` läuft über das `secure_zero`-VBC-Intrinsic, das auf ein
flüchtiges LLVM-`memset` (`llvm.memset.p0.i64(..., i1 true)`) abgesenkt wird.
Da der Schreibvorgang flüchtig (`volatile`) ist, bewahren Optimierungspässe über
`-O0` bis `-O3` und LTO hinweg das Überschreiben.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Ein Byte-Slice über flüchtiges memset nullen. Leere Slices sind ein No-op.
public fn secure_zero(slice: &mut [Byte]);

/// Jedes Byte in `text` durch NUL ersetzen und dabei die Byte-Länge beibehalten.
/// Eigener Speicher wird mit flüchtigen Schreibzugriffen gelöscht; literal-gestützter
/// oder geteilter Speicher wird durch einen frischen nullgefüllten Puffer ersetzt.
public fn secure_zero_text(text: &mut Text);

/// `n` Bytes bei `ptr` über flüchtiges memset nullen.
/// Sicherheit: `ptr` muss ungleich null sein und auf einen beschreibbaren,
/// exklusiv genutzten Bereich von mindestens `n` Bytes zeigen.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Kurzes Beispiel — flüchtiges Schlüsselmaterial löschen {#quick-example-wiping-ephemeral-key-material}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

### Invarianten und Fallstricke {#invariants-and-pitfalls}

- **Gibt keinen Speicher frei.** `secure_zero` überschreibt Bytes direkt an
  Ort und Stelle, ohne den Container freizugeben. Verwerfen oder deallokieren
  Sie ihn nach dem Löschen.
- **Erfasst nur den übergebenen Puffer.** Zuvor geklonte Kopien behalten ihre
  ursprünglichen Bytes; vermeiden Sie versehentliches Klonen geheimer Puffer.
- **Exklusiver Zugriff erforderlich.** Das Löschen von Slices erzwingt
  exklusiven veränderlichen Zugriff; `secure_zero_bytes` erfordert vom Aufrufer,
  Gültigkeit und Exklusivität für `n` Bytes sicherzustellen.
- **Kurzlebige Geheimnisse und Bereinigung im Fehlerfall.** Laden Sie
  Schlüsselmaterial nur für den kleinsten benötigten Gültigkeitsbereich und
  löschen Sie es sowohl auf Fehlerpfaden als auch bei regulärer Rückkehr.
  Vermeiden Sie das Ausgeben geheimer Puffer in Logs oder Diagnosen.

## Dateilayout {#file-layout}

| Datei | Rolle |
|---|---|
| `core/subtle/mod.vr` | Dachmodul, das `constant_time` und `zeroize` exportiert |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` und `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` und `secure_zero_bytes` |

## Siehe auch {#see-also}

- [`core.mac`](/de/docs/stdlib/mac) — HMAC- und Poly1305-Tag-Erzeugung (Verifikation mit `constant_time_eq` paaren)
- [`core.security.aead`](/de/docs/stdlib/security/aead) — authentifizierte Verschlüsselung mit internem `constant_time_eq`
- [`core.security.spiffe`](/de/docs/stdlib/security/spiffe) — Workload-Identitätsnachweise, die mit `secure_zero` gelöscht werden
- [`core.random`](/de/docs/stdlib/random) — `core.random.secure`-CSPRNG und `core.random.deterministic`
