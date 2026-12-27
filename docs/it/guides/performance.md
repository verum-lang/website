---
sidebar_position: 5
title: Prestazioni
description: "Misurare, comprendere e migliorare le prestazioni in Verum."
locale: "it"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/it/docs/guides/performance"
---

# Prestazioni {#performance}

Il codice Verum parte già veloce (AOT LLVM, analisi di escape CBGR) e può essere
reso molto veloce con interventi mirati. Questa guida illustra come misurare e
dove investire tale sforzo.

## Avvio rapido {#quick-start}

Promuovi esplicitamente i parametri slice o array a dimensione fissa dei cicli
interni critici a riferimenti `&checked` di Livello 1, in modo che l'analisi di
escape garantisca zero overhead per i controlli CBGR:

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

## La velocità di Verum {#the-speed-of-verum}

Aspettati, fin da subito:

| Carico di lavoro | Soglia rispetto al C |
|---|---|
| Cicli numerici stretti | 1× — parità |
| Strutture ricche di puntatori | 1× — parità (controlli CBGR eliminati dall'analisi di livello) |
| Server async / IO-bound | paragonabile a tokio in Rust |
| Operazioni matematiche / su tensori | ≥1× con SIMD |
| Carichi intensivi sull'allocatore | classe Mimalloc |

La parità con il C è la soglia di accettazione per ogni classe di carico di
lavoro — un benchmark sotto 1× è un difetto da risolvere, mai un obiettivo
dichiarato. Risultati superiori alla parità rappresentano l'intento progettuale
laddove l'ottimizzazione sull'intero programma (fusione, devirtualizzazione,
eliminazione dei controlli sui limiti) vede più di quanto possa vedere un
compilatore C.

La varianza all'interno dell'intervallo riflette quanto efficacemente l'analisi
di escape CBGR riesce a promuovere i riferimenti nel tuo codice specifico.

## Misura prima {#measure-first}

```bash
verum bench                              # esegue tutte le funzioni @bench
verum profile --cpu [file.vr]            # tempo di compilazione trascorso
verum profile --memory [file.vr]         # livelli di riferimento del compilatore e modello di costo statico
verum profile --compilation [file.vr]    # tempi di compilazione per singola fase
verum analyze --escape                   # report di promozione dei livelli di riferimento
verum analyze --refinement               # copertura dei raffinamenti
verum build --timings                    # tempi di compilazione per fase
```

Scrivi i benchmark come funzioni `@bench` senza argomenti (individuate in
`benches/`, `tests/` e `src/` da `verum bench`):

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

`verum bench` invoca ciascuna funzione `@bench` senza argomenti attraverso fasi
di warm-up e misurazione e calcola mediana e intervalli di confidenza. (Per
harness di temporizzazione programmatici nel codice al di fuori di
`verum bench`, `core.runtime.Bencher` fornisce `Bencher.new()` e `.iter(...)`.)

Non micro-ottimizzare mai prima di aver profilato. In particolare:

- **L'overhead CBGR è spesso zero** (promosso a `&checked T`).
- **LLVM esegue l'inlining in modo aggressivo** con `[optimization] level = 3` (build release).
- **`Iterator.fold` è generalmente veloce quanto un ciclo scritto a mano.**

## I 5 miglioramenti principali {#the-top-5-wins}

### 1. Attiva la modalità release {#1-turn-on-release-mode}

```bash
verum build --release
```

Le build debug predefinite sono da 2 a 20× più lente. Questo è il singolo
guadagno maggiore: misura sempre sulle build release.

### 2. Abilita la LTO sul profilo release {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # meno unità di traduzione = inlining migliore

[lto]
enabled = true
mode = "thin"          # oppure "full" per un punto percentuale in più a un costo di compilazione molto maggiore
```

La LTO `thin` offre gran parte del beneficio a circa 2× il tempo di
compilazione rispetto all'assenza di LTO. La LTO `full` aggiunge qualche punto
percentuale extra a fronte di un tempo di compilazione 5–10× superiore.

### 3. CPU specifica del target {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # per le macchine su cui farai il deploy
# oppure per una baseline ISA specifica:
target_cpu = "x86_64-v3"
```

`native` sblocca AVX2 / AVX-512 / BMI / FMA o qualsiasi estensione presente sul
target. Per binari release distribuiti su hardware eterogeneo, usa
`@multiversion` sulle funzioni calde (vedi sotto).

### 4. Promozione di livello CBGR {#4-cbgr-tier-promotion}

Se `verum analyze --escape` mostra un tasso di promozione basso su una funzione
calda, riscrivila in modo che il compilatore possa dimostrare lo scope locale.
Cause comuni di escape:

- Memorizzare un riferimento in un record che sopravvive allo scope (usa
  `Heap<T>` per la proprietà esclusiva, oppure `Shared<T>` per condividere).
- Passare un riferimento a una funzione opaca (il compilatore non può vedere
  cosa gli accade).
- Restituire un riferimento da una funzione i cui input sono tutti posseduti per
  valore (il riferimento non ha nulla da cui prendere in prestito).

Dopo la riscrittura, richiedi esplicitamente `&checked T` — il compilatore
confermerà che la promozione è stata possibile.

### 5. Scegli la struttura dati giusta {#5-choose-the-right-data-structure}

- **Scansioni lineari su n piccolo**: `List<T>` batte `Set<T>` finché
  l'insieme non è abbastanza grande da ammortizzare l'hashing. Regola pratica:
  sotto i 16 elementi, preferisci `List`.
- **Iterazione ordinata + ricerca**: `BTreeMap` invece di `Map`. Lo stesso
  compromesso O(log n) contro O(1) di Rust.
- **Produttore/consumatore**: preferisci `channel` (MPSC) rispetto a
  `Mutex<List<T>>` + `Condvar`.

## Ottimizzazioni mirate {#targeted-optimisations}

### SIMD esplicito tramite `core.simd` {#explicit-simd-via-core-simd}

Il SIMD esplicito richiede un target di deploy noto. L'interrogazione delle
funzionalità CPU della piattaforma non dispone di un'implementazione eseguibile,
perciò `@cfg(target_has_feature("avx2"))` non può stabilire che il target
supporti AVX2. Scegli le istruzioni solo quando il target di deploy le
garantisce.

Vedi [`simd`](/it/docs/stdlib/simd).

### Dispatch CPU a runtime con `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Compilazione a versione singola"}

`@multiversion` richiede almeno una voce con nome `variant = "features"`;
le sue varianti vengono registrate dal front end, ma il compilatore emette un
unico corpo compilato senza dispatch CPUID a runtime. Scrivi l'implementazione
predefinita in modo che sia completa e corretta da sola, poiché è l'unica
versione eseguita.

:::

### `@inline(always)` e `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Usali con parsimonia — le euristiche di LLVM sono già molto efficaci.
Riservali ai casi in cui il profiling dimostra che fanno la differenza.

### Srotolamento dei cicli e suggerimenti di vettorizzazione {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // conteggio posizionale N, oppure @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // oppure posizionale @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Ottimizzazione guidata dal profilo {#profile-guided-optimisation}

L'ottimizzazione guidata dal profilo (`--pgo`) non è supportata da `verum build`.
Per le build release, usa invece l'ottimizzazione a tempo di link e i profili
di build:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` espone `--release`, `--profile <NAME>`, `--lto thin|full` e i
flag di ispezione `--emit-*` (`--emit-llvm`, `--emit-asm`, `--emit-bc`,
`--emit-vbc`); né `--pgo` né `--opt-level` sono accettati dalla riga di comando.

## Memoria / allocazione {#memory-allocation}

### Usa `Shared<T>` / `Heap<T>` in modo deliberato {#use-shared-heap-deliberately}

Ogni `Heap.new` / `Shared.new` è un'allocazione. Per un percorso caldo che
crea molti valori su heap di breve durata, considera:

1. **Un buffer locale** riutilizzato tra le iterazioni.
2. **Un'arena** (`core.mem.arena.GenerationalArena`) — un'arena di bump
   su byte non generica con crescita a blocchi pinned e reset in blocco O(1).

### Preferisci `&[T]` a `List<T>` nei parametri {#prefer-t-over-list-in-parameters}

Accettare `&List<T>` richiede che il chiamante possieda una `List` concreta;
accettare `&[T]` è più generale e consente al chiamante di passare una slice,
un array o un sotto-intervallo di una `List`.

### Pre-alloca quando la dimensione è nota {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

contro

```verum
let out: List<_> = iter.map(transform).collect();   // dimensiona correttamente anche tramite size_hint()
```

La seconda forma può risultare equivalente se l'iteratore fornisce un
`size_hint` preciso. Profila entrambe.

## Prestazioni async {#async-performance}

### Non fare `await` mentre detieni un guard `Mutex` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` è sincrono e blocca il thread OS. Trattenere
il suo `MutexGuard` oltre un punto `.await` blocca il thread worker e
serializza gli altri task. Raccogli ciò che ti serve, rilascia il guard e poi
esegui `await`:

```verum
// Da evitare
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // blocca il thread worker oltre .await
guard.commit(data);

// Consigliato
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

### Usa `spawn_blocking` per il lavoro CPU-bound {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Riserva un thread del pool dedicato in modo che l'executor asincrono continui
a processare gli altri task.

### Scegli l'executor adatto {#pick-the-right-executor}

Configura lo scheduler asincrono sotto `[runtime].async_scheduler` in
`verum.toml`. `work_stealing` è il valore predefinito (è disponibile anche
`multi_threaded`). Per carichi di lavoro single-thread sensibili alla latenza
(giochi, GUI, embedded), seleziona `single_threaded` — rimuove l'overhead di
sincronizzazione tra thread a ogni risveglio di task.

## Prestazioni della verifica {#verification-performance}

### Metti in cache le prove SMT {#cache-smt-proofs}

Abilitata per impostazione predefinita — i risultati sono indicizzati tramite
l'impronta SMT-LIB dell'obbligo. Tra una build e l'altra, un tasso di hit
intorno all'~85% è tipico. Controlla con:

```bash
verum smt-stats
```

### Evita quantificatori non limitati {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` costringe il risolutore a sintetizzare dei trigger.
Quando possibile, limita il quantificatore: `forall x in 0..n. P(x)`.

### Rifletti i predicati comuni {#reflect-common-predicates}

Invece di ripetere inline un predicato di 10 righe in 50 raffinamenti diversi,
estrailò in una funzione riflessa. Il risolutore riutilizza l'assioma tra i
diversi obblighi.

## Prestazioni in compilazione {#compile-time-performance}

Se `verum build` è lento sulle build pulite:

```toml
[profile.dev]
codegen_units = 256      # più parallelismo
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` mostra dove viene speso il tempo. Punti critici tipici:

- Analisi semantica e analisi di escape CBGR in codice ricco di generici.
- Verifica formale quando molte funzioni `@verify(formal)` portano obblighi
  estesi.
- Lowering AOT nativo (da VBC a LLVM) quando la LTO è impostata su `full`.

## Vedi anche {#see-also}

- **[intrinsics](/it/docs/stdlib/intrinsics)** — primitive di prestazione di
  basso livello.
- **[simd](/it/docs/stdlib/simd)** — vettorizzazione portabile.
- **[Risoluzione dei problemi](/it/docs/guides/troubleshooting)** — quando le
  prestazioni sono catastroficamente scarse.
- **[Architettura → livelli di runtime](/it/docs/architecture/runtime-tiers)**
  — il modello di esecuzione interprete / AOT, i livelli di sicurezza CBGR e i
  cinque profili di runtime.
