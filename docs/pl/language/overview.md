---
sidebar_position: 1
title: "Przegląd języka"
description: "Mapa powierzchni języka Verum — struktura leksykalna, typy, pamięć, konteksty, własności obliczeniowe, metaprogramowanie i dowody."
locale: "pl"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/pl/docs/language/overview"
---

# Dokumentacja języka — przegląd {#language-reference-overview}

Ta sekcja stanowi **normatywny opis** powierzchni języka
Verum. W przypadku rozbieżności między tą sekcją a [dokumentacją gramatyki](/pl/docs/reference/grammar-ebnf)
rozstrzygająca jest gramatyka — wszystko, co tu udokumentowano, odpowiada
produkcji w gramatyce.

Jeśli dopiero zaczynasz z Verum, przeczytaj
**[Model mentalny i kamień z Rosetty](/pl/docs/getting-started/mental-model)**,
aby uzyskać 5-minutowe zestawienie kluczowych zmian paradygmatu, lub przejdź
praktyczne **[Wprowadzenie → Wycieczka po języku](/pl/docs/getting-started/tour)**. Wracaj
tutaj zawsze wtedy, gdy potrzebujesz dokładnych reguł stojących za daną funkcją.

## Siedem koncentrycznych warstw języka {#the-seven-concentric-layers-of-the-language}

Konkretna składnia Verum układa się w **siedem** warstw koncepcyjnych (od Warstwy 0
do Warstwy 6). Każda warstwa jest ortogonalna i każda wnosi
precyzyjny rodzaj znaczenia.

| Warstwa | Nazwa | Reprezentatywne formy |
|---------|-------|----------------------|
| **6** | DSL dowodowy | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists` |
| **5** | Meta | `meta fn`, `quote { … }`, makra `@`, `@cfg`, wstawki (splices) |
| **4** | Konteksty, własności i uprawnienia | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | Pamięć | domyślne kopiowanie przez wartość, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2** | Typy | typy uściślające, zależne, protokoły, HKT, typy generyczne |
| **1** | Wyrażenia | przepływ sterowania, dopasowanie wzorców, domknięcia, wyrażenia listowe (comprehensions) |
| **0** | Leksykalna | literały, identyfikatory, operatory, 3 podstawowe słowa kluczowe |

```mermaid
flowchart BT
    L0["Warstwa 0 — Leksykalna<br/><i>literały · identyfikatory · 3 podstawowe słowa kluczowe</i>"]
    L1["Warstwa 1 — Wyrażenia<br/><i>przepływ sterowania · dopasowanie wzorców · domknięcia</i>"]
    L2["Warstwa 2 — Typy<br/><i>typy uściślające · zależne · protokoły · HKT</i>"]
    L3["Warstwa 3 — Pamięć<br/><i>kopiowanie przez wartość · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Warstwa 4 — Konteksty, własności i uprawnienia<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Warstwa 5 — Meta<br/><i>meta fn · quote · makra-@ · @cfg</i>"]
    L6["Warstwa 6 — DSL dowodowy<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Możesz pisać produktywny kod Verum na dowolnej warstwie. Warstwy 0–1 dają czysty,
zorientowany na wyrażenia język systemowy z domyślnym kopiowaniem przez wartość i bez
walki z kontrolerem pożyczeń pierwszego dnia. Dodaj Warstwę 2 dla silniejszych niezmienników,
Warstwę 3 dla beznarzutowej kontroli referencji i zasobów `affine`/`linear`,
a Warstwę 4 dla jawnego wstrzykiwania zależności w czasie wykonania (`using [...]`)
oraz zawężania uprawnień (`with [...]`). Warstwy 5–6 są opcjonalne — płacisz
tylko za to, czego używasz.

## Wybór odpowiedniej abstrakcji {#choosing-the-right-abstraction}

| Potrzeba | Konstrukcja | Przykład składni |
|---|---|---|
| Nazwane pola danych (struktura) | Typ rekordowy | `type User is { id: Int, name: Text };` |
| Zamknięty zbiór wariantów (enum / ADT) | Typ sumacyjny | `type State is Idle \| Running(Int);` |
| Beznarzutowe odrębne opakowanie domenowe | Nowy typ (newtype) | `type UserId is (Int);` |
| Wartość ograniczona predykatem | Typ uściślający | `type Port is Int { self >= 1 && self <= 65535 };` |
| Zasób, którego nie można po cichu zduplikować ani porzucić | Typ `affine` / `linear` | `type affine FileHandle is { fd: Int };` |
| Polimorficzny kontrakt zachowania | Protokół | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Wstrzykiwanie zależności w czasie wykonania (mockowalne, zakresowe) | Kontekst + `using` / `provide` | `fn load() using [Database, Logger]` |
| Zawężanie metod/uprawnień w czasie kompilacji | Ograniczenie uprawnień | `conn: Connection with [Read]` |

:::info{title="Konteksty a własności obliczeniowe (brak efektów algebraicznych)"}
Verum celowo rozdziela **wstrzykiwanie zależności w czasie wykonania** od
**śledzenia efektów ubocznych w czasie kompilacji** i **nie** używa efektów
algebraicznych:

| Mechanizm | Składnia | Co modeluje | Faza |
|-----------|----------|-------------|------|
| **System kontekstów** | `context`, `provide`, `using [...]` | Wymienne zależności czasu wykonania (`Database`, `Logger`, `FileSystem`, `Clock`) | Czas wykonania (jawne DI) |
| **Własności obliczeniowe** | Wnioskowane automatycznie (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); sprawdzane przez `pure fn` | Efekty uboczne obserwowane w ciele funkcji i jej wywołaniach | Czas kompilacji (`0 ns`) |

Nigdy nie myl tych dwóch pojęć: `using [...]` wymienia, *które usługi muszą być
dostarczone w czasie wykonania*, podczas gdy własności obliczeniowe opisują, *jakie
operacje kompilator wnioskuje w wykonaniu funkcji*.
:::

## Strony w tej sekcji {#pages-in-this-section}

### Struktura leksykalna i składniowa {#lexical-syntactic-structure}

- **[Składnia](/pl/docs/language/syntax)** — kształt leksykalny i składniowy
  programu Verum: słowa kluczowe, literały, operatory, ścieżki, kontrakty
  oraz elementy najwyższego poziomu.
- **[Literały znakowane](/pl/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` oraz inne znaczniki z walidacją gramatyki w czasie kompilacji.

### System typów {#the-type-system}

- **[Typy](/pl/docs/language/types)** — ujednolicona gramatyka `type ... is`:
  typy proste, rekordy, warianty, krotki, tablice, wycinki, funkcje,
  typy generyczne oraz typy uprawnień.
- **[Typy uściślające](/pl/docs/language/refinement-types)** — podtypowanie
  predykatowe sprawdzane przez SMT w czasie kompilacji.
- **[Typy zależne](/pl/docs/language/dependent-types)** — typy Σ,
  zależne parametry funkcji, kubiczne typy ścieżek oraz rodziny typów
  indeksowane wartościami.
- **[Liniowość](/pl/docs/language/linearity)** — typy `linear` oraz `affine`
  dla zasobów używanych dokładnie raz i co najwyżej raz, egzekwowane w czasie
  kompilacji przy zerowym koszcie wykonania.
- **[Uniwersa](/pl/docs/language/universes)** — hierarchia `Type(n)` / `Prop`,
  nieistotność dowodu (proof irrelevance), polimorfizm uniwersów oraz arytmetyka
  poziomów (`max`).
- **[Polimorfizm wierszowy](/pl/docs/language/row-polymorphism)** — otwarte typy
  rekordowe `{ x: Int | r }` i obecne granice implementacji.
- **[Typy tensorowe](/pl/docs/language/tensor-types)** — tensory CPU typowane
  kształtem (`tensor<3, 224, 224> Float32`) ze sprawdzaniem kształtu i
  rozgłaszania w czasie kompilacji, obok dynamicznego typu `Tensor<Float32>`
  o kształcie ustalanym w czasie wykonania w `core.math.tensor`.
- **[Protokoły](/pl/docs/language/protocols)** — interfejsy Verum:
  metody, typy powiązane, GAT, specjalizacja oraz ograniczenia negatywne.
- **[Typy generyczne](/pl/docs/language/generics)** — parametry typów, ograniczenia,
  adnotacje rodzajów (kind), funkcje rzędu 2, HKT i polimorfizm uniwersów.
- **[Właściwości typów](/pl/docs/language/type-properties)** — metadane typów
  czasu kompilacji: `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[Typy uprawnień](/pl/docs/language/capability-types)** —
  `Database with [Read]`, zawężanie kontroli dostępu na poziomie typów.

### Organizacja kodu {#code-organisation}

- **[Funkcje](/pl/docs/language/functions)** — definicje, modyfikatory
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), własności obliczeniowe,
  generatory (`fn*`), `throws(...)`, `using [...]` oraz
  klauzule kontraktów (`requires`, `ensures`, `where ensures`).
- **[Wzorce](/pl/docs/language/patterns)** — pełna gramatyka wzorców:
  literały, symbole wieloznaczne, warianty, rekordy, wycinki, zakresy, testy
  typów `is`, wzorce or/and oraz wzorce ze strażnikami.
- **[Wzorce aktywne](/pl/docs/language/active-patterns)** — definiowane przez użytkownika
  dopasowania wzorców: całkowite `Even()`, parametryzowane `InRange(0, 100)()`,
  częściowe `ParseInt()(n)`.
- **[Destrukturyzacja](/pl/docs/language/destructuring)** — wzorce po lewej
  stronie `let`, przypisania i parametrów; łańcuchy `let else` oraz `if let`.
- **[Wyrażenia listowe i generujące](/pl/docs/language/comprehensions)** — wyrażenia
  listowe, strumieniowe, map, zbiorów i generatorów ze zunifikowaną składnią klauzul.
- **[Kwantyfikatory](/pl/docs/language/quantifiers)** — wyrażenia `forall` oraz `exists`
  dla specyfikacji i dowodów.
- **[Kowzorce i koindukcja](/pl/docs/language/copatterns)** — funkcje `cofix`,
  dane nieskończone poprzez obserwacje oraz produktywność.

### Pamięć {#memory}

- **[Model pamięci](/pl/docs/language/memory-model)** — domyślne kopiowanie
  przez wartość, `Heap<T>` / `Shared<T>`, własność `affine` / `linear`,
  głębokość kopiowania wartości oraz architektura alokatorów.
- **[Referencje](/pl/docs/language/references)** — trójpoziomowy system
  referencji `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/pl/docs/language/cbgr)** — referencje generacyjne oparte na uprawnieniach
  (Capability-Based Generational References): mechanizm czasu wykonania stojący za Poziomem 0.

### Moduły i konteksty {#modules-contexts}

- **[Moduły](/pl/docs/language/modules)** — `mount`, poziomy widoczności,
  spójność oraz pakiety (cogs).
- **[System kontekstów](/pl/docs/language/context-system)** — wstrzykiwanie
  zależności `context`, `provide`, `layer` i `using [...]`: konteksty negatywne,
  warunkowe, przekształcane i aliasowane; grupy kontekstów.

### Obliczenia {#computation}

- **[Asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, kombinatory strumieni oraz współbieżność strukturalna.
- **[Obsługa błędów](/pl/docs/language/error-handling)** — `Result<T, E>`,
  typowane `throws(...)`, `try` / `recover` / `finally`, `defer` /
  `errdefer` oraz `let else`.
- **[Metaprogramowanie](/pl/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, wstawianie N-etapowe (N-stage splicing), drzewa tokenów oraz
  makra definiowane przez użytkownika z prefiksem `@`.
- **[DSL dowodowy](/pl/docs/language/proof-dsl)** — twierdzenia, lematy,
  taktyki, dowody rachunkowe oraz `by auto` / `by smt`.

### Granice {#boundaries}

- **[Atrybuty](/pl/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` oraz pełne słownictwo atrybutów.
- **[FFI](/pl/docs/language/ffi)** — bloki `extern "C"` i granice `ffi { ... }`
  z kontraktami dostępu do pamięci (`memory_effects`), bezpieczeństwem wątkowym,
  protokołami błędów i własnością.

## Powiązanie stron z gramatyką {#relating-pages-to-grammar}

Każda strona w tej sekcji odpowiada produkcjom w
[dokumentacji gramatyki](/pl/docs/reference/grammar-ebnf):

| Funkcja | Strona | Sekcja gramatyki i produkcje |
|---------|--------|------------------------------|
| Warstwa leksykalna | Składnia, Literały znakowane | §1 (gramatyka leksykalna) |
| Typy podstawowe | Typy | §2.3 (`type_def`), §2.8 (`type_expr`) |
| Predykaty uściślające | Typy uściślające | §2.3 (`type_refinement`) |
| Typy Σ, parametry zależne, ścieżki | Typy zależne | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Liniowość (`linear`, `affine`) | Liniowość | §2.3 (`linearity_qualifier`) |
| Hierarchia uniwersów | Uniwersa | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Polimorfizm wierszowy | Polimorfizm wierszowy | §2.8 (`record_type`) |
| Typy i literały tensorowe | Typy tensorowe | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Protokoły | Protokoły | §2.3 (`protocol_def`), §2.5, §2.18 |
| Typy generyczne, ograniczenia | Typy generyczne | §2.4, §2.4.1–2.4.8 |
| `T with [Read]` | Typy uprawnień | §2.8 (`capability_type`) |
| Funkcje | Funkcje | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Gramatyka wzorców | Wzorce | §2.14 |
| Wzorce aktywne | Wzorce aktywne | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists` | Kwantyfikatory | §2.19.9 |
| Wyrażenia listowe i strumienie | Wyrażenia listowe | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Kowzorce | Kowzorce | §2.4 (`copattern_body`) |
| Trójpoziomowe referencje | Referencje, CBGR | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Moduły i widoczność | Moduły | §2.1, §2.2 |
| System kontekstów | System kontekstów | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Async, nursery, select | Asynchroniczność i współbieżność | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally` | Obsługa błędów | §2.12.1, §2.13 |
| `meta fn`, `quote`, wstawki | Metaprogramowanie | §2.4, §2.12.0.1, §2.16 |
| Twierdzenia, taktyki, calc | DSL dowodowy | §2.19 |
| `@derive`, `@verify`, itp. | Atrybuty | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`, `extern_block`) |

## Podstawowe słownictwo {#core-vocabulary}

| Termin | Znaczenie |
|--------|-----------|
| **Element (Item)** | Deklaracja najwyższego poziomu: funkcja, typ, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom` lub element opatrzony atrybutem. |
| **Uściślenie (Refinement)** | Predykat dołączony do typu (`Int { self >= 0 }`). Każda wartość tego typu musi go spełniać; weryfikowany statycznie przez SMT podczas weryfikacji. |
| **Protokół** | Interfejs: zbiór sygnatur metod, typów powiązanych, stałych oraz aksjomatów. Implementowany przez `implement ... for ...`. |
| **Kontekst** | Typowana zależność czasu wykonania deklarowana poprzez `context` i wstrzykiwana przez `provide` / `using [...]`. Jawna; brak ukrytych zmiennych globalnych. |
| **Własność obliczeniowa** | Wnioskowana w czasie kompilacji klasyfikacja efektów ubocznych (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …) śledzona kosztem `0 ns` w czasie wykonania. Odrębna od systemu kontekstów. |
| **Uprawnienie (Capability)** | Pozwolenie na poziomie typu (`Database with [Read, Write]`), które zawęża metody możliwe do wywołania na wartości poprzez monotoniczne osłabianie uprawnień. |
| **Cog** | Pakiet — dystrybuowalna jednostka kodu Verum z manifestem `verum.toml`. |
| **Poziom (Tier)** | Poziom w trójpoziomowym modelu referencji: `&T` (Poziom 0), `&checked T` (Poziom 1), `&unsafe T` (Poziom 2). |
| **CBGR** | Referencje generacyjne oparte na uprawnieniach (Capability-Based Generational References) — domyślny mechanizm bezpieczeństwa pamięci Verum (docelowy budżet sprawdzenia `< 15 ns`; eliminowany do `0 ns`, gdy analiza ucieczki (escape analysis) awansuje referencję do `&checked T`). |
| **VBC** | Kod bajtowy Verum (Verum ByteCode) — zunifikowana reprezentacja pośrednia języka, interpretowana bezpośrednio lub obniżana do natywnego kodu maszynowego poprzez LLVM. |
| **Etap (Stage)** | Poziom metaprogramowania: `0` = czas wykonania, `1` = `meta fn`, `N` = `meta(N) fn`. Każde `quote` celuje w etap `N − 1`. |
| **Aksjomat szkieletu (Framework axiom)** | Zewnętrzny wynik postulowany przez `@framework(identifier, "citation")`. Każde użycie pojawia się w `verum audit --framework-axioms` — brak ukrytych aksjomatów. |
| **Jądro (Kernel)** | `verum_kernel` — zaufany kontroler dowodów w stylu LCF. Każda taktyka, backend SMT oraz krok elaboracji wytwarza term dowodowy, który jądro ponownie sprawdza. **Jedyny weryfikator w zaufanej bazie obliczeniowej Verum** poza narzędziami hosta i zarejestrowanymi aksjomatami szkieletu. |
| **TCB** | Zaufana baza obliczeniowa (Trusted Computing Base) — zbiór komponentów, których błędy mogłyby zaakceptować fałszywe twierdzenia: zestaw narzędzi hosta + `verum_kernel` + zarejestrowane aksjomaty szkieletu (wyliczalne przez `verum audit --framework-axioms`). |

## Konwencje lektury {#reading-conventions}

- Bloki oznaczone jako `verum` mają charakter ilustracyjny — część z nich pomija otaczające
  deklaracje lub klauzule kontekstu dla zwięzłości. Kompletne przykłady są
  oznaczone przez `// complete`.
- Fragmenty gramatyki (w EBNF) pochodzą z
  [dokumentacji gramatyki](/pl/docs/reference/grammar-ebnf).
- `→` wskazuje kierunek kompilacji lub ewaluacji.
- `⊢` oznacza sąd sprawdzania typów.
- Adnotacje warstw `(layer 2)` wskazują, w którym miejscu siedmiowarstwowego stosu
  znajduje się dana funkcja.

## Trzy sposoby wejścia w tę sekcję {#three-ways-to-enter-the-section}

- **Czytelnik zorientowany systemowo**: zacznij od
  **[Model mentalny i kamień z Rosetty](/pl/docs/getting-started/mental-model)**
  → **[Składnia](/pl/docs/language/syntax)** → **[Typy](/pl/docs/language/types)**
  → **[Model pamięci](/pl/docs/language/memory-model)** → **[Referencje](/pl/docs/language/references)**.
- **Czytelnik zorientowany na teorię typów**: zacznij od
  **[Typy](/pl/docs/language/types)** → **[Typy uściślające](/pl/docs/language/refinement-types)**
  → **[Typy zależne](/pl/docs/language/dependent-types)** → **[DSL dowodowy](/pl/docs/language/proof-dsl)**.
- **Czytelnik zorientowany na współbieżność**: zacznij od
  **[Asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)** →
  **[System kontekstów](/pl/docs/language/context-system)** →
  **[Kowzorce i koindukcja](/pl/docs/language/copatterns)**.

Strony wzajemnie się do siebie odwołują; nie ma ścisłego porządku liniowego.

## Najmniejszy poprawny program dla każdej warstwy {#a-smallest-well-formed-program-per-layer}

### Warstwy 0–1 — wyrażenia i elementy wbudowane {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` jest funkcją wbudowaną, która nie wymaga kontekstu; zależności czasu
wykonania (`Database`, `Logger`, `Clock`, …) deklaruje się jawnie
w klauzulach `using [...]` — zobacz Warstwę 4 poniżej.

### Dodanie warstwy 2 — typy uściślające {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Dodanie warstwy 3 — referencje {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Dodanie warstwy 4 — konteksty i uprawnienia {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Tutaj `using [FileSystem]` deklaruje zależność czasu wykonania (system
kontekstów), `throws(IoError)` deklaruje typowaną granicę błędów, a
kompilator niezależnie wnioskuje w czasie kompilacji własności obliczeniowe (`IO`,
`Fallible`) przy zerowym narzucie czasu wykonania.

### Dodanie warstwy 5 — meta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### Dodanie warstwy 6 — dowód {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Każdy program — od `print("hi")` po formalnie zweryfikowany system — jest
złożeniem pewnego podzbioru tych siedmiu warstw. Poznawaj je w kolejności,
jakiej wymaga Twój projekt.

## Gotowi? {#ready}

Przejrzyj szybką mapę składni w
**[Model mentalny i kamień z Rosetty](/pl/docs/getting-started/mental-model)**
albo przejdź bezpośrednio do **[Składni](/pl/docs/language/syntax)**.
