---
sidebar_position: 5
title: Wydajność
description: Pomiar, zrozumienie i poprawa wydajności w języku Verum.
locale: "pl"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/pl/docs/guides/performance"
---

# Wydajność {#performance}

Kod w języku Verum już na starcie działa szybko (kompilacja AOT przez LLVM,
analiza ucieczki CBGR), a przy ukierunkowanej pracy można uczynić go bardzo
szybkim. Ten przewodnik wyjaśnia, jak mierzyć wydajność i gdzie warto włożyć
wysiłek.

## Szybki start {#quick-start}

Awansuj jawnie parametry wycinków lub tablic o stałym rozmiarze w gorących
pętlach wewnętrznych do referencji Poziomu 1 `&checked`, aby analiza ucieczki
zagwarantowała zerowy narzut sprawdzeń CBGR:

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

## Szybkość języka Verum {#the-speed-of-verum}

Domyślnie możesz oczekiwać:

| Rodzaj obciążenia | Poprzeczka względem C |
|---|---|
| Ciasne pętle numeryczne | 1× — parytet |
| Struktury bogate we wskaźniki | 1× — parytet (sprawdzenia CBGR eliminowane przez analizę poziomów) |
| Serwery asynchroniczne / I/O | porównywalne z Rust tokio |
| Operacje matematyczne / tensorowe | ≥1× z użyciem SIMD |
| Obciążenia intensywnie alokujące | klasa Mimalloc |

Parytet z językiem C jest progiem akceptacji dla każdej klasy obciążeń — wynik
benchmarku poniżej 1× traktuje się jako defekt do usunięcia, a nie publikowany
cel. Wyniki przewyższające parytet są zamierzonym efektem tam, gdzie
optymalizacja całego programu (fuzja pętli, dewirtualizacja, eliminacja
sprawdzania granic) widzi więcej niż kompilator C.

Rozrzut w obrębie zakresu odzwierciedla to, na ile skutecznie analiza ucieczki
CBGR (referencje generacyjne oparte na uprawnieniach) awansuje referencje w
Twoim konkretnym kodzie.

## Najpierw mierz {#measure-first}

```bash
verum bench                              # uruchom wszystkie funkcje @bench
verum profile --cpu [file.vr]            # całkowity czas kompilatora
verum profile --memory [file.vr]         # poziomy referencji i statyczny model kosztów
verum profile --compilation [file.vr]    # czasy poszczególnych faz kompilacji
verum analyze --escape                   # raport awansów poziomów referencji
verum analyze --refinement               # pokrycie typami uściślającymi
verum build --timings                    # czas kompilacji na fazę
```

Pisz benchmarki jako bezargumentowe funkcje `@bench` (odkrywane w katalogach
`benches/`, `tests/` oraz `src/` przez `verum bench`):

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

`verum bench` wywołuje każdą bezargumentową funkcję `@bench` w fazach rozgrzewki
oraz pomiaru i oblicza medianę wraz z przedziałami ufności. (Dla programowych
zestawów pomiarowych w kodzie poza `verum bench` moduł `core.runtime.Bencher`
udostępnia `Bencher.new()` oraz `.iter(...)`).

Nigdy nie mikrooptymalizuj przed profilowaniem. W szczególności:

- **Narzut CBGR często wynosi zero** (awans do `&checked T`).
- **LLVM agresywnie rozwija funkcje w miejscu (inlining)** przy `[optimization] level = 3` (kompilacje release).
- **`Iterator.fold` jest zazwyczaj tak samo szybki jak ręcznie napisana pętla.**

## Pięć największych zysków {#the-top-5-wins}

### 1. Włącz tryb release {#1-turn-on-release-mode}

```bash
verum build --release
```

Domyślne kompilacje debugowe są 2–20× wolniejsze. To pojedynczy największy
zysk — pomiary wykonuj zawsze na kompilacjach release.

### 2. Włącz LTO w profilu release {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # mniej jednostek translacji = lepszy inlining

[lto]
enabled = true
mode = "thin"          # lub "full" dla kolejnego procenta przy znacznie wyższym koszcie kompilacji
```

Tryb `thin` LTO daje większość korzyści przy ~2× dłuższym czasie kompilacji
względem braku LTO. Tryb `full` LTO dodaje kilka procent kosztem 5–10×
dłuższej kompilacji.

### 3. Docelowa architektura CPU {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # dla maszyn, na których wdrażasz aplikację
# lub dla konkretnej bazy ISA:
target_cpu = "x86_64-v3"
```

Ustawienie `native` odblokowuje AVX2 / AVX-512 / BMI / FMA oraz wszystko, co
obsługuje docelowy procesor. Dla binariów release wdrażanych na heterogenicznym
sprzęcie użyj `@multiversion` na gorących funkcjach (zobacz poniżej).

### 4. Awans poziomów CBGR {#4-cbgr-tier-promotion}

Jeśli `verum analyze --escape` wskazuje niski odsetek awansów w gorącej
funkcji, przepisz kod tak, aby kompilator mógł udowodnić lokalny zasięg.
Najczęstsze przyczyny ucieczki:

- Przechowywanie referencji w rekordzie, który żyje dłużej niż dany zasięg
  (użyj `Heap<T>` dla własności lub `Shared<T>` dla współdzielenia).
- Przekazanie referencji do nieprzejrzystej funkcji (kompilator nie widzi, co
  dzieje się z nią w środku).
- Zwrócenie referencji z funkcji, której wszystkie argumenty są przekazane przez
  własność (referencja nie ma od czego pożyczać).

Po przepisaniu zażądaj `&checked T` jawnie — kompilator potwierdzi, że awans
był możliwy.

### 5. Wybierz właściwą strukturę danych {#5-choose-the-right-data-structure}

- **Przeszukiwanie liniowe dla małego n**: `List<T>` wygrywa z `Set<T>`, dopóki
  zbiór nie jest wystarczająco duży, aby zamortyzować haszowanie. Praktyczna
  reguła: poniżej 16 elementów preferuj `List`.
- **Uporządkowana iteracja + wyszukiwanie**: `BTreeMap` zamiast `Map`. Ten sam
  kompromis O(log n) vs O(1) co w Rust.
- **Producent/konsument**: preferuj `channel` (MPSC) zamiast `Mutex<List<T>>`
  + `Condvar`.

## Ukierunkowane optymalizacje {#targeted-optimisations}

### Jawne SIMD przez `core.simd` {#explicit-simd-via-core-simd}

Jawne SIMD wymaga znanego docelowego środowiska wdrożenia. Zapytanie o cechy
CPU platformy nie ma wykonywalnej implementacji, dlatego
`@cfg(target_has_feature("avx2"))` nie jest w stanie ustalić, że cel wspiera
AVX2. Wybieraj instrukcje wektorowe tylko wtedy, gdy docelowe środowisko je
gwarantuje.

Zobacz [`simd`](/pl/docs/stdlib/simd).

### Wybór implementacji CPU w czasie wykonania przez `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Kompilacja jednowersyjna"}

`@multiversion` wymaga co najmniej jednego nazwanego wpisu `variant = "features"`;
jego warianty są rejestrowane przez frontend, lecz kompilator emituje pojedyncze
skompilowane ciało bez dynamicznego wyboru przez CPUID w czasie wykonania. Napisz
domyślną implementację tak, aby była kompletna i poprawna samodzielnie, ponieważ
to jedyna wersja, która się wykona.

:::

### `@inline(always)` oraz `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Używaj oszczędnie — własne heurystyki LLVM są bardzo dobre. Zarezerwuj te
atrybuty dla przypadków potwierdzonych profilowaniem.

### Rozwijanie pętli i wskazówki wektoryzacji {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // pozycyjna liczba N lub @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // lub pozycyjne @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Optymalizacja sterowana profilem (PGO) {#profile-guided-optimisation}

Optymalizacja sterowana profilem (`--pgo`) nie jest obsługiwana przez
`verum build`. W kompilacjach release używaj zamiast tego optymalizacji w
czasie linkowania oraz profili budowania:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

Polecenie `verum build` udostępnia flagi `--release`, `--profile <NAME>`,
`--lto thin|full` oraz flagi inspekcji `--emit-*` (`--emit-llvm`, `--emit-asm`,
`--emit-bc`, `--emit-vbc`); ani `--pgo`, ani `--opt-level` nie są akceptowane w
linii poleceń.

## Pamięć i alokacje {#memory-allocation}

### Używaj `Shared<T>` / `Heap<T>` świadomie {#use-shared-heap-deliberately}

Każde `Heap.new` / `Shared.new` oznacza alokację. Na gorącej ścieżce, która
tworzy wiele krótkotrwałych wartości na stercie, rozważ:

1. **Lokalny bufor** używany ponownie między iteracjami.
2. **Arenę** (`core.mem.arena.GenerationalArena`) — niegeneryczna arena
   bajtowa typu bump z porcjowanym przypinanym wzrostem oraz zwalnianiem
   zbiorczym w czasie O(1).

### Preferuj `&[T]` zamiast `List<T>` w parametrach {#prefer-t-over-list-in-parameters}

Przyjmowanie `&List<T>` wymaga od wywołującego posiadania konkretnego `List`;
przyjmowanie `&[T]` jest bardziej ogólne i pozwala przekazać wycinek, tablicę
lub podzakres listy `List`.

### Wstępna alokacja, gdy rozmiar jest znany {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

w porównaniu z:

```verum
let out: List<_> = iter.map(transform).collect();   // również dobiera rozmiar dzięki size_hint()
```

Druga postać może być równoważna, jeśli iterator zwraca dokładną wskazówkę
rozmiaru. Zmierzenie obu wariantów rozstrzygnie wątpliwości.

## Wydajność kodu asynchronicznego {#async-performance}

### Nie wykonuj `await` wewnątrz strażnika `Mutex` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` działa synchronicznie i blokuje wątek systemu
operacyjnego. Przetrzymywanie `MutexGuard` przez punkt `.await` blokuje wątek
roboczy i serializuje pozostałe zadania. Zbierz potrzebne dane, zwolnij
strażnika, a dopiero potem wywołaj `await`:

```verum
// Nie rób tak
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // blokuje wątek roboczy przez .await
guard.commit(data);

// Rób tak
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

### Używaj `spawn_blocking` do zadań obciążających CPU {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Rezerwuje wątek z puli wątków roboczych, dzięki czemu egzekutor asynchroniczny
może dalej obsługiwać pozostałe zadania.

### Wybierz odpowiedni egzekutor {#pick-the-right-executor}

Skonfiguruj asynchroniczny planista zadań (scheduler) pod kluczem
`[runtime].async_scheduler` w `verum.toml`. Wartością domyślną jest
`work_stealing` (dostępny jest również `multi_threaded`). Dla obciążeń
jednowątkowych wrażliwych na opóźnienia (gry, GUI, systemy wbudowane) wybierz
`single_threaded` — usuwa to narzut synchronizacji międzywątkowej przy każdym
wybudzeniu zadania.

## Wydajność weryfikacji {#verification-performance}

### Buforuj dowody SMT {#cache-smt-proofs}

Włączone domyślnie — wyniki są indeksowane skrótem SMT-LIB zobowiązania.
Między kolejnymi kompilacjami typowa skuteczność trafień wynosi ~85%. Sprawdź:

```bash
verum smt-stats
```

### Unikaj nieograniczonych kwantyfikatorów {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` zmusza solver do syntezowania wyzwalaczy. Zawsze gdy to
możliwe, ograniczaj kwantyfikator: `forall x in 0..n. P(x)`.

### Wykorzystuj refleksję wspólnych predykatów {#reflect-common-predicates}

Zamiast powielać 10-wierszowy predykat w 50 różnych typach uściślających,
wydziel go do funkcji z refleksją. Solver ponownie użyje aksjomatu dla wielu
zobowiązań.

## Wydajność czasu kompilacji {#compile-time-performance}

Jeśli `verum build` działa wolno przy czystych kompilacjach:

```toml
[profile.dev]
codegen_units = 256      # większa równoległość
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` pokazuje, na co poświęcany jest czas. Typowe gorące punkty:

- Analiza semantyczna i analiza ucieczki CBGR w kodzie silnie generycznym.
- Weryfikacja formalna, gdy wiele funkcji `@verify(formal)` niesie duże zobowiązania.
- Natywne obniżanie AOT (z VBC do LLVM), gdy LTO jest ustawione na `full`.

## Zobacz także {#see-also}

- **[intrinsics](/pl/docs/stdlib/intrinsics)** — niskopoziomowe prymitywy
  wydajnościowe.
- **[simd](/pl/docs/stdlib/simd)** — przenośna wektoryzacja.
- **[Rozwiązywanie problemów](/pl/docs/guides/troubleshooting)** — gdy wydajność
  jest katastrofalnie niska.
- **[Architektura → poziomy wykonania](/pl/docs/architecture/runtime-tiers)**
  — model wykonania interpretera / AOT, poziomy bezpieczeństwa CBGR oraz pięć
  profili uruchomieniowych.
