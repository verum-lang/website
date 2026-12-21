---
sidebar_position: 9
title: "random — sicher vs. deterministisch"
description: "Zwei Arten von Zufälligkeit unter einem Namen, sodass die Entscheidung einmalig und bewusst an der mount-Zeile getroffen wird."
status: partial
locale: "de"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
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

`core.random.secure` bezieht Entropie aus dem Betriebssystem-CSPRNG über die
Laufzeit-VBC-Zufallsoperationen (`RandomU64`, bereitgestellt über
`@intrinsic("random_u64")`, sowie `RandomFloat`). Sowohl die Tier-0-Interpretation
als auch Tier 1 AOT senken diese Ziehungen über eine einzige geprüfte
OS-CSPRNG-Instanz ab:

- **Linux** → direkter `getrandom(2)`-Syscall mit Wiederholung bei `EINTR` (ohne libc).
- **macOS** → `getentropy(3)` über `libSystem`.
- **Windows** → `BCryptGenRandom` (Tier 0) / `ProcessPrng` (Tier 1 AOT).
- **Andere Ziele** → Prozessabbruch (kein zeitgesäter oder Userland-PRNG-Fallback).

Gleitkommaziehungen extrahieren ein gleichverteiltes IEEE-754-`Float` in
`[0.0, 1.0)` aus den oberen 53 Bits eines kryptografischen 64-Bit-Worts
(`(bits >> 11) * 2^-53`), sodass jeder darstellbare dyadische Wert in
`[0.0, 1.0)` gleich wahrscheinlich ist und Rundung niemals `1.0` erzeugt.
Bereichsskalierte `RandomFloat`-Ziehungen validieren numerische
`Float`/`Int`-Grenzen (nicht-numerische Operanden werden mit einer
Typunverträglichkeit abgelehnt) und bewahren die Gleitkomma-Registertypisierung
sowohl im Interpreter als auch in der nativen Codegenerierung.

Systemnaher Laufzeit- und Allokatorcode, der eine fehlbare Ziehung in einen
Byte-Slice benötigt (etwa die Initialisierung der Heap-Zeigerkodierungsschlüssel
in `core.mem.init_encoding_keys`), ruft
`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>` auf.
Unter Linux nutzt dies direkte `getrandom(2)`-Syscalls; unter Windows ruft es
`BCryptGenRandom` auf; unter macOS teilt es den Puffer in 256-Byte-Blöcke über
`core.sys.darwin.libsystem.safe_getentropy(buf, len)`, das sowohl in Tier 0 als
auch in Tier 1 AOT über `@intrinsic("sys_getentropy", buf, len)` dispatcht
(mit Prüfung von `0 <= len <= 256` und nicht-nullem `buf` für `len > 0`). In
Tier 1 AOT nutzt `verum_sys_getentropy` echte OS-Entropie nach Ziel-Triple —
Darwin `getentropy` + `__error`, Linux direkte Inline-`SYS_GETRANDOM`-Syscall-Schleife
mit Wiederholung bei `-EINTR`, Windows `ProcessPrng` und `-ENOSYS` auf nicht
unterstützten Zielen — ohne Nullfüll-Stub und ohne libc außerhalb dokumentierter
Betriebssystem-ABIs.

Diese Betriebssystem-CSPRNGs werden aus Hardware-Entropie neu gesät
(RDRAND auf x86, `arch_get_random_*` auf ARM, PMU-Zufälligkeit, physische
Interrupts) und erfüllen die Anforderungen von `NIST SP 800-90B` an Zufallsbitgeneratoren.

### Wenn Sie Zufallsbytes benötigen {#when-you-need-random-bytes}

Meistens benötigen Sie keine — die High-Level-APIs übernehmen das:

- `X25519.generate_secret_key()` — nutzt den CSPRNG.
- `ml_kem_keygen(variant)` — nutzt den CSPRNG.
- `ml_dsa_sign(...)` — nutzt den CSPRNG für Hedged Signing.

Wenn Sie rohe Zufallsbytes direkt benötigen (z. B. um eine Nonce für ein
eigenes Protokoll zu erzeugen), verwenden Sie die Hilfsfunktionen in
`core.random.secure`:

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // Form für feste Größe
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // In-place-Befüllung dynamischer Größe

let salt: List<Byte> = secure_random_bytes(16); // allokierende Komfortfunktion
```

Alle drei sind freie Funktionen in `core.random.secure`. Verwenden Sie
`List.from_elem(value, n)`, um eine Liste der Länge `n` zu erstellen; diese Länge ist es, die `fill_secure` befüllt (es liest
`buf.len()`, sodass eine mit `with_capacity` erzeugte Liste der Länge null leer
zurückkäme).

Verwenden Sie `fill_secure_array<N>` für einen Schlüssel oder eine Nonce fester Größe und übergeben Sie die
deklarierte Länge als `N`. Verwenden Sie `fill_secure` zum Befüllen einer vorhandenen Liste oder
`secure_random_bytes(n)` zum Allokieren einer neuen `List<Byte>` mit `n` sicheren Zufallsbytes. Eine fehlgeschlagene OS-Entropie-Ziehung
beendet den Prozess, bevor eine dieser Funktionen zum Aufrufer zurückkehren kann.
Schlüssel- und Nonce-Generatoren geben ihr Ergebnis daher erst dann frei, wenn alle
erforderlichen Ziehungen erfolgreich waren.

### Was NICHT verwendet werden darf {#what-not-to-use}

Verwenden Sie **niemals** `core.random.deterministic` oder einen anderen Userland-PRNG für
kryptografische Zwecke. Diese sind deterministisch, reproduzierbar und
auf Geschwindigkeit optimiert — perfekt für Simulationen und Tests, fatal für
Kryptografie.

Faustregel: **Wenn die Ausgabe jemals als Schlüssel,
Nonce, IV, Salt oder Signatur-Zufallswert verwendet werden soll**, muss sie aus
`core.random.secure` stammen (oder aus `core.sys.common.random_bytes` für
systemnahe, fehlbare OS-Entropie-Ziehungen).

### Fehler bleiben nicht still {#failure-is-not-silent}

Eine Anfrage nach sicherer Zufälligkeit gelingt entweder, oder der Prozess hält an.
Es gibt bewusst keinen PRNG-Fallback und keinen „Best-Effort“-Pfad: Ein
Aufrufer fordert sichere Zufälligkeit an, weil ein Schlüssel, eine Nonce, ein Salt oder ein Session-Token
davon abhängt, und eine erratbare Antwort ist schlimmer als gar keine Antwort —
sie versagt still, besteht jeden Test und wird eher von einem Angreifer gefunden
als von uns.

### Bytecode-Wire-Kodierung und geprüfte vorzeichenlose Arithmetik {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **Mit `0xFF` eingeleiteter Wire-Umschlag.** `RandomU64` und `RandomFloat`
  werden im längenpräfigierten, mit `0xFF` eingeleiteten
  Extended-Opcode-Umschlag kodiert, und der Decoder lehnt überschüssige
  Operanden-Bytes innerhalb eines Umschlags ab. Veraltete unescapte reine
  RNG-Opcodes bleiben ausschließlich zur Migration dekodierbar und werden vor
  der Ausführung abgelehnt, bis sie neu kodiert wurden.
- **Geprüfte vorzeichenlose Division und Modulo.** Sowohl im VBC-Interpreter
  als auch im nativen AOT-Lowering prüfen vorzeichenlose Ganzzahldivision und
  Modulo (`UDivI` und `UModI`) die Operandentypen über Inline-Ganzzahlen,
  geboxte 64-Bit-Ganzzahlen und 128-Bit-Ganzzahlen hinweg. Beim Mischen einer
  schmalen vorzeichenlosen 64-Bit-Ganzzahl mit einem 128-Bit-Operanden wird
  das 64-Bit-Bitmuster mit Nullen erweitert (Bit 63 bleibt erhalten, statt
  vorzeichenerweitert zu werden), nicht-ganzzahlige Operanden lösen einen
  Typfehler aus, und ein Divisor von null löst sauber eine Division durch null
  aus.

## `core.random.deterministic` {#core-random-deterministic}

Reproduzierbare Generatoren (PCG, XorShift128+, SplitMix64) und
Wahrscheinlichkeitsverteilungen (Gleich-, Normal-, Exponentialverteilung) sowie Misch- und
Permutationswerkzeuge. In reinem Verum geschrieben; ein `RandomKey` macht einen
Strom funktional und parallelisierbar.

## Siehe auch {#see-also}

- [`core.subtle`](/de/docs/stdlib/subtle) — Konstantzeit-Vergleich und Nullung (Zeroization)
- [`core.hash`](/de/docs/stdlib/hash) — Digests, gruppiert nach Garantie
