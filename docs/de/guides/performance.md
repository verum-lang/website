---
sidebar_position: 5
title: Performance
description: Verum-Performance messen, verstehen und verbessern.
locale: "de"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/de/docs/guides/performance"
---

# Performance {#performance}

Verum-Code startet schnell (LLVM-AOT, CBGR-Escape-Analyse) und lässt sich
mit gezieltem Aufwand sehr schnell machen. Dieser Leitfaden behandelt, wie man
misst und wo sich dieser Aufwand lohnt.

## Schnellstart {#quick-start}

Stufen Sie heiße Slice- oder Fixed-Array-Parameter in inneren Schleifen explizit
auf Tier-1-`&checked`-Referenzen hoch, sodass die Escape-Analyse null
CBGR-Prüfungs-Overhead garantiert:

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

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

Schreiben Sie Benchmarks als nullstellige `@bench`-Funktionen (die von
`verum bench` über `benches/`, `tests/` und `src/` hinweg erkannt werden):

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` ruft jede nullstellige `@bench`-Funktion über Aufwärm- und
Messphasen hinweg auf und berechnet Median und Konfidenzintervalle. (Für
programmatische In-Code-Zeitmessungs-Harnesses außerhalb von `verum bench`
stellt `core.runtime.Bencher` die Methoden `Bencher.new()` und `.iter(...)`
bereit.)

Mikro-optimieren Sie niemals vor dem Profiling. Insbesondere:

- **Der CBGR-Overhead beträgt oft null** (auf `&checked T` hochgestuft).
- **LLVM inlined aggressiv** bei `[optimization] level = 3` (Release-Builds).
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
opt_level = 3
lto = true
codegen_units = 1      # weniger Übersetzungseinheiten = besseres Inlining

[lto]
enabled = true
mode = "thin"          # oder "full" für ein weiteres Prozent bei deutlich höheren Kompilierkosten
```

`thin` LTO liefert den Großteil des Nutzens bei ca. 2× Kompilierzeit im Vergleich zu
ohne LTO. `full` LTO bringt einige wenige Prozent extra bei 5–10× Kompilierzeit.

### 3. Zielspezifische CPU {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # für Maschinen, auf denen Sie selbst deployen
# oder für eine bestimmte ISA-Basislinie:
target_cpu = "x86_64-v3"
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

Explizites SIMD erfordert ein bekanntes Deployment-Ziel. Die Plattform-CPU-Feature-Abfrage
besitzt keine ausführbare Implementierung, sodass
`@cfg(target_has_feature("avx2"))` nicht feststellen kann, dass das Ziel
AVX2 unterstützt. Wählen Sie Instruktionen nur dann, wenn das Deployment-Ziel sie garantiert.

Siehe [`simd`](/de/docs/stdlib/simd).

### Laufzeit-CPU-Dispatch mit `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Kompilierung einer einzelnen Version"}

`@multiversion` erfordert mindestens einen benannten Eintrag `variant = "features"`;
seine Varianten werden vom Frontend erfasst, aber der Compiler erzeugt nur einen
einzigen kompilierten Funktionsrumpf ohne Laufzeit-CPUID-Dispatch. Schreiben Sie die
Standardimplementierung so, dass sie für sich allein vollständig und korrekt ist, da
sie die einzige ausgeführte Version ist.

:::

### `@inline(always)` und `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Sparsam einsetzen — LLVMs eigene Heuristiken sind sehr gut. Reservieren Sie diese
für Fälle, bei denen das Profiling zeigt, dass es darauf ankommt.

### Loop-Unrolling und Vektorisierungshinweise {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // positionelle Anzahl N oder @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // oder positionell @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Profilgestützte Optimierung {#profile-guided-optimisation}

Profilgestützte Optimierung (`--pgo`) wird von `verum build` nicht unterstützt. Verwenden Sie für Release-Builds stattdessen Link-Time-Optimierung (LTO) und Build-Profile:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` bietet `--release`, `--profile <NAME>`, `--lto thin|full` sowie die Inspektions-Flags `--emit-*` (`--emit-llvm`, `--emit-asm`, `--emit-bc`, `--emit-vbc`); weder `--pgo` noch `--opt-level` werden über die Befehlszeile akzeptiert.

## Speicher / Allokation {#memory-allocation}

### `Shared<T>` / `Heap<T>` bewusst einsetzen {#use-shared-heap-deliberately}

Jedes `Heap.new` / `Shared.new` ist eine Allokation. Für einen heißen Pfad,
der viele kurzlebige Heap-Werte erzeugt, erwägen Sie:

1. **Einen lokalen Puffer**, der über Iterationen hinweg wiederverwendet wird.
2. **Eine Arena** (`core.mem.arena.GenerationalArena`) — eine nicht-generische
   Byte-Bump-Arena mit Chunk-basiertem Pinning-Wachstum und O(1)-Massenrücksetzung.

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

`core.sync.mutex.Mutex.lock()` ist synchron und blockiert den OS-Thread.
Das Halten seines `MutexGuard` über einen `.await`-Punkt hinweg blockiert den
Worker-Thread und serialisiert andere Tasks. Sammeln Sie die benötigte Arbeit
ein, geben Sie den Guard frei und rufen Sie dann `await` auf:

```verum
// Nicht so
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // blockiert Worker-Thread über .await hinweg
guard.commit(data);

// Besser so
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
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

Konfigurieren Sie den Async-Scheduler unter `[runtime].async_scheduler` in
`verum.toml`. `work_stealing` ist der Standard (`multi_threaded` ist ebenfalls
verfügbar). Für latenzkritische Single-Thread-Workloads (Spiele, GUIs,
Embedded) wählen Sie `single_threaded` — es entfernt threadübergreifenden
Synchronisations-Overhead bei jedem Task-Wakeup.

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
codegen_units = 256      # mehr Parallelität
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` zeigt, wohin die Zeit fließt. Typische Hotspots:

- Semantische Analyse und CBGR-Escape-Analyse in stark generischem Code.
- Formale Verifikation, wenn viele `@verify(formal)`-Funktionen große
  Verpflichtungen tragen.
- Natives AOT-Lowering (VBC nach LLVM), wenn LTO auf `full` steht.

## Siehe auch {#see-also}

- **[Intrinsics](/de/docs/stdlib/intrinsics)** — Low-Level-Performance-Primitiven.
- **[SIMD](/de/docs/stdlib/simd)** — portierbare Vektorisierung.
- **[Fehlerbehebung](/de/docs/guides/troubleshooting)** — wenn die Performance
  katastrophal schlecht ist.
- **[Architektur → Laufzeitstufen](/de/docs/architecture/runtime-tiers)**
  — das Interpreter-/AOT-Ausführungsmodell, CBGR-Sicherheitsstufen und
  die fünf Laufzeitprofile.
