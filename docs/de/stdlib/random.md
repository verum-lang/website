---
sidebar_position: 9
title: "random — sicher vs. deterministisch"
description: "Zwei Arten von Zufälligkeit unter einem Namen, sodass die Entscheidung einmalig und bewusst an der mount-Zeile getroffen wird."
status: partial
locale: "de"
canonicalId: "stdlib/random"
canonicalSha256: "69746090962eba86"
slug: "/de/docs/stdlib/random"
---

# `core.random` — Zufälligkeit, aufgeteilt nach ihrer Garantie {#core-random-randomness-split-by-the-guarantee-it-carries}

Hier leben zwei Arten von Zufälligkeit, und die falsche zu wählen ist ein
stilles, totales Versagen: Die Ausgabe sieht in einem Test und in einem Debugger
gleichermaßen zufällig aus. Sie stehen unter einem gemeinsamen Namen nebeneinander,
sodass die Entscheidung einmalig und bewusst an der `mount`-Zeile getroffen wird.

| Modul | Garantie | Einsatzbereich |
|---|---|---|
| `core.random.secure` | unvorhersagbar für einen Angreifer, der beliebig viele frühere Ausgaben gesehen hat | jede geheimhaltungsbedürftige Ziehung: Schlüssel, Nonces, IVs, Salts, Session-Tokens, Key-Share-Blinding, Reset-Tokens |
| `core.random.deterministic` | ein Seed reproduziert den gesamten Strom exakt | Monte-Carlo-Methoden, Simulationen, Property-Tests, Mischen (Shuffles), Tensor-Initialisierung |

## Die Auswahlregel {#the-choice-rule}

Wenn ein Angreifer den Wert nicht vorhersagen darf, verwenden Sie `secure`. Wenn ein Lauf
anhand eines Seeds wiederholbar sein muss, verwenden Sie `deterministic`. Nichts benötigt beides — eine
Ziehung, die unvorhersagbar sein muss, kann niemals reproduzierbar sein.

Geschwindigkeit ist kein Grund, zu `deterministic` zu greifen: Der Plattform-CSPRNG
kostet einen Systemaufruf amortisiert über einen Puffer, und jedes reale Protokoll zieht
weit weniger Zufallszahlen, als es hasht.

Wer einige Ausgaben von `deterministic` (PCG, XorShift128+,
SplitMix64) beobachtet, deckt dessen internen Zustand auf — genau das macht ihn für alles Geheime unbrauchbar
und zugleich für eine reproduzierbare Simulation so wertvoll.

## `core.random.secure` {#core-random-secure}

Jedes kryptografische Primitiv in dieser Bibliothek, das Zufälligkeit benötigt,
ruft die Laufzeit-Intrinsic `verum.rng.fill_secure` auf. Diese ist
plattformabhängig gebunden:

- **Linux / Android** → `getrandom(2)`-Syscall.
- **macOS / iOS** → `arc4random_buf` (ChaCha20-basierter CSPRNG).
- **Windows** → `BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`.
- **BSDs** → `getrandom(2)` oder `arc4random_buf`.

Dies sind die Kernel-/OS-CSPRNGs, neu gesät aus Hardware-Entropie
(RDRAND auf x86, `arch_get_random_*` auf ARM, PMU-Zufälligkeit, physische
Interrupts). Sie erfüllen die Anforderungen von `NIST SP 800-90B` an Zufallsbitgeneratoren.

### Wenn Sie Zufallsbytes benötigen {#when-you-need-random-bytes}

Meistens benötigen Sie keine — die High-Level-APIs übernehmen das:

- `X25519.generate_secret_key()` — nutzt den CSPRNG.
- `ml_kem_keygen(variant)` — nutzt den CSPRNG.
- `ml_dsa_sign(...)` — nutzt den CSPRNG für Hedged Signing.

Wenn Sie wirklich rohe Zufallsbytes benötigen (z. B. um eine Nonce für ein
Protokoll zu erzeugen, das die Bibliothek nicht direkt unterstützt):

```verum
fn generate_nonce() -> [Byte; 12] {
    let filled = @intrinsic("verum.rng.fill_secure", 12);
    let mut nonce: [Byte; 12] = [0; 12];
    let mut i = 0;
    while i < 12 { nonce[i] = filled[i]; i = i + 1; }
    nonce
}
```

Für den Regelfall stellt `core.random.secure` komfortable
Hilfsfunktionen bereit, die auf dieser Intrinsic aufbauen:

```verum
mount core.random.secure.{fill_secure, fill_secure_array};
mount core.collections.{List};

let mut nonce: [Byte; 12] = [0 as Byte; 12];
fill_secure_array<12>(&mut nonce);   // Form für feste Größe

let mut buf: List<Byte> = List.from_elem(0 as Byte, 32);
fill_secure(&mut buf);               // Form für dynamische Größe
```

Beide sind freie Funktionen in `core.random.secure`. Verwenden Sie
`List.from_elem(value, n)`, um eine Liste der Länge `n` zu erstellen; diese Länge ist es, die `fill_secure` befüllt (es liest
`buf.len()`, sodass eine mit `with_capacity` erzeugte Liste der Länge null leer
zurückkäme).

Verwenden Sie `fill_secure_array<N>` für einen Schlüssel oder eine Nonce fester Größe und übergeben Sie die
deklarierte Länge als `N`. Verwenden Sie `fill_secure` für eine Liste. Eine fehlgeschlagene OS-Entropie-Ziehung
beendet den Prozess, bevor eine der beiden Funktionen zum Aufrufer zurückkehren kann.
Schlüssel- und Nonce-Generatoren geben ihr Ergebnis daher erst dann frei, wenn alle
erforderlichen Ziehungen erfolgreich waren.

### Was NICHT verwendet werden darf {#what-not-to-use}

Verwenden Sie **niemals** `core.random.deterministic` oder einen anderen Userland-PRNG für
kryptografische Zwecke. Diese sind deterministisch, reproduzierbar und
auf Geschwindigkeit optimiert — perfekt für Simulationen und Tests, fatal für
Kryptografie.

Faustregel: **Wenn die Ausgabe jemals als Schlüssel,
Nonce, IV, Salt oder Signatur-Zufallswert verwendet werden soll**, muss sie aus
`verum.rng.fill_secure` stammen.

### Fehler bleiben nicht still {#failure-is-not-silent}

Eine Anfrage nach sicherer Zufälligkeit gelingt entweder, oder der Prozess hält an.
Es gibt bewusst keinen PRNG-Fallback und keinen „Best-Effort“-Pfad: Ein
Aufrufer fordert sichere Zufälligkeit an, weil ein Schlüssel, eine Nonce, ein Salt oder ein Session-Token
davon abhängt, und eine erratbare Antwort ist schlimmer als gar keine Antwort —
sie versagt still, besteht jeden Test und wird eher von einem Angreifer gefunden
als von uns.

## `core.random.deterministic` {#core-random-deterministic}

Reproduzierbare Generatoren (PCG, XorShift128+, SplitMix64) und
Wahrscheinlichkeitsverteilungen (Gleich-, Normal-, Exponentialverteilung) sowie Misch- und
Permutationswerkzeuge. In reinem Verum geschrieben; ein `RandomKey` macht einen
Strom funktional und parallelisierbar.

## Siehe auch {#see-also}

- [`core.subtle`](/de/docs/stdlib/subtle) — Konstantzeit-Vergleich und Nullung (Zeroization)
- [`core.hash`](/de/docs/stdlib/hash) — Digests, gruppiert nach Garantie
