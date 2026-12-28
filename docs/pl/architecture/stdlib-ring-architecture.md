---
sidebar_position: 21
title: Architektura pierścieniowa biblioteki standardowej
description: "Dziewięciopierścieniowa acykliczna architektura zależności biblioteki core/ języka Verum, pierścienie spójne, profile środowiska uruchomieniowego oraz prekompilowane archiwum .vbca."
locale: "pl"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/pl/docs/architecture/stdlib-ring-architecture"
---

# Architektura pierścieniowa biblioteki standardowej {#standard-library-ring-architecture}

Biblioteka standardowa języka Verum mieści się w jednym warstwowym drzewie — `core/` — podlegającym weryfikowanemu maszynowo prawu zależności w pliku `core/rings.toml` i kompilowanym z wyprzedzeniem do wbudowanego archiwum kodu bajtowego (`runtime.vbca`) wraz z ładowanym na żądanie plikiem towarzyszącym metadanych (`runtime.core_metadata`).

Każdy moduł w `core/` należy do jednego z **dziewięciu uporządkowanych pierścieni**, od prymitywnego słownictwa języka w Pierścieniu `0` aż po klientów integracji usług zdalnych w Pierścieniu `5.5`. Obowiązujące prawo jest proste:

> **Moduł w pierścieniu `N` może zależeć wyłącznie od pierścieni `< N` lub acyklicznie w obrębie pierścienia `N`. Krawędzie skierowane w górę nigdy nie istnieją, a cykle wewnątrz pierścienia są zabronione poza jawnie zadeklarowanymi pierścieniami spójnymi.**

```verum
// Jawne, selektywne importy (mount) utrzymują rzetelność zależności niskich pierścieni:
// zamontowanie podmodułu definiującego celuje w Pierścień 0 zamiast parasola z Pierścienia 2.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Szybki start {#quick-start}

Połącz prymitywy Pierścienia 0 (`core.base`, `core.collections.list`,
`core.text.text`) z prekompilowanego archiwum `core/` w jednym uruchamialnym
skrypcie (Pierścień 1 obejmuje warstwę `platform` — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — natomiast
Pierścień 2 udostępnia moduły parasolowe `core.collections` oraz `core.text`):

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Dlaczego jedna warstwowa biblioteka `core/` {#single-layered-core}

### Model mentalny {#mental-model}

Zamiast dzielić bibliotekę standardową na osobne pakiety `core`, `alloc` i `std` — w których identyczne protokoły i adaptery trzeba powielać na granicach pakietów — Verum organizuje całą bibliotekę jako **jeden zunifikowany `cog` `core/`** kompilowany do `runtime.vbca`. Docelowe podzbiory możliwości są wybierane w czasie kompilacji za pomocą profili `@cfg(runtime = ...)` zamiast przełączania pakietów bibliotecznych.

### Profile środowiska uruchomieniowego (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Profil | Selektor `@cfg` | Konfiguracja środowiska (`core.runtime`) | Możliwości i docelowe zastosowanie |
|---|---|---|---|
| Pełny (`Full`) | `@cfg(runtime = "full")` | `FullRuntime` | Asynchroniczny egzekutor z kradzieżą pracy (work-stealing), alokator sterty CBGR, wątki OS, natywny sterownik I/O (`io_uring` / `kqueue` / `IOCP`) |
| Jednowątkowy (`Single-thread`) | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Jednowątkowa asynchroniczna pętla zdarzeń dla WASM i środowisk o ograniczonych zasobach |
| Bez async (`No-async`) | `@cfg(runtime = "no_async")` | `SyncRuntime` | Synchroniczne blokujące I/O oraz wątki bez harmonogramu asynchronicznego |
| Bez sterty (`No-heap`) | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Alokatory stosowe, arenowe i ze stałą pulą (`core.runtime.stack_alloc`) bez dynamicznej sterty |
| Wbudowany (`Embedded`) | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Minimalne funkcje wbudowane (intrinsics) jądra, statyczne bufory pierścieniowe i obsługa paniki bare-metal dla mikrokontrolerów |
| Bez runtime (`No-runtime`) | `@cfg(runtime = "none")` (także tryb `no_runtime`) | `core.sys.no_runtime` | Synchroniczne zaślepki (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) z zerowym rozruchem środowiska uruchomieniowego |

Podczas domyślnej prekompilacji archiwum plik `crates/verum_compiler/src/module_utils.rs` wyklucza podmoduły ograniczone do zredukowanych środowisk uruchomieniowych (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — konkretnie `core/sys/embedded.vr` oraz `core/sys/no_runtime.vr`), dzięki czemu zaślepki zredukowanego runtime nigdy nie kolidują z typami pełnego runtime w `runtime.vbca`. Bramki docelowego systemu operacyjnego i architektury (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) pozostają w grafie modułów, aby kompilacja krzyżowa zawsze widziała wszystkie deklaracje platformowe.

### Dyscyplina wyselekcjonowanego preludium {#curated-prelude-discipline}

Plik `core/mod.vr` wymusza ścisłą zasadę włączania do `core.prelude`: **nazwa trafia do preludium wyłącznie wtedy, gdy gramatyka języka, weryfikator typów lub `@derive` wymagają jej obecności w zasięgu wszędzie**.

- Preludium jawnie reeksportuje wyselekcjonowane podmoduły `base` (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, bazowe protokoły `iterator` i konstruktory zakresów, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, docelowe dla kompilatora formatery debugowania (`text.format.{format_debug, format_debug_text}`) oraz `List`, `Map`, `Set` montowane bezpośrednio z ich definiujących podmodułów w Pierścieniu `0` (`collections.{list,map,set}`).
- Narzędzia domenowe, prymitywy synchronizacji, funkcje matematyczne oraz standardowe usługi `context` (`Database`, `Logger`, `Clock`, `FileSystem`) nigdy nie są eksportowane w sposób niejawny — kod montuje je jawnie, respektując zasadę jawnych zależności języka Verum.

---

## 2. Dziewięciopierścieniowe prawo zależności (`core/rings.toml`) {#nine-ring-dependency-law}

Warstwowa struktura `core/` jest zadeklarowana jako dane w pliku `core/rings.toml`. Pierścienie używają indeksów liczbowych — w tym indeksów ułamkowych (`0.5`, `1.5`, `5.5`) — ponieważ prawo zależności porównuje wyłącznie porządek liczbowy (`ring(src) < ring(dst)`). Wstawienie pośredniej granicy semantycznej kosztuje jedną sekcję TOML bez przenumerowywania istniejących pierścieni.

```mermaid
flowchart BT
    R0["Pierścień 0 · primitive (spójny)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Pierścień 0.5 · contract<br/>context.random, base.serde"]
    R1["Pierścień 1 · platform (spójny)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Pierścień 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Pierścień 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Pierścień 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Pierścień 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Pierścień 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Pierścień 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Pełny wykaz pierścieni {#complete-ring-roster}

Każdy moduł biblioteki standardowej i nadpisanie podmodułu zadeklarowane w `core/rings.toml`:

| Pierścień | Nazwa | Spójny | Zadeklarowane moduły (`core/rings.toml`) | Rola architektoniczna |
|---|---|---|---|---|
| `0` | `primitive` | Tak (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Słownictwo języka nazywane przez gramatykę, weryfikator typów, `@derive` i preludium |
| `0.5` | `contract` | Nie | `context.random`, `base.serde` | Czyste kontrakty protokołów i `context` zależne wyłącznie od Pierścienia `0`, bez implementacji platformowych ani I/O |
| `1` | `platform` | Tak | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Granica sprzętu, metadanych celu, prymitywów SIMD, wywołań systemowych (syscall), alokatora CBGR, porządkowania pamięci, środowiska procesu i wartości adresowych |
| `1.5` | `byte-primitive` | Nie | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Czyste obliczenia na bajtach: skróty, kluczowane kody MAC, entropia, operacje stałoczasowe, krzywe eliptyczne, funkcje KDF, szyfry i AEAD |
| `2` | `data` | Nie | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Kontenery, formatowanie, serializacja, matematyka algebraiczna, pomocniki SIMD na poziomie bajtów, parsowanie URL, pomocniki przerwań, synchroniczne I/O, zegary ścienne/monotoniczne, blokady i algorytmy na wartościach |
| `3` | `runtime` | Nie | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Usługi wykonawcze: egzekutory asynchroniczne, zadania, kanały, strukturalny nadzór, zakresy kontekstów DI, obserwatory sygnałów, obserwowalność i matematyka wspierana przez runtime |
| `4` | `language-services` | Nie | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Metaprogramowanie czasu kompilacji, manifesty i podpisywanie pakietów, mostki jądra dowodzenia, interfejsy API weryfikacji, osadzone skryptowanie i diagnostyka |
| `5` | `domain` | Nie | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Pełne podsystemy aplikacyjne: klienci SQLite/Postgres/MySQL, sieć HTTP/TLS/QUIC, bezpieczeństwo X.509/polityk, TUI, DSL-e CLI/powłoki, adaptery |
| `5.5` | `integration-client` | Nie | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Klienci integracyjni wykonujący wywołania sieciowe, umiejscowieni ściśle powyżej `net` (Pierścień `5`) |

:::tip{title="Umiejscowienie zależy od gwarancji, a nie od tematyki"}
Nazwy katalogów odzwierciedlają tematykę widoczną dla użytkownika, natomiast umiejscowienie w pierścieniu odzwierciedla **gwarancje zależności**. Przykładowo `security.cipher`, `security.aead`, `security.ecc` oraz `security.kdf.{hkdf,pbkdf2}` znajdują się w `core/security/`, ponieważ są algorytmami kryptograficznymi, lecz spoczywają w Pierścieniu `1.5`, aby TLS i QUIC w `net` (Pierścień `5`) mogły szyfrować pakiety bez tworzenia cyklu `net <-> security`. Z kolei `security.x509.crl_client` oraz `ocsp_client` wykonują zapytania HTTP i znajdują się w Pierścieniu `5.5` powyżej `net`, podczas gdy parsowanie certyfikatów offline pozostaje w Pierścieniu `5`.
:::

---

## 3. Pierścienie spójne, `inherited_budget` i zadeklarowane wyjątki {#cohesive-rings-and-enforcement}

### Mechaniczne egzekwowanie w CI {#mechanical-enforcement-in-ci}

Skrypt `scripts/ci/check_core_rings.py` (wywoływany przez `make check-rings`) parsuje każdą instrukcję `mount` w plikach `core/**/*.vr` i egzekwuje cztery niezmienniki:

```bash
# Egzekwowanie prawa pierścieni (niezerowy kod wyjścia przy nieumieszczonym module, krawędzi w górę, cyklu lub przekroczeniu budżetu)
python3 scripts/ci/check_core_rings.py

# Wypisanie pełnego spisu zależności międzymodułowych
python3 scripts/ci/check_core_rings.py --census
```

1. **Kompletność**: każdy plik `.vr` w `core/` musi zostać przypisany do pierścienia na podstawie najdłuższego zadeklarowanego prefiksu w `core/rings.toml`. Dodanie nowego modułu najwyższego poziomu bez przypisania mu pierścienia powoduje niepowodzenie bramki.
2. **Zakaz krawędzi skierowanych w górę**: dowolny `mount` z pierścienia `rs` do pierścienia `rd` przy `rd > rs` kończy się błędem, chyba że został jawnie wpisany w sekcji `[exceptions]`.
3. **Acykliczność wewnątrz pierścienia**: krawędzie między dwoma różnymi modułami w *tym samym* pierścieniu (`text -> collections`, `io -> time`) są legalną strukturą poziomą, ale każdy cykl między dwoma osobno umieszczonymi jednostkami w pierścieniu niespójnym powoduje niepowodzenie bramki.
4. **Pełna widoczność instrukcji `mount`**:
   - **Montowania główne (`mount core.*;` / `mount core.{...};`)** są rozwijane do dokładnych podmodułów definiujących reeksportowanych przez `core/mod.vr`, co uniemożliwia przemycenie krawędzi w górę przez reeksport główny do setek plików.
   - **Względne montowania `super.`** są rozwiązywane względem systemu plików, dzięki czemu wyjścia w górę drzewa modułów (takie jak `mount super.super.mem.allocator.{...};`) są sprawdzane identycznie jak montowania bezwzględne.
   - **Dopasowywanie ścieżek z uwzględnieniem wielkości liter** zapewnia, że macOS i Linux wyznaczają identyczne krawędzie modułów, gdy nazwa symbolu różni się od nazwy pliku wyłącznie wielkością liter (np. `collections.List` vs. `collections/list.vr`).

### Dlaczego Pierścień `0` i Pierścień `1` są spójne {#why-ring-0-and-ring-1-are-cohesive}

Pierścień ustawia `cohesive = true` wyłącznie wtedy, gdy jego członkowie są wzajemnie zależni z konieczności matematycznej lub systemowej, tak że rozcięcie cyklu wymusiłoby sztuczne powielanie kodu:

- **Pierścień `0` (`primitive`)**: `Maybe.ok_or` konwertuje na `Result`, podczas gdy `Result.ok` konwertuje z powrotem na `Maybe`; `base` oraz `intrinsics` polegają na sobie wzajemnie; `base` używa `List`, `Map`, `Set` i `Text` w sygnaturach jądra, podczas gdy `collections.list` polega na `base.{coercion,memory,ordering}`.
- **Pierścień `1` (`platform`)**: blokujące operacje atomowe w `sync.atomic` wywołują syscalle futex systemu operacyjnego w `sys.{linux,darwin,windows}.thread`, podczas gdy `sys.windows.winsock2` wymaga `AtomicInt` do ochrony inicjalizacji Winsock; `intrinsics.lowlevel` czyta `sys.linux.auxv` w celu sondowania możliwości CPU, podczas gdy `sys` buduje na niskopoziomowych funkcjach wbudowanych; `mem` bezpośrednio wywołuje syscalle pamięci wirtualnej `sys`.

Sprawdzanie cykli pomija *wyłącznie* pierścienie jawnie oznaczone jako `cohesive = true`. Każdy inny pierścień (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) wymusza ścisły porządek DAG wśród swoich umieszczonych jednostek.

### Rozwiązywanie według najdłuższego prefiksu i wąskie nadpisania podmodułów {#longest-prefix-resolution-narrow-submodule-overrides}

Pierścień pliku jest wyznaczany przez **najdłuższy zadeklarowany prefiks** w `core/rings.toml`. Pozwala to pojedynczemu katalogowi widocznemu dla użytkownika obejmować w przejrzysty sposób wiele pierścieni:

- **Obniżone nadpisania**: `collections.{list,map,set,slice}` oraz `text.{text,char,binary64}` schodzą do Pierścienia `0`, podczas gdy wyspecjalizowane kontenery (`deque`, `btree`, `bloom`) oraz wyrażenia regularne i formatowanie pozostają w Pierścieniu `2`; `sync.atomic` i `net.addr` schodzą do Pierścienia `1`, podczas gdy muteksy pozostają w Pierścieniu `2`, a rozwiązywanie DNS (`net.resolve`) pozostaje w Pierścieniu `5`; `net.url` schodzi do Pierścienia `2`.
- **Podwyższone nadpisania**: `base.serde` trafia do Pierścienia `0.5` (protokoły serializacji nieużywane w Pierścieniu `0`), `base.env` trafia do Pierścienia `1` (zapytania o środowisko OS), `simd.bytes`, `sys.interrupt` oraz algorytmy wartościowe (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) trafiają do Pierścienia `2`, a `sys.signal` trafia do Pierścienia `3` obok `signal`.

Ponieważ rozwiązywanie po prefiksie widzi moduły parasolowe w ich własnym pierścieniu, pliki Pierścienia `0` muszą importować podmoduły definiujące (`mount core.collections.list.List;`) zamiast parasola z Pierścienia `2` (`mount core.collections.List;`), co wprowadziłoby zależność skierowaną w górę.

### Mechanizm zapadkowy `inherited_budget` dla Pierścienia `0` {#the-ring-0-inheritedbudget-ratchet}

Dziedziczenie po najdłuższym prefiksie oznacza, że nowy plik utworzony wewnątrz `core/base/` lub `core/intrinsics/` po cichu trafia do Pierścienia `0`, o ile nie otrzyma jawnego nadpisania. Aby zapobiec rozrostowi fundamentu bez konieczności dopisywania szablonowych wpisów dla każdego pliku prymitywnego, sekcja `[ring.0]` deklaruje:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

Skrypt `check_core_rings.py` zlicza każdy moduł trafiający do Pierścienia `0` wyłącznie przez dziedziczenie prefiksu nadrzędnego (z wyłączeniem wpisów jawnie wymienionych w `ring.0.modules`). Liczba ta może swobodnie spadać (a weryfikator podpowiada obniżenie budżetu, aby utrwalić redukcje); przekroczenie `inherited_budget` powoduje niepowodzenie CI i wymaga umieszczenia nowego pliku w jego właściwym pierścieniu albo uzasadnienia zwiększenia budżetu w `core/rings.toml`.

### Zadeklarowane wyjątki (`[exceptions]`) {#declared-exceptions-exceptions}

Gdy przeniesienie krawędzi w którąkolwiek stronę pogorszyłoby architekturę, plik `core/rings.toml` dopuszcza wąsko zakrojony wpis w sekcji `[exceptions]`. Każdy wyjątek jest **wyraźnie wypisywany przy każdym uruchomieniu weryfikatora** (nigdy ukrywany) i musi dokumentować zarówno to, dlaczego alternatywy są gorsze, jak i to, jaka zmiana architektoniczna pozwoli go wycofać:

| Zadeklarowany wyjątek | Powód | Ścieżka wycofania |
|---|---|---|
| `base.memory -> mem` | Kontrole referencji CBGR w Pierścieniu `0` potrzebują `AllocationHeader`, `HEADER_SIZE` oraz `cbgr_alloc`/`cbgr_dealloc`, podczas gdy `mem` zależy od wywołań systemowych `mmap` OS w Pierścieniu `1`. | Wydzielić wolny od syscallów `mem/header.vr` do Pierścienia `0` i powiązać alokację bezpośrednio przez funkcje wbudowane CBGR (lub oddzielić czystą walidację referencji od pomocników alokujących). |
| `random.deterministic -> math.constants` | Próbkowanie rozkładu normalnego Boxa–Mullera w Pierścieniu `1.5` wymaga `PI`; podniesienie `random.deterministic` psuje `math.{tensor,simple}` w Pierścieniu `2`, natomiast obniżenie `math.constants` poszerza Pierścień `1` dla jednego konsumenta. | Wydzielić próbniki funkcji przestępnych albo dostarczyć samowystarczalną stałą, jeśli Pierścień `1.5` zostanie kiedykolwiek zawężony wyłącznie do jednorodnych generatorów PRNG. |
| `random.deterministic -> math.elementary` | Rozkłady przestępne (`normal_01`, `exponential`, `gamma`) wymagają skalarnych funkcji `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` oraz `floor`. | Powiązane z `math.constants` powyżej. |

---

## 4. Prekompilowane archiwum (`.vbca` v1.2) i metadane (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Kompilowanie wszystkich 53 modułów najwyższego poziomu z `core/` ze źródeł przy każdym `verum check` lub `verum build` wprowadzałoby zaporowe opóźnienie zimnego startu. Zamiast tego Verum prekompiluje `core/` jednorazowo podczas budowania zestawu narzędzi za pomocą samodzielnego pliku wykonywalnego `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) i osadza zweryfikowane wyniki bezpośrednio w binarium kompilatora.

### Potok budowania i rygorystyczna polityka publikacji {#build-pipeline-strict-publication-policy}

Program `verum_stdlib_precompiler` celowo nie zawiera osadzonego archiwum (przerywając błędne koło rozruchu). Działając na zwykłym stosie wątku roboczego OS pod kontrolą `verum_common::memory_budget::BudgetedAllocator`, funkcja `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) wykonuje pięć atomowych etapów:

1. **Migawka źródeł i weryfikacja żądania**: wykonuje migawkę `core/` do odizolowanego katalogu roboczego, aby równoległe edycje w przestrzeni roboczej nie mogły uszkodzić wypieku archiwum.
2. **Rozruchowa kompilacja VBC**: uruchamia `CompilationPipeline::compile_core` dla wszystkich 53 modułów najwyższego poziomu (plus wbudowane `prelude`), wykorzystując opcjonalną trwałą pamięć podręczną `.vbcm` per moduł indeksowaną skrótem kompilatora, celem docelowym, trybem walidacji i AST modułu. Dowolny błąd kompilacji przerywa publikację (`!result.errors.is_empty()` kończy wypiek niepowodzeniem).
3. **Odczyt kontrolny archiwum i generowanie plików towarzyszących**: odczytuje i waliduje przygotowane `runtime.vbca`, a następnie emituje `runtime.core_metadata` (`VRMETA2\0` v51) oraz `runtime.symbol_graph` (wstępnie przeskanowany indeks funkcji/symboli do szybkich leniwych wyszukiwań w archiwum).
4. **Podpisanie pokwitowania i atomowa publikacja**: zapisuje skrót treści BLAKE3 w pokwitowaniu wypieku, atomowo zmienia nazwy wszystkich przygotowanych plików wyjściowych na docelowe i weryfikuje opublikowane archiwum względem pokwitowania.
5. **Osadzenie w kompilatorze**: `crates/verum_compiler/build.rs` osadza `runtime.vbca`, `runtime.core_metadata` oraz `runtime.symbol_graph` w segmencie danych tylko do odczytu (`.rodata`) pliku wykonywalnego `verum`.

### Układ binarny: `runtime.vbca` (VBCA v1.2) i `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — Archiwum VBC v1.2 (crates/verum_vbc/src/archive.rs)      │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 bajty)                                                       │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ RAMKI MODUŁÓW I KOMPAKTOWE STRONY WSPÓŁDZIELONE (ArchiveFlags::SHARED_BASE)
│   FRAME    (tag 0): niezależny bazowy VbcModule skompresowany zstd      │
│   PAGE     (tag 1): anchor_id + tabela wierszy + łatki zstd + BLAKE3 (32B)
│                     (VBCA 1.2 dodaje odwracalny predyktor delta 8-B)   │
│   FOLLOWER (tag 2): 4-bajtowy indeks strony właściciela (nierekurencyjny)
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (pod index_offset)                                                │
│   Na moduł: name, data_offset, data_size, content_hash, indeksy zależn. │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 bajty, zero-copy w .rodata)                                  │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (odczyt O(1) bez dekodowania)                  │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ KOMPAKTOWY KATALOG (MetadataDirectory skompresowany zstd, dekod. < 2 ms)│
│   Spis szardów (offset, długości, skrót BLAKE3) + indeksy typów/prot./fn│
│   + znaczniki koercji + konstruktory wariantów + stałe pub. + dekl. kont.
├─────────────────────────────────────────────────────────────────────────┤
│ SZARDY PER MODUŁ (ciągłe ramki zstd ModuleMetadataShard)                │
│   Weryfikowane BLAKE3, ograniczona dekompresja, cache bez blokad (OnceLock)
└─────────────────────────────────────────────────────────────────────────┘
```

Kluczowe własności wydajnościowe obu formatów:

- **Strony współdzielone VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)**: wiele zserializowanych modułów biblioteki standardowej współdzieli rozległe fragmenty pul stałych, deskryptorów typów oraz skorelowanych tablic `(FunctionId, StringId)`. Ramka `PAGE` pożycza niezmienione zakresy bajtów z pojedynczej zwykłej kotwicy `FRAME` (referencje nigdy nie są rekurencyjne), weryfikuje integralność za pomocą końcowego 32-bajtowego odcisku strony BLAKE3 i stosuje odwracalny predyktor różnicowy o kroku 8 bajtów na długich skorelowanych ciągach literałów bez konieczności parsowania tablic VBC. Bezpieczny wątkowo `PageCache` na poziomie archiwum buforuje zdekodowane bazy i strony, dzięki czemu przeglądanie archiwum nigdy nie dekompresuje tej samej strony dwukrotnie.
- **Ładowany na żądanie schemat `VRMETA2\0` v51 (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: rozruch otwiera osadzony plik towarzyszący metodą zero-copy z `.rodata`, odczytuje 32-bajtowy `content_hash` w czasie stałym i dekoduje **wyłącznie** `MetadataDirectory` (budżet poniżej 2 ms, zero zmaterializowanych szardów modułów). Sprawdzanie typów dekoduje poszczególne ramki `ModuleMetadataShard` na żądanie — weryfikując skrót BLAKE3 każdego szardu i ograniczając wyjście zstd (limit 32 MiB na szard, limit 16 MiB na katalog) — eliminując nadmiarowe parsowanie `core/` przy każdym wywołaniu kompilatora.

---

## 5. Granice poddrzew platformowych i środowiska uruchomieniowego {#platform-and-runtime-boundaries}

Specyficzne dla platformy interfejsy systemu operacyjnego, specyficzne dla architektury funkcje wbudowane `@llvm_only` oraz zaślepki zredukowanego środowiska uruchomieniowego są odizolowane za jawnymi bramkami modułowymi `@cfg`, dzięki czemu przenośne górne pierścienie nigdy nie przeciekają zależnościami specyficznymi dla OS:

| Poddrzewo | Bramka `@cfg` | Odpowiedzialność granicy |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Należące do procesu asynchroniczne obserwatory sygnałów wspierane przez `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | Bezpośrednie ABI jądra `syscall` / `svc #0`, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | Wspierane ABI `libSystem.B.dylib`, `kqueue`, Darwin `errno`, wątkowość Mach / `ulock` |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, prymitywy synchronizacji Windows |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Alokator stosowy bare-metal, statyczny bufor pierścieniowy, obsługa paniki abort/halt |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` oraz `@cfg(runtime = "embedded")` | Synchroniczne zaślepki bez środowiska uruchomieniowego (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, portowe I/O, rejestry uprzywilejowane (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, rejestry systemowe, bariery pamięci, operacje na pamięci podręcznej (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Surowy tryb terminala POSIX `termios` (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Tryby wejścia/wyjścia i oczekiwanie na uchwyty w Windows Console API |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Współdzielone kolejki zadań z kradzieżą pracy / lokalne kolejki dla egzekutorów asynchronicznych |

Przenośne fasady znajdują się bezpośrednio powyżej tych bramkowanych poddrzew, dzięki czemu wywołujący wybierają możliwości sprzętu lub systemu operacyjnego za pośrednictwem jednego spójnego API:

```verum
// Wzorzec stosowany w core/intrinsics/lowlevel/mod.vr oraz core/term/raw/mod.vr:
// poddrzewa platformowe są bramkowane przez @cfg, podczas gdy przenośne punkty wejścia rozdysponowują wywołania w czysty sposób.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Należy zauważyć, że `core.runtime.stack_alloc` (alokatory stosowe, arenowe i ze stałą pulą) celowo **nie** jest bramkowany przez `@cfg`: jego alokatory o stałych buforach nie niosą żadnych zależności od OS i pozostają równie użyteczne w zakresach o deterministycznym opóźnieniu w pełnym profilu runtime `full`, jak i na celach `no_heap` oraz `embedded`.

---

## Zobacz także {#see-also}

- [Przegląd biblioteki standardowej](/pl/docs/stdlib/overview) — katalog modułów dla użytkowników, ściągawka typów semantycznych i konwencje nazewnicze.
- [Konwencja statusu modułów stdlib](/pl/docs/stdlib/status-convention) — etykiety zgodności (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) i zasady dowodów audytowych.
- [Kontrakty funkcji wbudowanych, kopiowania wartości i ABI](/pl/docs/architecture/intrinsic-and-abi-contracts) — dyspozycja funkcji wbudowanych VBC, zwracane referencje, kopiowanie wartości, bufory bajtowe FFI i obniżanie do target-triple.
- [Architektura zero-libc](/pl/docs/architecture/no-libc-architecture) — rygorystyczne granice platformowe generowanego AOT i inspekcja artefaktów.
- [Kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode) — rodziny kodów operacji VBC i kodowanie instrukcji.
- [System modułów](/pl/docs/architecture/module-system) — rozwiązywanie `mount`, modyfikatory widoczności i struktura `cog`.
