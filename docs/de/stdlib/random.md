---
sidebar_position: 9
title: "random — sicher vs. deterministisch"
description: "Zwei Arten von Zufälligkeit unter einem Namen, sodass die Wahl einmalig und bewusst in der mount-Zeile getroffen wird."
locale: "de"
canonicalId: "stdlib/random"
canonicalSha256: "7129fac76f0ea2a4"
slug: "/de/docs/stdlib/random"
---

# `core.random` — Zufälligkeit, aufgeteilt nach ihrer Garantie {#core-random-randomness-split-by-the-guarantee-it-carries}

Hier leben zwei Arten von Zufälligkeit, und die Wahl der falschen ist ein
stiller, vollständiger Fehlschlag: Die Ausgabe sieht in einem Test und in
einem Debugger gleichermaßen zufällig aus. Sie liegen unter einem Namen Seite
an Seite, sodass die Wahl einmalig und bewusst in der `mount`-Zeile
getroffen wird.

| Modul | Garantie | Verwendung für |
|---|---|---|
| `core.random.secure` | unvorhersagbar für einen Angreifer, der beliebig viele vorherige Ausgaben gesehen hat | jede geheimnistreibende Ziehung: Schlüssel, Nonces, IVs, Salts, Session-Tokens, Key-Share-Blinding, Reset-Tokens |
| `core.random.deterministic` | ein Seed reproduziert den gesamten Strom exakt | Monte Carlo, Simulation, Property-Tests, Mischen, Tensor-Initialisierung |

## Die Auswahlregel {#the-choice-rule}

Wenn ein Angreifer den Wert nicht vorhersagen darf, verwenden Sie `secure`. Wenn ein Lauf
anhand eines Seeds wiederholbar sein muss, verwenden Sie `deterministic`. Nichts benötigt
beides — eine Ziehung, die unvorhersagbar sein muss, kann niemals reproduzierbar sein.

Geschwindigkeit ist kein Grund, zu `deterministic` zu greifen: Der Plattform-CSPRNG
kostet einen einzigen Syscall, amortisiert über einen Puffer, und jedes reale Protokoll
zieht weit weniger Zufälligkeit, als es hasht.

Das Beobachten einiger Ausgaben von `deterministic` (PCG, XorShift128+,
SplitMix64) offenbart dessen internen Zustand, was es für alles Geheime
unbrauchbar macht — und genau das macht es für eine reproduzierbare
Simulation nützlich.

## `core.random.secure` {#core-random-secure}

Jedes kryptographische Primitiv in dieser Bibliothek, das Zufälligkeit benötigt,
ruft das Laufzeit-Intrinsic `verum.rng.fill_secure` auf. Dieses ist plattformspezifisch
angebunden:

- **Linux / Android** → `getrandom(2)`-Syscall.
- **macOS / iOS** → `arc4random_buf` (ChaCha20-gestützter CSPRNG).
- **Windows** → `BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`.
- **BSDs** → `getrandom(2)` oder `arc4random_buf`.

Dies sind die Kernel-/Betriebssystem-CSPRNGs, nachgesät aus Hardware-Entropie
(RDRAND auf x86, `arch_get_random_*` auf ARM, PMU-Zufälligkeit, physische
Interrupts). Sie erfüllen die Anforderungen an Zufallsbitgeneratoren nach
`NIST SP 800-90B`.

### Wenn Sie Zufallsbytes benötigen {#when-you-need-random-bytes}

Meistens brauchen Sie sie nicht — die High-Level-APIs übernehmen das:

- `X25519.generate_secret_key()` — verwendet den CSPRNG.
- `ml_kem_keygen(variant)` — verwendet den CSPRNG.
- `ml_dsa_sign(...)` — verwendet den CSPRNG für abgesichertes Signieren.

Wenn Sie wirklich rohe Zufallsbytes benötigen (z. B. zum Erzeugen einer Nonce für ein
Protokoll, das die Bibliothek nicht direkt unterstützt):

```verum
fn generate_nonce() -> [Byte; 12] {
    let filled = @intrinsic("verum.rng.fill_secure", 12);
    let mut nonce: [Byte; 12] = [0; 12];
    let mut i = 0;
    while i < 12 { nonce[i] = filled[i]; i = i + 1; }
    nonce
}
```

Für den Regelfall stellt `core.random.secure` ergonomische Helfer
bereit, die auf dem Intrinsic aufbauen:

```verum
mount core.random.secure.{fill_secure, fill_secure_array};
mount core.collections.{List};

let mut nonce: [Byte; 12] = [0 as Byte; 12];
fill_secure_array<12>(&mut nonce);   // Form mit fester Größe

let mut buf: List<Byte> = List.from_elem(0 as Byte, 32);
fill_secure(&mut buf);               // Form mit dynamischer Größe
```

Beide sind freie Funktionen in `core.random.secure`. Verwenden Sie
`List.from_elem(value, n)`, um eine Liste der Länge `n` zu konstruieren,
und genau diese Länge befüllt `fill_secure` (es liest `buf.len()`, sodass
eine mit `with_capacity` erzeugte Liste der Länge null leer zurückkäme).

Verwenden Sie `fill_secure_array<N>` für einen Schlüssel oder eine Nonce fester Größe
und geben Sie deren deklarierte Länge als `N` an. Verwenden Sie `fill_secure` für eine
Liste. Eine fehlgeschlagene Entropieziehung des Betriebssystems beendet den Prozess, bevor
eine der beiden Funktionen zu ihrem Aufrufer zurückkehren kann. Schlüssel- und
Nonce-Generatoren geben ihr Ergebnis daher erst bekannt, nachdem alle erforderlichen
Ziehungen erfolgreich waren.

### Was NICHT verwendet werden darf {#what-not-to-use}

Verwenden Sie **nicht** `core.random.deterministic` oder irgendeinen anderen
Userland-PRNG für kryptographische Zwecke. Diese sind deterministisch, reproduzierbar,
auf Geschwindigkeit optimiert — perfekt für Simulation und Tests, verhängnisvoll für
Kryptographie.

Faustregel: **Wenn die Ausgabe jemals als Schlüssel, Nonce, IV, Salt oder
Signaturzufälligkeit verwendet wird**, muss sie von `verum.rng.fill_secure` stammen.

### Fehler bleiben nicht still {#failure-is-not-silent}

Eine Anfrage nach sicherer Zufälligkeit gelingt entweder, oder der Prozess hält an.
Es gibt bewusst keinen PRNG-Fallback und keinen „Best-Effort“-Pfad: Ein Aufrufer
bittet um sichere Zufälligkeit, weil ein Schlüssel, eine Nonce, ein Salt oder ein
Session-Token davon abhängt, und eine erratbare Antwort ist schlimmer als gar keine
Antwort — sie versagt still, besteht jeden Test und wird eher von einem Angreifer
gefunden als von uns.

## `core.random.deterministic` {#core-random-deterministic}

Reproduzierbare Generatoren (PCG, XorShift128+, SplitMix64) und
Wahrscheinlichkeitsverteilungen (gleichförmig, normal, exponentiell) sowie
Hilfsmittel zum Mischen und Permutieren. In reinem Verum geschrieben; ein
`RandomKey` macht einen Strom funktional und parallelisierbar.

## Siehe auch {#see-also}

- [`core.subtle`](/de/docs/stdlib/subtle) — Vergleich in konstanter Zeit und Nullung (Zeroization)
- [`core.hash`](/de/docs/stdlib/hash) — Digests, gruppiert nach Garantie
