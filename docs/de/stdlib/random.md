---
sidebar_position: 9
title: "random — sicher vs. deterministisch"
description: "Kryptografisch sichere OS-Entropie (core.random.secure), über den Mount-Pfad getrennt von reproduzierbaren funktionalen und zustandsbehafteten PRNGs sowie Wahrscheinlichkeitsverteilungen (core.random.deterministic)."
status: partial
status_detail: "OS-CSPRNG-Hilfsfunktionen (core.random.secure) sowie deterministische PRNGs, Verteilungen, Permutationen und Mischen (core.random.deterministic) sind unter dem Interpreter über core-tests/random/{secure,deterministic} und core-tests/math/random abgedeckt; plattformübergreifende native AOT-Parität bleibt nachverfolgt."
locale: "de"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/de/docs/stdlib/random"
---

# `core.random` — Kryptografische und deterministische Zufälligkeit {#core-random-cryptographic-and-deterministic-randomness}

`core.random` liegt auf **Ring 1.5 (byte-primitive)** und teilt Zufälligkeit
bewusst in zwei Submodule **ohne Wurzel-Re-Exporte** auf, wodurch jeder Aufrufer
gezwungen ist, seine Sicherheitsgarantie an der `mount`-Zeile zu deklarieren:

## Auswahl eines Zufallsmoduls {#choosing-a-randomness-module}

| Modul | Garantie | Seedbar / reproduzierbar | Fehlerverhalten | Einsatzbereich |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Unvorhersagbar für einen Angreifer, der beliebig viele frühere Ausgaben beobachtet (OS-CSPRNG). | Nein | Fail-closed: Prozess bricht ab, falls OS-Entropie fehlschlägt (fällt niemals auf einen PRNG zurück). | Schlüssel, Nonces, IVs, Salts, Session-Tokens, Key-Share-Blinding, Passwort-Reset-Tokens. |
| `core.random.deterministic` | Exakte Strom-Reproduktion aus einem expliziten `UInt64`-Seed; funktionale teilbare Schlüssel für parallele Tasks. | Ja | Reine Berechnung (Assertions bei ungültigen Verteilungsparametern). | Monte-Carlo-Simulationen, Property-Tests, Spiele, Shuffles, reproduzierbare numerische Stichproben. |

:::warning{title="Die Auswahlregel"}
Wenn ein Angreifer die Ausgabe nicht vorhersagen darf, verwenden Sie `core.random.secure`. Wenn ein Lauf aus einem Seed reproduziert werden muss, verwenden Sie `core.random.deterministic`. Schon das Beobachten weniger Ausgaben von `XorShift128` oder `PCG` legt deren internen Zustand offen — verwenden Sie `core.random.deterministic` niemals für Schlüssel, Nonces, Salts oder Tokens.
:::

## Schnellstart {#quick-start}

Ziehen Sie unvorhersagbare Ganzzahlen aus dem OS-CSPRNG über `core.random.secure` und erstellen Sie reproduzierbare geseedete Streams oder unabhängige PCG-Substreams über `core.random.deterministic`:

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — Betriebssystem-CSPRNG {#core-random-secure-operating-system-csprng}

`core.random.secure` füllt Bytepuffer direkt aus dem Plattform-CSPRNG über
`@intrinsic("random_u64")` (sowie die Laufzeitoperationen `RandomU64` /
`RandomFloat` in VBC):

- **Linux:** direkter `getrandom(2)`-Syscall mit Wiederholung bei `EINTR` (ohne libc).
- **macOS:** `getentropy(3)` über `libSystem`.
- **Windows:** `BCryptGenRandom` (Interpreter) / `ProcessPrng` (natives AOT).
- **Nicht unterstützte Zielplattformen:** sofortiger Prozessabbruch (kein uhrzeitbasierter oder Userland-Fallback).

Low-Level-Laufzeitcode, der eine fehlbare Byte-Slice-Ziehung benötigt,
verwendet `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Sichere API-Referenz {#secure-api-reference}

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Überschreibt alle `buf.len()` Bytes direkt an Ort und Stelle mit frischen OS-CSPRNG-Bytes. Listen der Länge null sind ein No-op (verwenden Sie `List.from_elem(0_u8, n)`, nicht `List.with_capacity(n)` allein). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Überschreibt ein auf dem Stack allokiertes Byte-Array fester Größe mit `buf.len()` CSPRNG-Bytes. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Überschreibt ein beliebiges veränderliches Byte-Slice (oder Teil-Slice) direkt an Ort und Stelle mit frischen OS-CSPRNG-Bytes. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Allokiert und gibt eine frische `List<Byte>` aus `n` CSPRNG-Bytes zurück (gibt bei `n <= 0` eine leere `List` zurück). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Zieht eine einzelne kryptografisch sichere vorzeichenlose Ganzzahl aus dem OS-CSPRNG. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Zieht eine kryptografisch sichere, verzerrungsfreie Ganzzahl gleichverteilt in `[0, bound)` per Rejection Sampling (gibt `0_u64` zurück, wenn `bound <= 1_u64`). |

High-Level-Kryptografie-APIs (`X25519.generate_secret_key()`, `ml_kem_keygen`,
`ml_dsa_sign`) schöpfen intern aus dem CSPRNG; rufen Sie `core.random.secure`
direkt auf, wenn Sie eigene Nonces, Salts oder Tokens erzeugen:

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Laufzeit-, Hardware-Entropie- und Wire-Encoding-Garantien {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **Hardware-gestützte OS-CSPRNGs:** Die Plattform-CSPRNGs re-seeden aus Hardware-Entropiequellen (RDRAND auf x86, ARM-Entropieinstruktionen und OS-Interrupt-Pools) und erfüllen die Anforderungen von NIST SP 800-90B.
- **Gleichverteilte IEEE-754-Float-Ziehungen:** Laufzeit-`RandomFloat`-Ziehungen berechnen `(bits >> 11) * 2^-53` aus 53 kryptografischen Bits, sodass jeder darstellbare dyadische Wert in `[0.0, 1.0)` gleichverteilt ist und Rundung niemals `1.0` ergibt. Bereichsskalierte Ziehungen validieren numerische Grenzen sowohl im Interpreter als auch bei der nativen AOT-Absenkung.
- **Fail-Closed-Vertrag:** Kann keine OS-Entropie gewonnen werden, bricht die Laufzeit ab, statt partielle oder schwache Bytes zurückzugeben.
- **`0xFF`-maskierter VBC-Wire-Umschlag:** `RandomU64` und `RandomFloat` werden innerhalb des längenpräfigierten, `0xFF`-maskierten erweiterten Opcode-Umschlags kodiert und weisen nachgestellte Operandenbytes sowie veraltete unmaskierte Opcodes vor der Ausführung zurück.

## `core.random.deterministic` — Reproduzierbare PRNGs und Verteilungen {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` ist reines Verum und unterstützt zwei Stile:

1. **Funktionale teilbare Schlüssel (`RandomKey`)** — 128-Bit-Schlüssel im JAX-Stil, die sich in unabhängige Unterschlüssel für deterministisches paralleles Sampling ohne geteilten veränderlichen Zustand aufspalten.
2. **Imperative zustandsbehaftete Generatoren (`XorShift128`, `PCG`, `Rng`)** — veränderliche Generatoren für sequentielle Schleifen.

*(Intern verwenden `RandomKey` und `XorShift128` eine private SplitMix64-Mischfunktion zur Seed-Expansion und Schlüsselteilung; SplitMix64 ist ein interner Helfer und kein öffentlicher Typ.)*

### Generatoren und Schlüssel {#generators-and-keys}

#### `RandomKey` (funktionaler 128-Bit-Schlüssel) {#randomkey-functional-128-bit-key}

| Methode | Signatur | Beschreibung |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Expandiert einen 64-Bit-Seed in einen 128-Bit-`RandomKey`. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Teilt in zwei unabhängige Unterschlüssel. Vor dem Ziehen immer teilen; niemals denselben Schlüssel an zwei Ziehungen übergeben. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Erzeugt `n` unabhängige Unterschlüssel (für parallele Worker oder vektorisierte Stichproben). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Mischt deterministisch einen Schrittindex oder eine Worker-ID in einen neuen Unterschlüssel ein. |

#### `XorShift128` (zustandsbehaftetes XorShift128+, Periode $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Methode | Signatur | Beschreibung |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Initialisiert den Zustand aus einem 64-Bit-Seed. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Nächstes vorzeichenloses 64-Bit-Wort. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Gleichverteiltes `Float` in `[0.0, 1.0)` (53 Bits). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | Gleichverteiltes `Float32` in `[0.0, 1.0)` (24 Bits). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Verzerrungsfreie Ganzzahl in `[0, bound)` per Rejection Sampling (gibt `0` zurück, wenn `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | Gleichverteiltes `Bool` aus dem obersten Bit. |

#### `PCG` (PCG-XSH-RR 32/64 mit unabhängigen Streams) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Methode | Signatur | Beschreibung |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Initialisiert einen PCG-Stream (`inc = (stream << 1) \| 1`). Unterschiedliche `stream`-IDs erzeugen selbst bei demselben `seed` statistisch unabhängige Sequenzen. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Nächste permutierte 32-Bit-Ausgabe. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Aus zwei `next_u32()`-Ziehungen zusammengesetztes 64-Bit-Wort. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Gleichverteiltes `Float` in `[0.0, 1.0)`. |

#### `Rng` (imperativer Wrapper über `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` umhüllt einen `RandomKey` und teilt ihn bei jeder Ziehung automatisch:

- Konstruktoren: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Ziehmethoden: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Wahrscheinlichkeitsverteilungen {#probability-distributions}

Alle 17 funktionalen Verteilungssampler konsumieren einen `RandomKey`:

| Funktion | Signatur | Verteilung & Hinweise |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Stetig gleichverteilt auf `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Stetig gleichverteilt auf `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Diskret gleichverteilt auf `[0, bound)` via Rejection Sampling. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Diskret gleichverteilt auf `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Standardnormalverteilung $\mathcal{N}(0, 1)$ über Box-Muller-Transformation. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Normalverteilung $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Per Rejection Sampling gestutzte Normalverteilung auf `[low, high]`; klemmt den letzten Zug nach `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Exponentialverteilung mit Rate $\lambda$ (Mittelwert $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Einzelversuch, der mit Wahrscheinlichkeit `p` `true` liefert. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` unabhängige Bernoulli-Versuche. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Fehlschläge vor dem ersten Erfolg; prüft `0.0 < p && p <= 1.0` (gibt `0` zurück, wenn `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$); Knuth-Algorithmus für $\lambda < 30$, Normal-Rejection für $\lambda \ge 30$; prüft `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$) über Ahrens-Dieter ($\alpha < 1$) und Marsaglia-Tsang ($\alpha \ge 1$); prüft `shape > 0.0 && rate > 0.0`. Benannt als `gamma_sample`, um Kollisionen mit `core.math.special.gamma` zu vermeiden. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Beta($\alpha, \beta$) auf `[0, 1]` aus zwei unabhängigen Gamma-Ziehungen. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ über `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | Student-t-Verteilung mit $\nu$ Freiheitsgraden. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Cauchy($x_0, \gamma$) über inverse Verteilungsfunktion. |

### Mischen, Permutationen und Stichproben {#shuffling-permutations-and-sampling}

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Gleichverteilte Fisher-Yates-Permutation von `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | In-place Fisher-Yates-Shuffle. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Ein einzelnes gleichverteiltes Element aus `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` unabhängige Ziehungen mit Zurücklegen. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` eindeutige Ziehungen über `permutation`; prüft `n <= v.len()`. |

### Reproduzierbares Monte-Carlo-Beispiel {#reproducible-monte-carlo-example}

Die Verwendung von `RandomKey.fold_in` gibt jedem Versuch unabhängig von
Ausführungsreihenfolge oder Parallelität einen eigenen Unterschlüssel:

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // bit-identisch über Läufe hinweg

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Einen RandomKey niemals wiederverwenden"}
`RandomKey`-Werte sind deterministische Seeds, keine veränderlichen Cursor. Die Übergabe desselben Schlüssels an zwei Ziehungen (`uniform_01(key)` und `uniform_01(key)`) erzeugt identische Zahlen; leiten Sie stets frische Unterschlüssel mit `split()`, `split_n(n)` oder `fold_in(tag)` ab.
:::

### Imperative Multi-Stream-`PCG`- und `Rng`-Mischungen {#imperative-multi-stream-pcg-and-rng-shuffling}

Wenn Sie sequentielle Schleifen oder unabhängige Worker-Streams schreiben,
verwenden Sie `PCG` mit unterschiedlichen `stream`-IDs oder `Rng`, um die
Schlüsselteilung automatisch zu verwalten:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Zwei unabhängige PCG-Streams aus demselben Seed.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Zustandsbehaftetes Rng teilt seinen internen RandomKey bei jeder Ziehung automatisch.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — deckt `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` und verzerrungsfreies `secure_range` unter dem Interpreter ab. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) und [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — deckt `RandomKey`, `XorShift128`, Multi-Stream-`PCG`, `Rng`, alle Verteilungssampler, Permutationen, Mischen und Stichproben unter dem Interpreter ab. |

## Siehe auch {#see-also}

- [`core.id`](/de/docs/stdlib/id) — UUID-, ULID-, NanoID- und Snowflake-ID-Generatoren.
- [`core.subtle`](/de/docs/stdlib/subtle) — zeitkonstanter Vergleich und Geheimnis-Nullung.
- [`core.hash`](/de/docs/stdlib/hash) — kryptografische und nicht-kryptografische Digests.
- [`core.math`](/de/docs/stdlib/math) — elementare Funktionen, Konstanten und Tensor-Sampling.
