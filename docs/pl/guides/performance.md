---
sidebar_position: 5
title: Wydajność
description: Pomiar, zrozumienie i poprawa wydajności w języku Verum.
locale: "pl"
canonicalId: "guides/performance"
canonicalSha256: "d41a32ef8b94e960"
slug: "/pl/docs/guides/performance"
---

# Wydajność {#performance}

Kod w języku Verum już na starcie działa szybko (kompilacja AOT przez LLVM,
analiza ucieczki CBGR), a przy ukierunkowanej pracy można uczynić go bardzo
szybkim. Ten przewodnik wyjaśnia, jak mierzyć wydajność i gdzie warto włożyć
wysiłek.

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

Pisz benchmarki z użyciem pomocnika `Bencher`:

```verum
@bench
fn bench_sort_10k(b: &mut Bencher) {
    let data = generate_test_vec(10_000);
    b.iter(|| data.clone().sorted());
}
```

Nigdy nie mikrooptymalizuj przed profilowaniem. W szczególności:

- **Narzut CBGR często wynosi zero** (awans do `&checked T`).
- **LLVM agresywnie rozwija funkcje w miejscu (inlining)** przy `optimize = "aggressive"`.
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
lto = "thin"           # lub "full" dla kolejnego procenta przy znacznie wyższym koszcie kompilacji
codegen-units = 1      # mniej jednostek translacji = lepszy inlining
```

Tryb `thin` LTO daje większość korzyści przy ~2× dłuższym czasie kompilacji
względem braku LTO. Tryb `full` LTO dodaje kilka procent kosztem 5–10×
dłuższej kompilacji.

### 3. Docelowa architektura CPU {#3-target-specific-cpu}

```toml
[build]
target-cpu = "native"       # dla maszyn, na których wdrażasz aplikację
# lub dla konkretnej bazy ISA:
target-cpu = "x86_64-v3"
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
@multiversion
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Kompilacja jednowersyjna"}

Atrybut jest akceptowany, a jego warianty są rejestrowane, lecz kompilator
emituje pojedyncze skompilowane ciało bez dynamicznego wyboru przez CPUID w
czasie wykonania. Napisz domyślną implementację tak, aby była kompletna i
poprawna samodzielnie, ponieważ to jedyna wersja, która się wykona.

:::

### `@inline(always)` oraz `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Używaj oszczędnie — własne heurystyki LLVM są bardzo dobre. Zarezerwuj te
atrybuty dla przypadków potwierdzonych profilowaniem.

### Rozwijanie pętli i wskazówki wektoryzacji {#loop-unrolling-and-vectorisation-hints}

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
2. **Arenę** (`GenerationalArena<T>`) — jedna alokacja z góry, zwalnianie
   zbiorcze w czasie O(1).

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

Serializuje to cały ruch przez blokadę. Zamiast tego pobierz potrzebne dane,
zwolnij strażnika, a dopiero potem wywołaj `await`.

```verum
// Nie rób tak
let mut guard = mu.lock().await;
let data = guard.fetch_or_load().await;     // blokuje innych wywołujących
guard.commit(data);

// Rób tak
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

### Używaj `spawn_blocking` do zadań obciążających CPU {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Rezerwuje wątek z puli wątków roboczych, dzięki czemu egzekutor asynchroniczny
może dalej obsługiwać pozostałe zadania.

### Wybierz odpowiedni egzekutor {#pick-the-right-executor}

Domyślny to `full`. Dla obciążeń jednowątkowych wrażliwych na opóźnienia (gry,
GUI, systemy wbudowane) wypróbuj `single_thread` — usuwa narzut synchronizacji
przy każdym wybudzeniu zadania.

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
codegen-units = 256      # większa równoległość
lto = "off"
incremental = true

[profile.release]
codegen-units = 16
lto = "thin"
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
