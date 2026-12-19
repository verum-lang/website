---
sidebar_position: 5
title: Performance
description: Verum-Performance messen, verstehen und verbessern.
locale: "de"
canonicalId: "guides/performance"
canonicalSha256: "3c50b2d122ae2839"
slug: "/de/docs/guides/performance"
---

# Performance {#performance}

Verum-Code startet schnell (LLVM-AOT, CBGR-Escape-Analyse) und lässt sich
mit gezieltem Aufwand sehr schnell machen. Dieser Leitfaden behandelt, wie man
misst und wo sich dieser Aufwand lohnt.

## Die Geschwindigkeit von Verum {#the-speed-of-verum}

Erwarten Sie ab Werk:

| Workload | Messlatte vs. C |
|---|---|
| Enge numerische Schleifen | 1× — Parität |
| Zeigerlastige Strukturen | 1× — Parität (CBGR-Prüfungen durch Stufenanalyse eliminiert) |
| Async- / I/O-gebundene Server | vergleichbar mit Rust tokio |
| Mathematik- / Tensor-Operationen | ≥1× mit SIMD |
| Allokatorlastige Workloads | Mimalloc-Klasse |

Parität mit C ist die Abnahmeschwelle für jede Workload-Klasse — ein
Benchmark unter 1× ist ein Defekt, der geschlossen wird, niemals ein veröffentlichtes
Ziel. Ergebnisse über Parität sind das Designziel dort, wo
Whole-Program-Optimierung (Fusion, Devirtualisierung, Eliminierung von
Grenzwertprüfungen) mehr sieht als ein C-Compiler.

Streuung innerhalb der Spanne spiegelt wider, wie gut die CBGR-Escape-Analyse
Referenzen in Ihrem konkreten Code hochstuft.

## Zuerst messen {#measure-first}

```bash
verum bench                              # alle @bench-Funktionen ausführen
verum profile --cpu [file.vr]            # verstrichene Compiler-Zeit
verum profile --memory [file.vr]         # Compiler-Referenzstufen und statisches Kostenmodell
verum profile --compilation [file.vr]    # Kompilierzeiten pro Phase
verum analyze --escape                   # Bericht zur Referenzstufen-Hochstufung
verum analyze --refinement               # Verfeinerungsabdeckung
verum build --timings                    # Kompilierzeit pro Phase
```

Schreiben Sie Benchmarks mit dem `Bencher`-Helfer:

```verum
@bench
fn bench_sort_10k(b: &mut Bencher) {
    let data = generate_test_vec(10_000);
    b.iter(|| data.clone().sorted());
}
```

Mikro-optimieren Sie niemals vor dem Profiling. Insbesondere:

- **Der CBGR-Overhead beträgt oft null** (auf `&checked T` hochgestuft).
- **LLVM inlined aggressiv** bei `optimize = "aggressive"`.
- **`Iterator.fold` ist in der Regel genauso schnell wie eine handgeschriebene Schleife.**

## Die Top-5-Gewinne {#the-top-5-wins}

### 1. Release-Modus einschalten {#1-turn-on-release-mode}

```bash
verum build --release
```

Standardmäßige Debug-Builds sind 2–20× langsamer. Dies ist der größte einzelne
Gewinn — messen Sie immer auf Release-Builds.

### 2. LTO im Release-Profil aktivieren {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
lto = "thin"           # oder "full" für ein weiteres Prozent bei deutlich höheren Kompilierkosten
codegen-units = 1      # weniger Übersetzungseinheiten = besseres Inlining
```

`thin` LTO liefert den Großteil des Nutzens bei ca. 2× Kompilierzeit im Vergleich zu
ohne LTO. `full` LTO bringt einige wenige Prozent extra bei 5–10× Kompilierzeit.

### 3. Zielspezifische CPU {#3-target-specific-cpu}

```toml
[build]
target-cpu = "native"       # für Maschinen, auf denen Sie selbst deployen
# oder für eine bestimmte ISA-Basislinie:
target-cpu = "x86_64-v3"
```

`native` schaltet AVX2 / AVX-512 / BMI / FMA / alles frei, was das Ziel
bietet. Für Release-Binaries, die auf heterogene Hardware ausgeliefert werden, verwenden Sie
`@multiversion` auf heißen Funktionen (siehe unten).

### 4. CBGR-Stufenhochstufung {#4-cbgr-tier-promotion}

Wenn `verum analyze --escape` eine niedrige Hochstufungsrate bei einer heißen
Funktion zeigt, schreiben Sie sie so um, dass der Compiler lokalen Gültigkeitsbereich beweisen kann. Häufige Ursachen
für ein Entkommen (Escape):

- Speichern einer Referenz in einem Record, der den Scope überlebt (verwenden Sie
  `Heap<T>` für Besitz oder `Shared<T>` zum Teilen).
- Übergeben einer Referenz an eine opake Funktion (der Compiler sieht nicht,
  was mit ihr geschieht).
- Zurückgeben einer Referenz aus einer Funktion, deren Eingaben alle im Besitz übergeben wurden
  (die Referenz hat nichts, wovon sie leihen könnte).

Fordern Sie nach der Umstrukturierung `&checked T` explizit an — der Compiler
bestätigt dann, dass die Hochstufung möglich war.

### 5. Die richtige Datenstruktur wählen {#5-choose-the-right-data-structure}

- **Lineare Suchen bei kleinem n**: `List<T>` schlägt `Set<T>`, bis die Menge
  groß genug ist, um Hashing zu amortisieren. Faustregel: < 16 Elemente,
  `List` bevorzugen.
- **Geordnete Iteration + Lookup**: `BTreeMap` statt `Map`. Derselbe O(log n)-
  gegen-O(1)-Kompromiss wie in Rust.
- **Producer/Consumer**: bevorzugen Sie `channel` (MPSC) gegenüber `Mutex<List<T>>`
  + `Condvar`.

## Gezielte Optimierungen {#targeted-optimisations}

### Explizites SIMD über `core.simd` {#explicit-simd-via-core-simd}

Explizites SIMD erfordert ein bekanntes Deployment-Ziel. Der Plattform-CPU-Feature-Abfrage
fehlt derzeit eine ausführbare Implementierung, sodass
`@cfg(target_has_feature("avx2"))` nicht feststellen kann, dass das Ziel
AVX2 unterstützt. Wählen Sie Instruktionen nur dann, wenn das Deployment-Ziel sie garantiert.

Siehe [`simd`](/de/docs/stdlib/simd).

### Laufzeit-CPU-Dispatch mit `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Dispatch noch nicht aktiv"}

Das Attribut wird akzeptiert und seine Varianten werden erfasst, aber der Compiler
emittiert sie noch nicht: Die Funktion wird einmal aus ihrem einzigen
Rumpf kompiliert, und es wird kein CPUID-Dispatch generiert. Schreiben Sie den Fallback so, dass er
für sich allein korrekt ist, denn heute ist er die einzige Version, die läuft.

:::

### `@inline(always)` und `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Sparsam einsetzen — LLVMs eigene Heuristiken sind sehr gut. Reservieren Sie diese
für Fälle, bei denen das Profiling zeigt, dass es darauf ankommt.

### Loop-Unrolling und Vektorisierungshinweise {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(factor = 4)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(lanes = 8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Profilgestützte Optimierung {#profile-guided-optimisation}

```bash
verum build --release --pgo instrument   # NICHT IMPLEMENTIERT — siehe Hinweis unten
./target/release/myprog typical_workload
verum build --release --pgo optimize     # NICHT IMPLEMENTIERT — siehe Hinweis unten
```

:::warning{title="`--pgo` existiert nicht"}
`verum build --help` führt kein `--pgo` auf. Die
Optimierungshebel, die der Befehl tatsächlich trägt, sind `--release`,
`--profile`, `--lto` und die `--emit-*`-Familie; profilgestützte
Optimierung gehört nicht dazu, in keiner der beiden Richtungen des oben gezeigten
Zwei-Pass-Ablaufs. `--opt-level`, das dieser
Hinweis früher daneben aufführte, wird ebenfalls nicht akzeptiert — `verum build
--opt-level 3` bricht mit `error: unexpected argument '--opt-level'
found` ab.
:::

Zwei-Pass-Build. Typischer Gewinn: 10–20 % bei verzweigungsreichem Code.

## Speicher / Allokation {#memory-allocation}

### `Shared<T>` / `Heap<T>` bewusst einsetzen {#use-shared-heap-deliberately}

Jedes `Heap.new` / `Shared.new` ist eine Allokation. Für einen heißen Pfad,
der viele kurzlebige Heap-Werte erzeugt, erwägen Sie:

1. **Einen lokalen Puffer**, der über Iterationen hinweg wiederverwendet wird.
2. **Eine Arena** (`GenerationalArena<T>`) — eine Allokation vorab,
   O(1)-Massenfreigabe.

### `&[T]` gegenüber `List<T>` in Parametern bevorzugen {#prefer-t-over-list-in-parameters}

`&List<T>` anzunehmen verlangt vom Aufrufer eine konkrete `List`; `&[T]`
anzunehmen ist allgemeiner und erlaubt dem Aufrufer, einen Slice, ein Array
oder einen Teilbereich einer `List` zu übergeben.

### Vorallokieren, wenn die Größe bekannt ist {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

vs.

```verum
let out: List<_> = iter.map(transform).collect();   // dimensioniert über size_hint() ebenfalls korrekt
```

Die zweite Form kann gleichwertig sein, wenn der Iterator einen präzisen
Größenhinweis liefert. Profilieren Sie beides.

## Async-Performance {#async-performance}

### Nicht innerhalb eines `Mutex`-Guards `await` aufrufen {#don-t-await-inside-a-mutex-guard}

Serialisiert alles durch den Lock. Stattdessen: die benötigte Arbeit einsammeln,
den Guard freigeben, dann `await` ausführen.

```verum
// Nicht so
let mut guard = mu.lock().await;
let data = guard.fetch_or_load().await;     // blockiert andere Aufrufer
guard.commit(data);

// Besser so
let info;
{
    let mut g = mu.lock().await;
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().await;
    g.commit(data);
}
```

### `spawn_blocking` für CPU-gebundene Arbeit verwenden {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Reserviert einen Thread-Pool-Thread, sodass der Async-Executor weiterhin andere
Tasks verarbeitet.

### Den richtigen Executor wählen {#pick-the-right-executor}

`full` ist der Standard. Für latenzkritische Single-Thread-Workloads
(Spiele, GUIs, Embedded) testen Sie `single_thread` — entfernt
den Synchronisations-Overhead bei jedem Task-Wakeup.

## Verifikationsperformance {#verification-performance}

### SMT-Beweise cachen {#cache-smt-proofs}

Standardmäßig aktiviert — Ergebnisse werden über den SMT-LIB-Fingerabdruck
der Verpflichtung geschlüsselt. Über Builds hinweg ist eine Trefferquote von ~85 % typisch. Prüfen:

```bash
verum smt-stats
```

### Unbeschränkte Quantoren vermeiden {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` zwingt den Solver dazu, Trigger zu synthetisieren.
Wann immer möglich, beschränken Sie den Quantor: `forall x in 0..n. P(x)`.

### Häufige Prädikate reflektieren {#reflect-common-predicates}

Statt ein 10-zeiliges Prädikat in 50 verschiedene Verfeinerungen zu inlinen,
extrahieren Sie es in eine reflektierte Funktion. Der Solver nutzt das Axiom über
Verpflichtungen hinweg wieder.

## Kompilierzeit-Performance {#compile-time-performance}

Wenn `verum build` bei sauberen Builds langsam ist:

```toml
[profile.dev]
codegen-units = 256      # mehr Parallelität
lto = "off"
incremental = true

[profile.release]
codegen-units = 16
lto = "thin"
```

`verum build --timings` zeigt, wohin die Zeit fließt. Typische Hotspots:

- Phase 4 (Semantik + CBGR) in stark generischem Code.
- Phase 3a / Phase 4 Verifikation, wenn viele `@verify(formal)`-Funktionen
  große Verpflichtungen haben.
- Phase 7 (AOT: VBC → LLVM), wenn LTO auf `full` steht.

## Siehe auch {#see-also}

- **[Intrinsics](/de/docs/stdlib/intrinsics)** — Low-Level-Performance-Primitiven.
- **[SIMD](/de/docs/stdlib/simd)** — portierbare Vektorisierung.
- **[Fehlerbehebung](/de/docs/guides/troubleshooting)** — wenn die Performance
  katastrophal schlecht ist.
- **[Architektur → Laufzeitstufen](/de/docs/architecture/runtime-tiers)**
  — das Interpreter-/AOT-Ausführungsmodell, CBGR-Sicherheitsstufen und
  die fünf Laufzeitprofile.
