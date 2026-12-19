---
sidebar_position: 8
title: "subtle — Konstantzeit-Operationen, Zeroisierung"
description: "Operationen, die dadurch definiert sind, was die Maschine NICHT tun darf — Timing preisgeben oder eine Speicherlöschung wegoptimieren."
locale: "de"
canonicalId: "stdlib/subtle"
canonicalSha256: "1dd77c3bb41a1630"
slug: "/de/docs/stdlib/subtle"
---

# `core.subtle` — Operationen, definiert über das, was NICHT geschehen darf {#core-subtle-operations-defined-by-what-must-not-happen}

Gewöhnlicher Code wird über den Wert spezifiziert, den er berechnet. Die
Operationen hier werden darüber spezifiziert, was während der Berechnung
**nicht** geschehen darf — weshalb eine naheliegend wirkende Umformulierung
sie stillschweigend zerstört.

* `constant_time` — Vergleiche und Auswahlen, deren Laufzeit nicht von
  geheimen Daten abhängt. `==` auf zwei Bytefolgen bricht beim ersten
  Unterschied ab, sodass die Ausführungszeit die Länge des korrekten
  Präfixes verrät: genug, um ein MAC-Tag Byte für Byte zu fälschen.
* `zeroize` — Speicherlöschungen, die Optimierungen überstehen. Ein
  Compiler darf einen Schreibzugriff in Speicher löschen, der danach nie
  wieder gelesen wird — und genau diese Form hat das Löschen eines
  Schlüssels vor der Freigabe.

Zufallszahlen sind nach [`core.random`](/de/docs/stdlib/random) umgezogen,
wo die Wahl zwischen einem CSPRNG und einem reproduzierbaren Generator
explizit getroffen wird.

Drei Primitive, die jedes kryptografische Programm benötigt, in einem
Modul. Jedes einzelne ist klein, aber unverzichtbar — die falsche
Alternative zu verwenden (normales `==`, ein debug-freundliches Löschen,
den Userland-RNG), ist der Grund, warum reale Krypto-Deployments
kompromittiert werden.

## Warum genau diese beiden? {#why-these-two}

| Bedarf | Naive Alternative, die scheitert | Was zu verwenden ist |
|---|---|---|
| Geheimes Byte-Slice mit vom Benutzer übergebenem vergleichen | `==` | [`constant_time_eq`](#constant-time-equality) |
| Geheime Bytes vor dem Drop aus dem Speicher löschen | `= 0` / `memset` | das Intrinsik `verum.mem.zeroise` — siehe [Zeroise](#zeroise-clearing-secrets-from-memory) |
| Kryptografisch zufällige Bytes erzeugen | `rand.random`, `Math.random()` | Intrinsik `verum.rng.fill_secure` |

Das Muster dahinter: Jede Alternative sieht richtig aus, läuft in Tests
durch, gibt aber Geheimnisse in der Produktion preis, wenn sie praktischen
Angriffen ausgesetzt ist.

---

## Konstantzeit-Gleichheit {#constant-time-equality}

### Das Problem {#the-problem}

Angenommen, Sie verifizieren ein HMAC-Tag, das einer Anfrage beigefügt ist.
Die naive Prüfung:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Auf modernen CPUs bricht `==` auf Byte-Slices beim ersten Nichtübereinstimmen
ab (Short-Circuit). Die Zeit, die diese Funktion benötigt, ist proportional
zur Länge des übereinstimmenden Präfixes:

- 0 übereinstimmende Bytes → ~1 ns.
- 1 übereinstimmendes Byte → ~2 ns.
- 2 übereinstimmende Bytes → ~3 ns.
- ...

Ein Angreifer, der die Antwortzeit über viele Testanfragen misst, lernt
das Tag Byte für Byte — beginnend beim ersten Byte und schrittweise weiter.
Ein 32-Byte-MAC (256 Bit Sicherheit) fällt in etwa 32 × 256 = 8192
Anfragen an einen entfernten Server — praktisch durchführbar.

Dieser Angriff ist nicht theoretisch. Die [Wiederherstellung des
Xbox-360-Signaturschlüssels](https://www.youtube.com/watch?v=9Jrht_UwA7o),
der [Lucky-13-TLS-Angriff](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack),
die [Timing-Angriffe auf OpenSSL ECDSA](https://eprint.iacr.org/2018/367)
— sie alle nutzen dieselbe Klasse von Timing-Seitenkanälen.

### Die Lösung {#the-fix}

`constant_time_eq(a, b)` benötigt stets dieselbe Laufzeit, unabhängig
davon, an welcher Stelle der erste Unterschied liegt. Die Implementierung:

```verum
pub fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

Wesentliche Eigenschaften:

1. **Kein Short-Circuit.** Die Schleife durchläuft `a.len()` Iterationen
   unter allen Umständen.
2. **XOR-Akkumulation in `diff`.** `diff` ist genau dann `0`, wenn jedes
   Byte übereinstimmt. Das Lesen von `diff == 0` am Ende ist der einzige
   Punkt, an dem das Ergebnis die Konstantzeit-Domäne verlässt.
3. **Die Längenprüfung ist NICHT geheim.** Der Angreifer kennt die Länge
   seiner Testeingabe bereits (er hat sie selbst gesendet), sodass ein
   vorzeitiges Zurückkehren bei abweichender Länge nichts preisgibt, was er
   nicht ohnehin schon wusste.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Gibt genau dann true zurück, wenn beide Slices die gleiche Länge haben UND
/// jedes Byte übereinstimmt. Laufzeit O(n), unabhängig vom Eingabeinhalt.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Drei-Wege-Vergleich (-1 / 0 / +1 wie strcmp) — in konstanter Zeit.
/// Verwendet vom MPI-Vergleich in Krypto-Primitiven für große Ganzzahlen.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

Das Attribut `@verify(constant_time)` ist eine Anweisung an das
Codegen-Backend, jede Optimierung **abzulehnen**, die datenabhängige
Verzweigungen oder Speicherzugriffe wieder einführen würde.
Produktions-Builds mit dieser Annotation erzwingen die Bedingung bereits
zur Kompilierzeit.

### Wann verwenden — immer beim Vergleich von Geheimnissen {#when-to-use-every-time-you-compare-secrets}

Verwenden Sie immer `constant_time_eq` (niemals `==`), wenn Sie:

- ein HMAC- / Poly1305- / HKDF-Ausgabe-Tag verifizieren.
- ein AEAD-Tag mit einem berechneten Wert vergleichen (das `decrypt` der
  AEAD-Implementierung erledigt dies intern; wenn Sie eigene kombinierte
  Kryptografie schreiben, müssen Sie dies ebenfalls tun).
- die „Ganzzahl-Komponenten“ einer ECDSA- / Ed25519- / ML-DSA-Signatur
  gegen ein erwartetes Muster prüfen.
- Passwörter verifizieren (wobei *Passwort-Hashing* wie Argon2 für
  Passwörter besser geeignet ist als HMAC).
- Zertifikat-Fingerabdrücke prüfen.
- beliebige kryptografische Geheimnisse vergleichen (Sitzungsschlüssel,
  Bearer-Token, …).

### Wann NICHT verwenden {#when-not-to-use}

- Bei **nicht geheimen Daten** — Dateipfade, URLs, Header-Namen,
  Protokollbezeichner. Dort ist `==` völlig in Ordnung und schneller.
- Bei **längenpräfix-validierten** opaken Blobs, deren Länge selbst ein
  Geheimnis ist — in diesem Fall müssen die Eingaben zuerst auf eine
  gemeinsame Größe gepaddet und erst dann verglichen werden.

### Kurzes Beispiel — Signieren eines Cookies {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ NICHT `expected == *tag`
}
```

### Beispiel — Verifizieren eines AEAD-Tags (wird automatisch erledigt) {#example-verifying-an-aead-tag-done-for-you}

Die High-Level-AEAD-APIs (`Aes128Gcm.decrypt`, `ChaCha20Poly1305.decrypt`)
verwenden intern bereits `constant_time_eq`. Sie müssen es nur selbst
aufrufen, wenn Sie unterhalb der AEAD-Schicht arbeiten.

### Algorithmus — warum `diff == 0` sicher ist {#algorithm-why-diff-0-is-safe}

Die abschließende Prüfung `diff == 0` erzeugt aus einer 32-Bit-Ganzzahl ein
`Bool`. Auf den meisten CPU-Architekturen kompilieren `CMP` + `SETE` dies
zu einer einzigen verzweigungsfreien Instruktion. Auf Architekturen, auf
denen der Compiler möglicherweise einen bedingten Sprung einfügen würde,
sorgt das Attribut `@verify(constant_time)` dafür, dass das Codegen auf
Bitmanipulationen (`diff |= (diff >> 16); diff |= (diff >> 8); …`)
absenkt, um verzweigungsfrei zu bleiben.

---

## Zeroise — Geheimnisse aus dem Speicher löschen {#zeroise-clearing-secrets-from-memory}

### Das Problem {#the-problem-1}

Wenn ein Wert, der ein Geheimnis trägt (ein privater Schlüssel, ein
Sitzungsschlüssel, ein Passwort), den Gültigkeitsbereich verlässt, bleiben
die Bytes im Speicher liegen, bis etwas anderes sie überschreibt.
Ausgelagerter Speicher kann über Swap auf die Festplatte gelangen; Core
Dumps können ihn erfassen; ein Post-Mortem-Angreifer (forensische Analyse
eines beschlagnahmten Geräts) kann die Daten wiederherstellen.

Ein naives `buf = [0; 32]` hilft nicht — ein kluger optimierender Compiler
erkennt, dass `buf` nie wieder gelesen wird, und entfernt das Löschen
vollständig als „Dead Store Elimination“ (DSE). Das hat kryptografischen
Code in jeder Sprache getroffen — OpenSSL musste `OPENSSL_cleanse`
einführen, libsodium hat `sodium_memzero`, Rust hat das Crate `zeroize`.

### Die Lösung {#the-fix-1}

Eine `zeroise`-Funktion, die:

1. Nullen in den Speicher schreibt.
2. Einen für den Compiler sichtbaren Seiteneffekt hat, der DSE verhindert.
3. Idealerweise einen plattformspezifischen Syscall (`explicit_bzero`,
   `memset_s`, `SecureZeroMemory`) nutzt, sofern verfügbar.

### Heutiges Muster — das Intrinsik {#today-s-pattern-the-intrinsic}

Das Compiler-Intrinsik `verum.mem.zeroise` trägt einen Hinweis *nicht
weglassen*, der DSE überlebt und auf Plattformen, die eine solche Funktion
anbieten, auf `explicit_bzero` / `memset_s` / `SecureZeroMemory` abgesenkt
wird:

```verum
fn wipe(buf: &mut [Byte; 32]) {
    @intrinsic("verum.mem.zeroise", buf);
}
```

Ein stabiles Wrapper-Modul (`core.subtle.zeroize`) steht ganz oben auf der
Liste der Ergänzungen für dieses Modul — sobald es verfügbar ist, verkürzt
sich der Aufruf zu `zeroise(buf)`. Bis dahin ist das Intrinsik der
maßgebliche Weg, Geheimnisse zu löschen.

### Bewährte Praxis — gestaffelte Verteidigung {#best-practices-defence-in-depth}

- **Kurzlebige Geheimnisse.** Halten Sie Schlüssel so kurz wie möglich im
  Gültigkeitsbereich. Laden Sie sie unmittelbar vor der Verwendung aus dem
  Keystore und nullen Sie sie danach.
- **Kein Debug-Print.** Verweigern Sie die `Debug`-Formatierung für geheime
  Typen. Ein zukünftiges Attribut `@opaque_debug` wird dies statisch
  erzwingen.
- **Hardware-Keystores.** Für langlebige Schlüssel ist der ideale Ort der
  Speicher außerhalb des Prozessspeichers — ein Hardware Security Module
  (HSM), ein Plattform-KMS oder ein TPM-versiegelter Blob, der erst bei
  Verwendung entschlüsselt wird.
- **Drop-bei-Panik-Tücken vermeiden.** Eine Panik während `Drop` kann
  verhindern, dass das Nullen ausgeführt wird. Bevorzugen Sie
  [`ScopeGuard`](https://docs.verum-lang.org/docs/stdlib/runtime)-Muster,
  die beim Verlassen des Gültigkeitsbereichs in jedem Fall nullen.

---

## Beziehung zu anderen Modulen {#relationship-to-other-modules}

- [`mac/hmac`](/de/docs/stdlib/mac) — die HMAC-SHA-2-Familie. Verifizieren
  Sie Tags immer mit `constant_time_eq`.
- [`aead`](/de/docs/stdlib/security/aead) — AEAD-`decrypt` verwendet intern
  bereits `constant_time_eq`.
- [`ecc/x25519`](/de/docs/stdlib/security/ecc) — stützt sich für die
  Skalarerzeugung auf `verum.rng.fill_secure`.
- [`pq/ml_kem`](/de/docs/stdlib/security/pq) — ebenso für die
  Schlüsselerzeugung.

---

## Dateilayout {#file-layout}

| Datei | Rolle |
|---|---|
| `core/subtle/constant_time.vr` | Timing-sicherer Vergleich + Drei-Wege-Vergleich |
| `core/random/secure.vr` | Zufalls-Hilfsfunktionen auf Basis des Intrinsiks `verum.rng.fill_secure` |

## Referenzen {#references}

- [NIST SP 800-90A](https://csrc.nist.gov/publications/detail/sp/800-90a/rev-1/final) — Empfehlungen für Random-Bit-Generatoren
- [RFC 4086](https://datatracker.ietf.org/doc/html/rfc4086) — Anforderungen an Zufälligkeit für Sicherheit
- [Bernsteins Timing-Angriffs-Paper](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — der kanonische Cache-Timing-Angriff auf AES
- [`libsodium`-Designprinzipien](https://libsodium.gitbook.io/doc/)
- [Rust-Crate `subtle`](https://docs.rs/subtle/) — ähnliche Konstantzeit-Primitive für das Rust-Ökosystem
