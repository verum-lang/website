---
sidebar_position: 17
title: "System modułów"
description: "Jak moduł ładujący, rejestr, alokatory identyfikatorów, reguły słów kluczowych oraz rozwiązywanie metod współpracują podczas kompilacji w Verum."
locale: "pl"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/pl/docs/architecture/module-system"
---

# System modułów {#module-system}

Podsystem modułów jest jedynym źródłem prawdy przy rozwiązywaniu ścieżek
kropkowych, takich jak `core.mesh.xds.resources`, do (a) konkretnego pliku na
dysku oraz (b) stabilnego zbioru eksportowanych elementów widocznych dla
importerów. Aby było to poprawne, muszą zachodzić trzy powiązane ze sobą
niezmienniki:

1. **Jeden klucz kanoniczny na moduł.** Dany plik źródłowy musi być adresowalny
   przez dokładnie jedną ścieżkę kropkową po kanonizacji, niezależnie od tego,
   którą formą importu do niego dotarto.
2. **Jeden `ModuleId` na moduł.** Nawet jeśli wiele podsystemów niezależnie
   prosi o rozwiązanie tego samego modułu, wszystkie muszą uzgodnić ten sam
   numeryczny `ModuleId`.
3. **Jeden `ModuleRegistry` na kompilację.** Może istnieć wiele *widoków* na
   rejestr (poprzez uchwyty `Shared<RwLock<…>>`), ale stan za nimi musi
   stanowić jeden autorytatywny zapis.

Naruszenie któregokolwiek z tych trzech warunków powoduje tę samą klasę
objawów: ostrzeżenia `Conflicting export: 'X' already exported from ModuleId(Y)`,
w których ta sama nazwa i ten sam plik źródłowy pojawiają się dwukrotnie pod
różnymi identyfikatorami.

## Szybki start {#quick-start}

Zamontuj jawnie `core.collections.map.Map` i uruchom samodzielny licznik słów rozwiązywany poprzez kanoniczny rejestr modułów języka Verum:

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## Trzy podsystemy {#the-three-subsystems}

| Podsystem | Pakiet | Rola |
|-----------|--------|------|
| `ModuleLoader` | `verum_modules` | Wyszukuje pliki `.vr` na dysku, parsuje, buforuje drzewa AST |
| `ModuleRegistry` | `verum_modules` | Jest właścicielem załadowanych `ModuleInfo` oraz alokacji identyfikatorów |
| `Session` | `verum_compiler` | Jest właścicielem autorytatywnego rejestru oraz alokatorów identyfikatorów |

Każda kompilacja jest zakotwiczona w pojedynczej `Session`. Każdy moduł
ładujący oraz każdy kolejny konsument (wnioskowanie typów, generowanie kodu
VBC, weryfikacja) czyta poprzez uchwyty sesji.

## Kanonizacja — zapewnienie niezmiennika #1 {#canonicalisation-ensuring-invariant-1}

Ten sam plik może występować pod dwiema ścieżkami kropkowymi:

- Formą *bezwzględną* zadeklarowaną w źródle:
  `module core.mesh.xds.resources;`
- Formą *względną* wyprowadzoną z systemu plików (katalogiem głównym modułu
  ładującego jest `core/`, więc klucz pochodzący z systemu plików to
  `mesh.xds.resources`).

Obie muszą rozwiązać się do tego samego klucza. Ustawienie `cog_name` na
`ModuleLoader` i `ModuleRegistry` wymusza to zachowanie: każda ścieżka, której
pierwszy segment pasuje do nazwy `cog`, jest kanonizowana przez usunięcie tego
segmentu. Zarówno `CompilationPipeline::new_core`, jak i `CompilationPipeline::new` przypinają
`cog_name = "core"` na rejestrze całej sesji oraz na każdym module ładującym
utworzonym z sesji, dzięki czemu każdy moduł ładujący widzi tę samą regułę
kanonizacji.

## Zunifikowana alokacja identyfikatorów — zapewnienie niezmienników #2 i #3 {#unified-id-allocation-ensuring-invariants-2-and-3}

Alokacja `FileId` i `ModuleId` jest zarządzana centralnie przez `Session`,
aby niezależne moduły ładujące nigdy nie przydzielały kolidujących
identyfikatorów:

- `Session` jest właścicielem:
  - `next_file_id: Shared<AtomicU32>` — autorytatywnego alokatora `FileId`.
  - Autorytatywnego uchwytu `ModuleRegistry`, który jest właścicielem
    `ModuleRegistry::next_id: Shared<AtomicU32>` do alokacji `ModuleId`.
- `ModuleLoader` utrzymuje osobne liczniki `next_file_id` oraz `next_module_id`
  i przyjmuje współdzielone alokatory poprzez `set_file_id_allocator` oraz
  `set_module_id_allocator`.
- `Session::create_module_loader` podłącza oba współdzielone alokatory do
  każdego tworzonego przez siebie modułu ładującego.
- `Session::module_id_allocator()` oraz `Session::file_id_allocator()` wydają
  uchwyty `Shared<AtomicU32>` drugorzędnym modułom ładującym utworzonym w
  innych miejscach (takim jak `lazy_resolver` z `CompilationPipeline::new`).

Praktyczna zasada: **każdy `ModuleLoader` utworzony podczas kompilacji musi
zostać skonstruowany przez `session.create_module_loader()` lub musi jawnie
podłączyć oba alokatory przez settery**. Wywołanie `ModuleLoader::new(path)` w
izolacji tworzy prywatne liczniki i narusza niezmiennik #2.

## Jeden rejestr, a nie klon — niezmiennik #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` ma typ
`Shared<parking_lot::RwLock<ModuleRegistry>>` — ten sam typ uchwytu, którego
właścicielem jest `Session`. `TypeChecker::set_module_registry` klonuje
współdzielony uchwyt (podbicie licznika referencji) zamiast klonować zawartość
rejestru, dzięki czemu moduły ładowane leniwie i rejestrowane przez sesję są
natychmiast widoczne dla sprawdzania typów bez rozjazdu migawek.

## Deduplikacja eksportów — druga połowa {#export-deduplication-the-other-half}

Gdy niezmienniki #1–#3 są spełnione, `ExportTable::add_export` może
poprawnie przeprowadzać deduplikację. Jego reguła:

- Ta sama nazwa + ten sam rodzaj + ten sam `source_module` → brak operacji
  (deduplikacja reeksportu).
- Ta sama nazwa + jeden `Module`, jeden nie-`Module` → wygrywa nie-moduł
  (np. `public module panic;` + `public mount .panic.panic;`).
- Ta sama nazwa + `Type` vs `Function` + **ten sam** `source_module` →
  *kolizja przestrzeni nazw wariant-vs-typ* wewnątrz jednego modułu.
  Emituje ukierunkowaną diagnostykę:

  > konstruktor wariantu `Cluster` koliduje z `type Cluster` zadeklarowanym
  > w tym samym module — warianty spłaszczają się do przestrzeni nazw modułu
  > nadrzędnego; zmień nazwę wariantu lub typu

- W przeciwnym razie → **rzeczywisty** konflikt. Różny `source_module` przy tej
  samej nazwie i rodzaju oznacza, że dwa faktycznie różne moduły eksportują tę
  samą nazwę; zakres importera nie jest w stanie ich rozróżnić. Emituje:

  > konfliktujący eksport: `Cluster` jest już wyeksportowany jako typ z
  > `ModuleId(N)`; obie strony rozwiązują się do tej samej nazwy w zakresie
  > importującym — zmień nazwę jednej z nich lub schowaj jedną za
  > niepublicznym reeksportem

:::caution{title="Czego ta reguła nie obejmuje"}

Przeczytaj ostatnią klauzulę dosłownie: *obie strony rozwiązują się do tej
samej nazwy w **zakresie importującym***. Konflikt jest zgłaszany wtedy, gdy
importer byłby niejednoznaczny — nie wtedy, gdy dwa moduły po prostu deklarują
tę samą nazwę.

Sprawdzone na trzymodułowej bibliotece standardowej, w której dwa moduły
deklarują `public type S`, a trzeci używa gołej nazwy bez montowania
któregokolwiek z nich: wypiekanie (bake) emituje **zero** diagnostyk
konfliktującego eksportu i kończy się pomyślnie. Na warstwie deklaracji nic
nie protestuje.

Zamiast tego problem zachodzi warstwę niżej, w tablicy typów, i przebiega po
cichu. Tablica ta kluczuje tożsamość po parze *(prosta nazwa, rodzaj)* — jej
własne sprawdzenie spójności stwierdza, że dwa wpisy o tej samej nazwie i
rodzaju muszą współdzielić jeden identyfikator — więc dwa rekordy o tej samej
nazwie nie stanowią tam konfliktu, lecz jeden typ zarejestrowany dwukrotnie.
O tym, która deklaracja przetrwa, decydowały różne reguły dla różnych połówek
typu: identyfikator według ostatniego zgłoszenia, układ pól według pierwszej
rejestracji. Moduł mógł otrzymać własny konstruktor emitujący liczbę pól
innego modułu.

Aby przejrzeć powtarzające się nazwy typów w modułach biblioteki standardowej:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Wzorzec pomija opcjonalne modyfikatory typów (`affine`, `linear`, `unique`,
`shared`) przed nazwą typu, wymaga `is`, aby wykluczyć deklaracje typów
powiązanych protokołu (`type Item;`), oraz dopasowuje identyfikator typu
zaczynający się wielką literą.

Kolizja, której dwie deklaracje nie współdzielą żadnej nazwy pola, kończy się
głośnym błędem w miejscu emisji, gdzie kompilator odmawia zgadywania
nieznanego przesunięcia pola. Kolizja współdzieląca nazwę pola stanowi cichy
podzbiór, ponieważ nazwa *istnieje* w zachowanym układzie pól pod błędnym
indeksem.

:::

## Prywatność w trybie zapasowym przechodzenia po AST {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` wymusza `Visibility::Public` podczas
przechodzenia po AST modułu w trybie zapasowym tablicy eksportów. Deklaracje
prywatne pozostają niewidoczne dla importerów, co jest zgodne z jawną tablicą
eksportów i zapobiega wyciekaniu przechodnich referencji do typów prywatnych
do zakresu importera.

## Podsumowanie niezmienników {#invariant-summary}

| Zapobiegany tryb awarii | Przyczyna źródłowa | Mechanizm wymuszający |
|---|---|---|
| `Conflicting export: 'X' from ModuleId(N)` dla różnych identyfikatorów | Równoległe alokatory identyfikatorów | Zunifikowane liczniki `Session` |
| Ten sam plik zarejestrowany dwukrotnie | Niezkanonizowany prefiks `cog` | Usuwanie `cog_name` |
| `type not found: Y` przy rozwiązywaniu importowanego `type X { Y }` | Wyciek widoczności typu prywatnego | Przechodzenie po AST wyłącznie dla elementów publicznych |
| Nieaktualny zbiór modułów w checkerze typów po leniwym załadowaniu | Klonowane migawki rejestru | Współdzielony uchwyt `RwLock<ModuleRegistry>` |

## Unikalność nazw typów publicznych — kontrakt tablicy wariantów {#public-type-name-uniqueness-variant-table-contract}

Tablica konstruktorów wariantów, która obsługuje każde dopasowanie wzorca typu
sumarycznego, jest kluczowana po **prostej nazwie**, a nie po kwalifikowanej
ścieżce. Dwie deklaracje `public type Foo is …` aktywne jednocześnie w tej
samej konfiguracji budowania rejestrują swoje warianty pod tym samym kluczem
`Foo`; druga rejestracja po cichu przesłania warianty pierwszej, ujawniając się
później jako paniki czasu wykonania *„method `Foo.X` not found”* daleko od
miejsca ponownej deklaracji.

Zapadka obejmująca całą bibliotekę standardową wymusza unikalność w całym
katalogu `core/`. Sprawdzenie uwzględnia `@cfg` — typy za wzajemnie
wykluczającymi się atrybutami `@cfg(...)` (`target_os`, `target_arch`,
`runtime`) **nie** kolidują i mogą współdzielić prostą nazwę. Gdy równoległe
implementacje dla różnych wariantów cfg są rzeczywiście potrzebne, umieść
każdą za własnym `@cfg(...)` i użyj ponownie tej samej prostej nazwy.

Dyscyplina nazewnicza stosowana w `core/`, gdy dwie implementacje potrzebują
odrębnych typów pod tą samą nazwą koncepcyjną:

  * **Prefiks domenowy** dla implementacji bardziej lokalnej / mniej
    kanonicznej; implementacja o szerszym zasięgu zachowuje gołą nazwę.
    Przykład: wspólny dla różnych dostawców `core.database.common.error.DbError`
    zachowuje `DbError`; natywny dla SQLite w
    `core.database.sqlite.native.l7_api.database` staje się
    `SqliteApiDbError`.

  * **Prefiks dostawcy** dla protokołów sieciowych: `Pg…` (Postgres), `My…`
    (MySQL). Przykład: `PgFrame` / `MyFrameError` / `MySimpleQueryResult`.

  * **Prefiks warstwy** dla typów natywnych SQLite: `Sqlite…` dla
    wysokopoziomowej warstwy API (np. `SqliteValue` — typ komórki),
    `SqliteApi…` dla powierzchni C-API (np. `SqliteApiValue`,
    `SqliteApiDbError`), `SqliteStat…` dla rodzajów `sqlite3_stmt_status` /
    liczników (np. `SqliteStatStmtKind`).

  * **Sufiks funkcjonalny** dla typów znacznikowych: `…Mode` dla znaczników
    trybu transakcji (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Nazwa kanoniczna** pozostaje przy typie o szerszym zasięgu: `Frame` →
    `core.term.render.frame` (ramka renderowania TUI, centralna dla warstwy 3
    terminala); `core.database.postgres.wire.frame` staje się `PgFrame`.

## Słowa kluczowe zastrzeżone i nazwy parametrów {#reserved-keywords-and-parameter-names}

W `grammar/verum.ebnf` tylko **3 kluczowe słowa** są zastrzeżone
bezwarunkowo w całej gramatyce: `let`, `fn` oraz `is`.

W **pozycjach wiązań i parametrów** (`let <name> = ...`, `fn f(<name>: T)`
oraz wiązaniach wzorców) parser (`verum_fast_parser::pattern`) odrzuca
**łącznie 54 tokeny słów kluczowych**: **3 rdzeniowe słowa kluczowe zastrzeżone**
(`let`, `fn`, `is`) oraz **51 dodatkowych słów kluczowych**:

- **45 dodatkowych tokenów odrzucanych przez `is_reserved_keyword_token` z błędem `E071`**:
  słowa kluczowe sterowania przepływem (`if`, `else`, `match`, `for`, `while`,
  `loop`, `return`, `break`, `continue`), słowa kluczowe deklaracji i
  modyfikatorów (`type`, `mount`, `where`, `async`, `const`, `static`,
  `public`, `private`, `pub`, `unsafe`, `extern`, `ffi`, `defer`, `errdefer`,
  `try`, `throw`, `throws`, `finally`, `affine`, `linear`, `tensor`,
  `decreases`) oraz słowa zastrzeżone na poziomie leksera (`as`, `in`,
  `checked`, `cofix`, `coinductive`, `inductive`, `inject`, `lift`, `move`,
  `quote`, `typeof`, `unknown`, `view`, `with`). Użycie któregokolwiek z nich
  w pozycji wiązania emituje ukierunkowaną diagnostykę:

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **6 tokenów o stałym znaczeniu niewiążącym w pozycji wzorca**:
  `mut`, `ref`, `true`, `false`, `self` oraz `Self`.

Pozostałe słowa kluczowe zależne od kontekstu (takie jak `module`, `protocol`,
`implement`, `meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`,
`stream`, `set`, `gen`, `requires`, `ensures`, `invariant` oraz słowa kluczowe
DSL dowodów) są akceptowane jako identyfikatory wiązań i parametrów tam, gdzie
nie powoduje to niejednoznaczności. Zobacz
**[Dokumentacja → Słowa kluczowe](/pl/docs/reference/keywords)**, aby zapoznać
się z pełną klasyfikacją słów kluczowych.

## Literały ciągów bajtów we wzorcach {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` jest obsługiwane bezpośrednio:
lekser wytwarza `TokenKind::ByteString`, a parser wzorców obsługuje je w
`parse_literal_pattern` oraz w rozgałęzieniu literał-lub-zakres.

## Automatyczna dereferencja inteligentnych wskaźników po stronie docelowej przypisania {#smart-pointer-auto-deref-on-assignment-target}

Przypisanie do pola przez odbiorcę będącego inteligentnym wskaźnikiem
(`g.val = 100`, gdzie `g: MutexGuard<Inner>`) podlega tym samym regułom
automatycznej dereferencji co odczyty pól.

Gałąź pola w `assignment_target_type` (`crates/verum_types/src/infer/env.rs`)
przechodzi łańcuch typu powiązanego `Deref.Target` poprzez
`protocol_checker.try_find_associated_type(ty, "Target")`, aż pojawi się typ
z żądanym polem (lub nie będzie zdefiniowany żaden kolejny `Target`), z
limitem do 8 przeskoków. Deklaracje protokołów `Deref`/`DerefMut` w bibliotece
standardowej są jedynym źródłem prawdy — brak zakodowanej na sztywno listy
inteligentnych wskaźników. Łańcuchy składają się naturalnie: `Shared<Mutex<T>>`
→ `Mutex<T>` → `T`.

## Zakresowanie parametrów typu na poziomie metod protokołu {#protocol-method-level-type-param-scoping}

Deklaracja protokołu taka jak:

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

ma w grze dwie warstwy generyków podczas rejestracji implementacji (`impl`):

- parametry poziomu implementacji (np. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- parametry poziomu metody (`B`, `F` w `map`)

Jeśli obie warstwy współdzielą tę samą pisownię (`F` jest częstym
przykładem), muszą współpracować trzy zabezpieczenia, aby utrzymać je
strukturalnie rozróżnialne:

1. **W czasie rejestracji protokołu** każdy parametr generyczny poziomu
   metody jest wiązany ze świeżym `TypeVar` w dedykowanym zakresie. Bez tego
   `fn map<B, F>` obniża się z użyciem `Type::Named("B")` / `Type::Named("F")`
   zamiast `Type::Var(fresh)` — czego nie da się potem odróżnić od wolnych
   odwołań o tej samej nazwie w zakresie implementacji.

2. **`ProtocolMethod.type_param_names`** zapisuje listę nazw parametrów
   generycznych poziomu metody. Nie jest ona używana na poziomie samej
   definicji protokołu, ale jest odczytywana podczas każdego kolejnego
   podstawienia w sygnaturze metody.

3. **`lookup_all_protocol_methods`** usuwa nazwy poziomu metody z mapy
   podstawień poziomu implementacji `subst_map` przed wywołaniem
   `substitute_type_params`. Zapobiega to przechwyceniu przez nazwane wiązanie
   poziomu implementacji nazwanego odwołania poziomu metody o tej samej
   pisowni.

Podobnie utwardzono `generalize_ordered`: nowy wariant `generalize_with_vars`
przyjmuje bezpośrednio uporządkowaną listę `TypeVar`, bez wyszukiwania po
nazwach, dla przypadków (takich jak `register_impl_block`), w których
wywołujący posiada już zarówno `TypeVar` poziomu implementacji, jak i poziomu
metody i potrzebuje gwarancji wyrównania pozycyjnego.

### Zmiana kolejności dla dopasowania pozycyjnego {#positional-alignment-reordering}

Gdy implementacja deklaruje więcej parametrów typu niż wymienia `for_type`,
dodatkowe parametry muszą zostać umieszczone PO slotach dopasowania
pozycyjnego. Przykład:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Kolejność deklaracji: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — tylko 2 sloty.
- `receiver.args.len()` w dowolnym miejscu wywołania = 2.

Jeśli `scheme.vars` jest zapisane w kolejności deklaracji, `bind_limit = 2`
wiąże `receiver.args[0]` z `I` oraz `receiver.args[1]` z `B` — dokładnie
błędnie: slot `F` zostaje pominięty, a `B` zostaje zatrute typem domknięcia.
`Maybe<B>` ujawnia się wtedy jako `Maybe<fn(Int) -> Int>` przy wywołaniach
`.next()`, a kod użytkownika kończy się mylącym komunikatem „expected Int,
found fn(Int) -> Int”.

Poprawka: w momencie tworzenia schematu podziel zmienne `TypeVar` poziomu
implementacji według tego, czy występują w `for_type.free_vars()`:

1. **Pierwszy blok** — `TypeVar` implementacji występujące W `for_type`, w
   kolejności deklaracji. Tutaj pozycyjnie wiąże się `receiver.args`.
2. **Drugi blok** — `TypeVar` implementacji NIE występujące w `for_type`.
   Pozostają wolne; wnioskowane są z ograniczeń / unifikacji podczas
   faktycznego wywołania.
3. **Trzeci blok** — `TypeVar` poziomu metody (własne `<U>` metody).

`impl_var_count` przechowuje rozmiar pierwszego bloku — dzięki czemu
`bind_limit = impl_var_count` zgadza się z `receiver.args.len()`. Zastosowano
zarówno w gałęzi Inherent, jak i Protocol w `register_impl_block_inner`.

Pokrycie regresyjne: `vcs/specs/L2-standard/iterator/impl_param_reorder.vr` —
reproduktor `once_with(|| 5).map(|x| x*10).next()`.

## Odbiorcy będący inteligentnymi wskaźnikami wywołujący metody protokołu {#smart-pointer-receivers-calling-protocol-methods}

### Kaskada automatycznej dereferencji na wejściu rozwiązywania metod {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` przechodzi łańcuch `Deref.Target` odbiorcy
(ograniczony do 8 przeskoków) przed uruchomieniem wyszukiwania metody.
Kaskada zatrzymuje się, gdy tylko bieżący poziom posiada metodę — dlatego
`mutex.lock()` nadal wiąże się z `Mutex`, a nie z wewnętrznym `T`. Gdy
rozpakowanie daje `Type::DynProtocol` (z natury bez znanego rozmiaru),
odbiorca jest opakowywany w `&dyn ...`, ponieważ dyn-protokół musi znajdować
się za referencją, aby pełnić rolę poprawnego odbiorcy metody.

Funkcja pomocnicza `type_or_dyn_has_method` odpowiada strukturalnie na
pytanie „czy ten typ posiada tu tę metodę?” bez specjalnego traktowania
jakiegokolwiek typu inteligentnego wskaźnika — odpytuje tablicę metod
własnych, zbiór implementacji protokołów oraz (dla dyn-protokołu) deklaracje
protokołów. Brak zakodowanej na sztywno listy Heap/Shared/MutexGuard: to
deklaracje typu powiązanego `Deref.Target` w bibliotece standardowej napędzają
całą kaskadę.

### Wyszukiwanie metod dla `dyn`-protokołów {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` obsługuje teraz
`Type::DynProtocol { bounds }` jako pełnoprawnego odbiorcę: gdy nie jest
zarejestrowana żadna konkretna implementacja (jak ma to zawsze miejsce dla
gołego dyn), sygnatury metod są serwowane bezpośrednio z
`ProtocolDecl.methods` każdego związanego protokołu. Odzwierciedla to sposób,
w jaki od zawsze rozsyłane było `(&dyn Protocol).method(...)`; typ
dyn-protokołu jest teraz pełnoprawnym obywatelem na ścieżce wyszukiwania.

### Diagnostyka awaryjna {#diagnostic-fallback}

Bezpośrednie wywołanie `Heap<dyn P>.method()` jest w pełni podłączone przez
kaskadę + rozwiązywanie po kaskadzie (poniżej). Szczątkowa podpowiedź
`MethodNotFound` pozostaje jako siatka bezpieczeństwa: gdy warunek wcześniejszy
w potoku uniemożliwi propagację kaskady w konkretnym miejscu wywołania,
użytkownik dostaje wskazówkę do obejścia z jawną dereferencją zamiast cichego
„no method named …”:

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

W normalnych warunkach ta diagnostyka nie uruchamia się już dla `Heap<dyn P>`
/ `Shared<dyn P>`; jej pojawienie się na wyjściu wskazuje na błąd w kaskadzie
i powinno zostać zgłoszone.

### Rozwiązywanie `dyn`-protokołów po kaskadzie {#post-cascade-dyn-protocol-resolution}

Kaskada ląduje na `&dyn P` dla `Heap<dyn P>` / `Shared<dyn P>`, ale **wczesna**
gałąź `DynProtocol` (dopasowująca gołych odbiorców `DynProtocol`) wykonuje się
przed kaskadą, więc formy opakowane w przeciwnym razie by ją ominęły.
Rozwiązywanie **po kaskadzie** odzwierciedla tę wczesną gałąź:

1. Zdejmij jedną warstwę referencji (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) z `recv_ty`.
2. Jeśli odarty typ to `Type::DynProtocol { bounds, .. }`, przeiteruj po
   `bounds` i zwróć metodę z
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Sprawdź typy argumentów i zwróć typ metody protokołu.

W połączeniu z kaskadą zamyka to cały łańcuch:

```
Heap<dyn Tracer>       (receiver)
  ↓ Deref.Target       (stdlib protocol)
dyn Tracer             (unsized — cascade wraps)
  ↓ wrap in &
&dyn Tracer            (cascade exit)
  ↓ peel reference
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ resolved
```

`type_or_dyn_has_method` również zdejmuje jedną warstwę referencji, dzięki
czemu warunek zatrzymania kaskady zgadza się z mechanizmem rozwiązującym po
kaskadzie: jeśli `&dyn P` posiada już metodę, kaskada zatrzymuje się zamiast
bezowocnie przechodzić kolejne cele.

Pokrycie regresyjne: `vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr`
obejmuje wszystkie trzy formy — `Heap<dyn P>`, `Shared<dyn P>` oraz
bezpośrednie `&dyn P`.
