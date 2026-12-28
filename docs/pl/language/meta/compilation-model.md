---
sidebar_position: 2
title: "Model kompilacji"
description: "Jak kompilator Verum planuje metaprogramowanie — architektura wieloprzebiegowa, piaskownica meta, gwarancje determinizmu oraz limity zasobów."
locale: "pl"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/pl/docs/language/meta/compilation-model"
---

# Model kompilacji metaprogramowania {#the-metaprogramming-compilation-model}

Metaprogramowanie jest wbudowane w potok kompilacji Verum, a nie doklejone jako
preprocesor tekstowy. Na tej stronie wyjaśniono, **kiedy** uruchamiany jest kod
czasu kompilacji, **na co** zezwala i czego zabrania piaskownica oraz **jakie**
limity zasobów strzegą każdego wykonania.

## Szybki start {#quick-start}

Oblicz wyrównaną stałą układu podczas ewaluacji w czasie kompilacji i użyj
ponownie tej samej funkcji `@const` w czasie wykonania:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## Problem jajka i kury {#the-chicken-and-egg-problem}

W naiwnym potoku jednoprzebiegowym rozwiązywanie nazw wymaga, aby każdy
generowany element istniał przed uruchomieniem, natomiast rozwijanie makr wymaga,
aby zadeklarowane typy oraz elementy z innych plików były widoczne przed
rozwinięciem.

Verum unika tego konfliktu dzięki **wieloprzebiegowemu modelowi kompilacji**,
który rejestruje deklaracje ze wszystkich modułów przed uruchomieniem rozwijania
lub sprawdzania semantycznego.

### Przebieg 1 — Parsowanie + Rejestracja {#pass-1-parse-register}

Pliki źródłowe w cogu są parsowane do drzew AST, a faza rejestru meta
(`crates/verum_compiler/src/phases/meta_registry_phase.rs`) skanuje deklaracje
najwyższego poziomu przed uruchomieniem jakiegokolwiek rozwijania makr:

- Rejestruje deklaracje `meta fn`, procedury obsługi `@derive_macro("Name")`,
  `@tagged_literal("tag")`, `@interpolation_handler("name")` oraz deklaracje
  `@differentiable` w `MetaRegistry` i `LiteralRegistry`.
- Zapisuje deklaracje `extern` FFI, aby piaskownica meta mogła blokować wywołania
  obcych funkcji w czasie kompilacji.
- Sprawdza cykliczne zależności między funkcjami meta (`M005`).

Na końcu Przebiegu 1 kompilator dysponuje międzyplikowym widokiem wszystkich
zarejestrowanych procedur obsługi niezależnie od kolejności plików czy deklaracji.

### Przebieg 2 — Rozwijanie makr {#pass-2-expand-macros}

Korzystając z rejestrów z Przebiegu 1, `MacroExpansionPhase`
(`crates/verum_compiler/src/phases/macro_expansion.rs`, wpięta do
`verum_compiler::api::compile_with_config`) rozwija konstrukcje czasu
kompilacji:

1. Wbudowane derywacje generują zwykłe bloki `implement`
   (`verum_compiler::api::compile_with_config` uruchamia `expand_source_derives`
   dla `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow` oraz `MysqlTypedRow` przed
   Przebiegiem 1; `MacroExpansionPhase` korzysta z `DeriveRegistry::new()`, który
   obok tych sześciu obejmuje `Debug`, `Default`, `Serialize`, `Deserialize`,
   `Display`, `Error`, `Builder`, `ShellRender` oraz `Command`, podczas gdy `Ord`
   jest wstrzykiwane na projektowej ścieżce parsowania w
   `pipeline/derive_inject.rs`).
2. Literały znakowane (`LiteralKind::Tagged`) są parsowane i walidowane
   przez `LiteralRegistry`.
3. `MetaLinter` analizuje funkcje meta pod kątem niebezpiecznych wzorców (`@safe`/`@unsafe`).
4. Wstawki `quote` są rozwijane pod kontrolą systemu higieny, po czym następuje
   sprawdzenie higieny po wstawieniu, aby wychwycić przypadkowe przechwycenie nazw.

:::note{title="Domyślny potok CLI a MacroExpansionPhase"}

Domyślny `CompilationPipeline` CLI (`verum check`, `verum run`, `verum build`)
nie wywołuje `LiteralRegistry::parse_literal` na literałach znakowanych:
`verum_fast_parser` sprawdza podstawową strukturę dla `json#` i `sh#`,
`verum_types` przypisuje nominalne typy znaczników, a `verum_vbc` obniża `sh#`
bezpośrednio do `ShellCommand.new(...)`. Zobacz
**[Literały znakowane](/pl/docs/language/tagged-literals)** oraz
**[Procedury obsługi literałów](./literal-handlers)**, aby poznać dokładną
granicę potoków.

:::

### Przebieg 3 — Analiza semantyczna {#pass-3-semantic-analysis}

Po rozwinięciu na rozwiniętym AST uruchamiana jest inferencja typów, sprawdzanie
uściśleń, analiza CBGR, sprawdzanie kontekstów oraz weryfikacja. Komunikaty o
błędach i diagnostyka LSP działają na rozwiniętym kodzie, wskazując w źródle
miejsca pochodzenia.

### Rozwiązywanie międzyplikowe w praktyce {#cross-file-resolution-in-practice}

```verum
// plik: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// plik: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

Ponieważ Przebieg 1 rejestruje deklaracje we wszystkich modułach, zanim Przebieg 2
rozwinie atrybuty, wyprowadzenia dla `UserRecord` widzą `User` bez ręcznego
porządkowania plików ani deklaracji wyprzedzających.

## Piaskownica meta {#the-meta-sandbox}

Ponieważ `meta fn` działa wewnątrz kompilatora, nieograniczone operacje wejścia/wyjścia,
zegary, losowość lub podprocesy naruszałyby powtarzalność kompilacji i pamięć
podręczną przyrostową. Verum wymusza **piaskownicę** dla wykonania w czasie
kompilacji podczas parsowania, statycznego lintingu i ewaluacji.

### Na co zezwala piaskownica {#what-the-sandbox-allows}

| Kategoria | Dozwolone operacje |
|-----------|--------------------|
| Czyste obliczenia | Cała arytmetyka, logika, sterowanie przepływem, dopasowywanie wzorców |
| Kolekcje | `List`, `Map`, `Set`, `Text` |
| Cytowanie | `quote { ... }`, `QuoteBuilder`, manipulacja `TokenStream` |
| Refleksja | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Diagnostyka | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Higiena | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Zasoby kompilacji | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (tylko do odczytu w obrębie projektu) |
| Buforowanie | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Równoległa praca meta | `meta async fn` do obliczeń czasu kompilacji obciążających CPU |

### Czego zabrania piaskownica {#what-the-sandbox-forbids}

| Kategoria | Zabronione operacje | Kod błędu |
|-----------|---------------------|-----------|
| Sieciowe I/O | Gniazda, klienci HTTP, dowolne wywołania sieciowe | `M306` |
| Nieograniczone I/O plikowe | Dowolny zapis na systemie plików lub dowolny odczyt poza `BuildAssets` / katalogiem głównym projektu (`..` lub ścieżki bezwzględne) | `M306`, `M308` |
| Zegar i losowość | Zegary systemowe, timery monotoniczne, generatory RNG | `M301` |
| Tworzenie procesów i FFI | Uruchamianie podprocesów i wywołania `extern` FFI | `M301` |
| Bloki `unsafe` | Surowe wskaźniki / konstrukcje `unsafe` wewnątrz kodu meta | `M307` |
| Mutowalne zmienne globalne | Współdzielony mutowalny stan globalny między wywołaniami | `M301` |

Zabronione operacje są odrzucane statycznie lub przy wejściu do ewaluacji z
diagnostyką piaskownicy (`M301`–`M308`).

### Gwarancje determinizmu {#determinism-guarantees}

1. **Wynik wyznaczony przez wejście.** Przy tych samych tokenach źródłowych i
   danych `BuildAssets` funkcja meta zwraca identyczny wynik przy każdej kompilacji.
2. **Możliwość buforowania.** `MacroState.cache_get` / `cache_set` oraz pamięć
   podręczna przyrostowa kompilatora indeksują wyniki odciskami danych wejściowych.
3. **Powtarzalne kompilacje.** Kompilacja tego samego coga na różnych maszynach
   wytwarza identyczny wynik VBC (kod bajtowy Verum) oraz metadane dowodów.
4. **Bezpieczna dystrybucja cogów.** Odbiorcy mogą weryfikować cogi niosące dowody
   bez konieczności zaufania maszynie budującej autora.

### `BuildAssets` — pliki tylko do odczytu w zakresie projektu {#buildassets-project-scoped-read-only-files}

Wczytywanie plików wersji, schematów lub statycznych szablonów korzysta z
kontekstu `BuildAssets`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

Reguły egzekwowane przez `BuildAssets`:

- Ścieżki są rozwiązywane względem katalogu głównego projektu lub
  skonfigurowanych katalogów zasobów; ścieżki bezwzględne i przechodzenie `..`
  są blokowane (`M308`).
- Dowiązania symboliczne wskazujące poza katalog główny projektu są odrzucane
  przed odczytem.
- Nie istnieje API do zapisu; funkcje meta nie mogą modyfikować systemu plików.
- Odczyty zasobów integrują się ze śledzeniem zależności (`MacroState.depend_on_file`).

## Asynchroniczne funkcje meta {#meta-async-functions}

`meta async fn` wspiera równoległe prace czasu kompilacji obciążające CPU (na
przykład jednoczesne przetwarzanie niezależnych typów lub schematów):

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

Reguły piaskownicy pozostają rygorystycznie egzekwowane wewnątrz `meta async fn`:
konteksty I/O czasu wykonania (`Http`, `FileSystem`, `Database`) nigdy nie są w
zasięgu w czasie kompilacji.

## Linter meta {#the-meta-linter}

Poza twardymi kontrolami piaskownicy, `MetaLinter`
(`crates/verum_compiler/src/meta/linter/`) statycznie analizuje ciała `meta fn`
pod kątem zagrożeń bezpieczeństwa i poprawności:

- **Wzorce bezpieczeństwa (błędy):** wstrzykiwanie SQL, wstrzykiwanie poleceń,
  przechodzenie ścieżek, dynamiczne wykonywanie kodu, niebezpieczny dostęp do
  pamięci, ukryte I/O, mutacja globalna oraz ujawnienie wrażliwych danych.
- **Ostrzeżenia bezpieczeństwa i wydajności:** nieescapowana konkatenacja lub
  formatowanie napisów z danymi zewnętrznymi, niesprawdzane rzutowania, potencjalne
  paniki w czasie kompilacji (`panic` / `unwrap`), nieograniczona rekurencja lub
  pętle, dostęp do API czasu wykonania, operacje niedeterministyczne oraz wysoka
  złożoność cyklomatyczna.
- **Adnotacje bezpieczeństwa:** funkcja `meta fn` oznaczona `@safe` nie przechodzi
  lintingu, jeśli wykryto jakikolwiek niebezpieczny wzorzec; funkcja bez adnotacji
  z wykrytymi niebezpiecznymi wzorcami otrzymuje ostrzeżenie i jest automatycznie
  oznaczana jako `@unsafe`.

Pełny katalog diagnostyki znajduje się na stronie [Diagnostyka](./error-codes).

## Limity zasobów czasu kompilacji {#compilation-time-resource-limits}

Każde wywołanie meta wykonuje się w ramach jawnych limitów zasobów egzekwowanych
przez `ResourceLimiter` (`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`):

| Zasób | Domyślnie w piaskownicy | Profil restrykcyjny | Profil permisywny | Kod błędu |
|-------|-------------------------|---------------------|-------------------|-----------|
| Iteracje pętli | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Głębokość rekurencji | `1_000` (`DEFAULT_RECURSION_LIMIT = 256` w `core.meta`) | `100` | `10_000` | `M303` |
| Alokacja pamięci | `100 MB` (`DEFAULT_MEMORY_LIMIT = 64 MB` w `core.meta`) | `10 MB` | `1 GB` | `M302` |
| Limit czasu wykonania | `30_000 ms` (30 s) | `5_000 ms` (5 s) | `300_000 ms` (5 min) | `M305` |

Funkcja `meta fn` może sprawdzać swoje aktywne limity w czasie kompilacji
poprzez `MetaRuntime` (`MetaRuntime.recursion_limit()`, `iteration_limit()`,
`memory_limit()`, `timeout_ms()`) lub dla danego etapu poprzez `StageInfo`
(`stage_recursion_limit()`, `stage_iteration_limit()`, `stage_memory_limit()`,
`stage_timeout_ms()`).

Gdy makro zbliża się do budżetu zasobów, należy buforować powtarzające się
pod-obliczenia za pomocą `MacroState.memo` / `MacroState.cache_set`, zamiast
polegać na wyższych limitach.

## Obserwowalność {#observability}

Diagnostyka czasu kompilacji emitowana przez `CompileDiag` trafia bezpośrednio do
`verum build`, `verum check` oraz LSP, a `MetaBench` udostępnia w kodzie meta
timery i liczniki pamięci czasu kompilacji. Dedykowana flaga CLI do zrzucania
rozwiniętego źródła (taka jak `--show-expansions`) nie jest obecnie zaimplementowana
w `verum build` ani `verum check`.

## Zobacz także {#see-also}

- **[Rodzaje makr](./macro-kinds)** — formy wyprowadzające, atrybutowe,
  funkcjopodobne oraz deklaratywne.
- **[Cytowanie i higiena](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder`
  oraz higiena oparta na zbiorach zakresów.
- **[Etapowanie](./staging)** — cytowanie N-etapowe, `lift` oraz referencje
  międzyetapowe.
- **[API strumienia tokenów](./token-api)** — `TokenStream`, `Token`, `Literal`
  oraz `MetaSpan`.
- **[Diagnostyka](./error-codes)** — wszystkie kody `M0xx`–`M6xx`, `E0410`,
  `E0441`–`E0446` i `W04xx` emitowane przez podsystem meta.
