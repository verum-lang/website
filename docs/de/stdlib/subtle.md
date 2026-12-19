---
sidebar_position: 8
title: "subtle — Konstantzeit-Operationen, Nullung"
description: Operationen, die dadurch definiert sind, was die Maschine NICHT tun darf – Zeitverhalten preisgeben oder ein Löschen wegoptimieren.
status: partial
locale: "de"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/de/docs/stdlib/subtle"
---

# `core.subtle` — Operationen, definiert durch das, was NICHT geschehen darf {#core-subtle-operations-defined-by-what-must-not-happen}

Gewöhnlicher Code wird durch den Wert spezifiziert, den er berechnet. Die
Operationen hier werden dadurch spezifiziert, was während seiner Berechnung
**nicht** geschehen darf — weshalb eine offensichtlich wirkende Umschreibung sie
stillschweigend zerstört.

* `constant_time` — Vergleiche und Auswahlen, deren Laufzeit nicht von geheimen
  Daten abhängt. `==` auf zwei Byte-Strings bricht beim ersten Unterschied ab,
  sodass seine Laufzeit die Länge des übereinstimmenden Präfixes verrät: genug, um
  ein MAC-Tag Byte für Byte zu fälschen.
* `zeroize` — Löschvorgänge, die die Optimierung überleben. Ein Compiler darf
  einen Schreibzugriff in Speicher löschen, der nie wieder gelesen wird — genau
  das Muster beim Löschen eines Schlüssels vor der Freigabe.

Zufallszahlen befinden sich in [`core.random`](/de/docs/stdlib/random), wo die
Wahl zwischen einem CSPRNG (`core.random.secure`) und einem reproduzierbaren
Generator (`core.random.deterministic`) explizit in der `mount`-Zeile getroffen
wird.

Hier befinden sich zwei kleine Primitive, die jedes kryptografische Programm
benötigt — die naive Alternative (reguläres `==` oder ein einfaches Leeren, das
durch Dead-Store-Elimination entfernt wird) besteht gewöhnliche Tests, während
sie in der Produktion Geheimnisse preisgibt.

## Warum diese beiden? {#why-these-two}

| Bedarf | Naive Alternative, die scheitert | Was stattdessen zu verwenden ist |
|---|---|---|
| Einen geheimen Byte-Slice mit einem vom Benutzer gelieferten vergleichen | `==` | [`constant_time_eq`](#constant-time-equality) |
| Geheime Bytes oder `Text` vor dem Drop aus dem Speicher löschen | `= 0` / einfaches `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

Das Grundmotiv: Jede Alternative sieht richtig aus, läuft in Tests durch, gibt
aber in der Produktion Geheimnisse preis, wenn sie praktischen Angriffen
ausgesetzt wird.

---

## Konstantzeit-Gleichheit {#constant-time-equality}

### Das Problem {#the-problem}

Angenommen, Sie verifizieren ein an eine Anfrage angehängtes HMAC-Tag. Die naive
Prüfung:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Auf modernen CPUs bricht `==` auf Byte-Slices bei der ersten Abweichung kurz ab.
Die Zeit, die diese Funktion benötigt, ist proportional zur Länge des
übereinstimmenden Präfixes:

- 0 übereinstimmende Bytes → ~1 ns.
- 1 übereinstimmendes Byte → ~2 ns.
- 2 übereinstimmende Bytes → ~3 ns.
- …

Ein Angreifer, der die Antwortzeit über viele Testanfragen misst, lernt das Tag
Byte für Byte, beginnend mit dem ersten Byte und fortschreitend. Ein 32-Byte-MAC
(256 Bit Sicherheit) fällt in etwa 32 × 256 = 8192 Testanfragen an einen
entfernten Server — praktisch durchführbar.

Dieser Angriff ist nicht theoretisch. Die [Wiederherstellung des Xbox-360-Signaturschlüssels](https://www.youtube.com/watch?v=9Jrht_UwA7o),
der [Lucky-13-TLS-Angriff](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack)
und die [Timing-Angriffe auf OpenSSL ECDSA](https://eprint.iacr.org/2018/367)
nutzen alle dieselbe Klasse von Timing-Seitenkanälen.

### Die Lösung {#the-fix}

`constant_time_eq(a, b)` benötigt unabhängig davon, wo die erste Abweichung liegt,
dieselbe Zeitspanne. Die Implementierung:

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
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

1. **Kein vorzeitiger Abbruch.** Die Schleife durchläuft in jedem Fall `a.len()`
   Iterationen.
2. **XOR-Akkumulation in `diff`.** `diff` ist genau dann `0`, wenn jedes Byte
   übereinstimmt. Das Auslesen von `diff == 0` am Ende ist der einzige Punkt, an
   dem das Ergebnis die Konstantzeit-Domäne verlässt.
3. **Die Längenprüfung ist NICHT geheim.** Der Angreifer kennt die Länge seines
   eigenen Testwerts bereits (er hat ihn übermittelt), sodass eine frühe Rückkehr
   bei Längenabweichung nichts verrät, was er nicht ohnehin schon wusste.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Gibt genau dann true zurück, wenn beide Slices gleich lang sind UND jedes Byte
/// übereinstimmt. Die Laufzeit beträgt unabhängig vom Eingabeinhalt O(n).
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Drei-Wege-Vergleich (-1 / 0 / +1 wie strcmp) — in konstanter Zeit.
/// Wird vom MPI-Vergleich in Big-Integer-Kryptoprimitiven verwendet.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

Das Attribut `@verify(constant_time)` ist eine Anweisung an das Codegen-Backend,
jede Optimierung **abzulehnen**, die datenabhängige Verzweigungen oder
Speicherzugriffe wieder einführen würde. Produktions-Builds mit dieser Annotation
erzwingen die Bedingung zur Kompilierzeit.

### Wann verwenden — immer, wenn Sie Geheimnisse vergleichen {#when-to-use-every-time-you-compare-secrets}

Verwenden Sie immer `constant_time_eq` (niemals `==`), wenn Sie:

- Ein HMAC- / Poly1305- / HKDF-Ausgabe-Tag verifizieren.
- Ein AEAD-Tag mit einem berechneten Wert vergleichen (das `decrypt` des AEADs
  selbst tut dies intern; wenn Sie eigene kombinierte Kryptografie schreiben,
  müssen Sie das ebenfalls tun).
- Die „Ganzzahlkomponenten“ einer ECDSA- / Ed25519- / ML-DSA-Signatur gegen ein
  erwartetes Muster prüfen.
- Passwörter verifizieren (obwohl für Passwörter *Passwort-Hashing* wie Argon2
  geeigneter ist als HMAC).
- Zertifikatsfingerabdrücke prüfen.
- Ein beliebiges kryptografisches Geheimnis vergleichen (Session-Schlüssel,
  Bearer-Token, …).

### Wann NICHT verwenden {#when-not-to-use}

- Für **nicht-geheime Daten** — Dateipfade, URLs, Header-Namen,
  Protokollbezeichner. `==` ist in Ordnung und schneller.
- Für **längenpräfix-validierte** opake Blobs, bei denen die Länge selbst ein
  Geheimnis ist — polstern Sie in diesem Fall zunächst die Eingaben auf eine
  gemeinsame Größe auf und vergleichen Sie dann.

### Kurzbeispiel — Signieren eines Cookies {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ NICHT `expected == *tag`
}
```

### Beispiel — Verifizieren eines AEAD-Tags (wird für Sie erledigt) {#example-verifying-an-aead-tag-done-for-you}

Die High-Level-AEAD-APIs (`Aes128Gcm.decrypt`, `ChaCha20Poly1305.decrypt`) nutzen
intern bereits `constant_time_eq`. Sie müssen es nur dann aufrufen, wenn Sie
unterhalb der AEAD-Schicht arbeiten.

### Algorithmus — warum `diff == 0` sicher ist {#algorithm-why-diff-0-is-safe}

Die Prüfung `diff == 0` am Ende erzeugt einen `Bool` aus einer 32-Bit-Ganzzahl.
Auf den meisten CPU-Architekturen kompilieren `CMP` + `SETE` dies zu einer
einzigen verzweigungsfreien Instruktion. Auf Architekturen, auf denen der
Compiler einen bedingten Sprung einfügen könnte, veranlasst das Attribut
`@verify(constant_time)` das Codegen zur Absenkung auf Bitmanipulation
(`diff |= (diff >> 16); diff |= (diff >> 8); …`), um verzweigungsfrei zu bleiben.

---

## Zeroise — Geheimnisse aus dem Speicher löschen {#zeroise-clearing-secrets-from-memory}

### Das Problem {#the-problem-1}

Wenn ein geheimnistragender Wert (ein privater Schlüssel, ein Session-Schlüssel,
ein Passwort) den Gültigkeitsbereich verlässt, verbleiben die Bytes im Speicher,
bis etwas anderes sie überschreibt. Ausgelagerter Speicher kann über Swap auf die
Festplatte gelangen; Core-Dumps können ihn erfassen; ein Post-Mortem-Angreifer
(forensische Analyse eines beschlagnahmten Geräts) kann sie wiederherstellen.

Ein naives `buf = [0; 32]` hilft nicht — ein kluger optimierender Compiler erkennt,
dass `buf` nie wieder gelesen wird, und entfernt das Leeren vollständig als
„Dead-Store-Elimination“. Dieses Problem hat kryptografischen Code in jeder
Sprache getroffen — OpenSSL musste `OPENSSL_cleanse` einführen, libsodium hat
`sodium_memzero`, Rust hat das `zeroize`-Crate.

### Die Lösung {#the-fix-1}

Eine `zeroise`-Funktion, die:

1. Nullen in den Speicher schreibt.
2. Einen für den Compiler sichtbaren Seiteneffekt hat, der DSE verhindert.
3. Idealerweise einen plattformspezifischen Syscall (`explicit_bzero`,
   `memset_s`, `SecureZeroMemory`) nutzt, sofern verfügbar.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` leitet über das Compiler-Intrinsic `secure_zero` weiter,
das auf ein volatiles LLVM-`memset` (`llvm.memset.p0.i64(..., i1 true)`)
abgesenkt wird. Da der Schreibvorgang volatil ist, bewahren Optimierungspässe
einschließlich Dead-Store-Elimination und `MemCpyOpt` ihn über `-O0` bis `-O3`
und LTO hinweg.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Nullt einen Byte-Slice über volatiles memset. Leere Slices sind ein No-Op.
public fn secure_zero(slice: &mut [Byte]);

/// Ersetzt jedes Byte in `text` durch NUL unter Beibehaltung der Byte-Länge.
/// Eigener Speicher wird mit volatilen Schreibvorgängen gelöscht; literalgestützter
/// oder geteilter Speicher wird durch einen neuen nullgefüllten Puffer ersetzt.
public fn secure_zero_text(text: &mut Text);

/// Nullt `n` Bytes bei `ptr` über volatiles memset.
/// Sicherheit: `ptr` muss ungleich null sein und auf einen beschreibbaren,
/// exklusiv genutzten Bereich von mindestens `n` Bytes zeigen.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Kurzbeispiel — Löschen eines temporären Schlüsselpuffers {#quick-example-wiping-a-temporary-key-buffer}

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

Wesentliche Invarianten und Fallstricke:

- **Gibt keinen Speicher frei.** `secure_zero` überschreibt Bytes direkt an Ort
  und Stelle und gibt den Container nicht frei. Geben Sie den Wert nach dem
  Löschen frei bzw. lassen Sie ihn droppen.
- **Deckt nur den übergebenen Puffer ab.** Kopien, die vor dem Aufruf von
  `secure_zero` oder `secure_zero_text` erstellt wurden, behalten ihre
  ursprünglichen Bytes.
- **Überschreiben in konstanter Zeit.** Jedes Byte des Slices wird ohne
  datenabhängige Verzweigungen geschrieben.

### Bewährte Verfahren — gestaffelte Verteidigung {#best-practices-defence-in-depth}

- **Kurzlebige Geheimnisse.** Halten Sie Schlüssel so kurz wie möglich im
  Gültigkeitsbereich. Laden Sie sie unmittelbar vor der Verwendung aus dem
  Keystore und nullen Sie sie danach.
- **Kein Debug-Print.** Verweigern Sie die `Debug`-Formatierung für geheime Typen.
  Ein zukünftiges Attribut `@opaque_debug` wird dies statisch erzwingen.
- **Hardware-Keystores.** Für langlebige Schlüssel ist der ideale Ort gar nicht
  erst der Prozessspeicher — Hardware-Sicherheitsmodul (HSM), Plattform-KMS oder
  ein TPM-versiegelter Blob, der nur bei Verwendung entschlüsselt wird.
- **Drop-on-Panic-Eigenheiten vermeiden.** Ein Panic während des Drops kann
  verhindern, dass die Nullung ausgeführt wird. Bevorzugen Sie
  [`ScopeGuard`](/de/docs/stdlib/runtime)-Muster, die beim Verlassen des
  Gültigkeitsbereichs in jedem Fall nullen.

---

## Beziehung zu anderen Modulen {#relationship-to-other-modules}

- [`mac/hmac`](/de/docs/stdlib/mac) — die HMAC-SHA-2-Familie.
  Verifizieren Sie Tags immer mit `constant_time_eq`.
- [`aead`](/de/docs/stdlib/security/aead) — AEAD-Decrypt nutzt intern bereits
  `constant_time_eq`.
- [`random`](/de/docs/stdlib/random) — kryptografisch sichere und
  deterministische Zufallsgeneratoren (`core.random.secure` /
  `core.random.deterministic`).

---

## Dateiaufbau {#file-layout}

| Datei | Rolle |
|---|---|
| `core/subtle/mod.vr` | Dachmodul, das `constant_time` und `zeroize` re-exportiert |
| `core/subtle/constant_time.vr` | Timing-sichere Gleichheit (`constant_time_eq`) und Drei-Wege-Vergleich (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Volatiles Speicherlöschen (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## Referenzen {#references}

- [Bernsteins Timing-Angriff-Paper](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — der kanonische Cache-Timing-Angriff auf AES
- [`libsodium`-Designprinzipien](https://libsodium.gitbook.io/doc/)
- [Rust-Crate `subtle`](https://docs.rs/subtle/) — ähnliche Konstantzeit-Primitive für das Rust-Ökosystem
