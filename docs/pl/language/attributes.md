---
sidebar_position: 18
title: Atrybuty
description: "Adnotacje czasu kompilacji @name w Verum: derywacje, układ pamięci, weryfikacja, FFI, optymalizacja, testy i kompilacja warunkowa."
locale: "pl"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/pl/docs/language/attributes"
---

# Atrybuty {#attributes}

Atrybuty (zapisywane jako `@name` lub `@name(args)`) to adnotacje czasu
kompilacji dołączone do deklaracji, bloku, pola, wariantu, gałęzi
dopasowania lub pętli, która bezpośrednio po nich następuje. Sterują one
wyprowadzaniem protokołów, układem pamięci, strategią weryfikacji,
linkowaniem FFI, wskazówkami optymalizacyjnymi, testowaniem oraz
kompilacją warunkową.

Ta strona jest przewodnikiem użycia. Pełną tabelę poszczególnych atrybutów
oraz kody walidacji znajdziesz w
**[Rejestrze atrybutów](/pl/docs/reference/attribute-registry)**.

## Szybki start {#quick-start}

Połącz `@derive(Clone, PartialEq, Eq)`, `@repr(C)` oraz `@inline(always)` na
typie i funkcji pomocniczej w jednym uruchamialnym pliku:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Składnia {#syntax}

```verum
@derive(Clone, PartialEq)                  // na typie
@verify(thorough)                          // na funkcji
@cfg(feature = "gpu")                      // na dowolnym elemencie lub bloku
@test                                      // oznacza test jednostkowy
public fn api_entry() { ... }
```

Formy:

- `@name` — atrybut bezargumentowy.
- `@name(arg1, arg2)` — argumenty pozycyjne.
- `@name(key = value)` lub `@name(key: value)` — argumenty nazwane (`=` jest
  preferowane w nowym kodzie; gramatyka akceptuje zarówno `=`, jak i `:`).

Atrybuty zawsze przywiązują się do **następującego** po nich elementu.
Atrybuty poziomu modułu (takie jak `@profile(systems)`,
`@no_implicit_prelude` czy `@cfg(...)`) umieszcza się bezpośrednio nad
nagłówkiem `module`. Verum jednolicie używa prefiksu `@` i nie ma składni
atrybutów w nawiasach kwadratowych.

## Popularne rodziny atrybutów {#common-attribute-families}

### Derywacje — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

Na zwykłej ścieżce kompilacji źródeł kompilator rozwija:

- `Clone` (z opcjonalnym `@clone(copy)` na polach `Copy`), `PartialEq`, `Eq`
  oraz `Hash` dla rekordów nominalnych i typów sumarycznych.
- `Ord` i `Default` dla niepustych rekordów projektowych (`PartialOrd` jest
  dostarczane automatycznie przez ogólną implementację w bibliotece
  standardowej dla `Ord`).

Żądanie nieobsługiwanego protokołu w `@derive(...)` emituje ostrzeżenie
`W0507`; zaimplementuj ten protokół jawnie przez `implement Proto for T { ... }`.
Zobacz **[Wyprowadzane implementacje protokołów](/pl/docs/language/meta/derives)**.

### Układ pamięci — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // układ zgodny z C
@repr(transparent) type Wrapper is (Int);                   // układ identyczny z wewnętrznym
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // wymusza wyrównanie 16-bajtowe
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // usuwa dopełnienie między polami

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` jest prawidłowe **tylko na typach** (nigdy na funkcjach).
`@bitfield` nie można łączyć z `@repr` ani `@packed`.

### Weryfikacja — `@verify` {#verification-verify}

```verum
@verify(runtime)           // tylko asercje czasu wykonania
@verify(static)            // statyczne sprawdzenia poziomu typów i CBGR
@verify(formal)            // pełna weryfikacja SMT (zalecana domyślnie w produkcji)
@verify(fast)              // krótki limit czasu; może poddać się przy trudnych celach
@verify(proof)             // dowód taktykowy dostarczony przez użytkownika, ponownie sprawdzany przez jądro
@verify(thorough)          // wyścig portfelowy z wydłużonym limitem czasu + sprawdzenia terminacji
@verify(reliable)          // thorough + jednomyślna zgoda dwóch solverów
@verify(certified)         // reliable + eksportowalny certyfikat dowodu ponownie sprawdzony przez jądro
@verify(synthesize)        // synteza termu ze specyfikacji
@verify(complexity_typed)  // weryfikacja wielomianowa w arytmetyce ograniczonej
@verify(coherent_static)   // statyczne sprawdzenia spójności operacyjnej
@verify(coherent_runtime)  // coherent_static + emisja monitora czasu wykonania
@verify(coherent)          // pełna dwukierunkowa weryfikacja spójności statycznej i czasu wykonania
```

Strategia określa, **jakiego rodzaju gwarancji** oczekujesz; podsystem
solverów wybiera, **który backend** rozstrzyga zobowiązanie za pośrednictwem
routera możliwości.

**Semantyka strategii:**

| Strategia | SMT? | Mnożnik limitu czasu | Walidacja krzyżowa | Eksport cert. | Kiedy używać |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | nd. | — | — | rozwój / debugowanie, akceptacja kosztu w czasie wykonania |
| `static` | — | nd. | — | — | sprawdzenia wyłącznie strukturalne / CBGR |
| `formal` | ✓ | 1× | — | — | domyślna dla zobowiązań uściślających |
| `proof` | ✓ / taktyka | 1× | ponowne sprawdzenie przez jądro | — | dowody taktykowe dostarczane przez użytkownika |
| `fast` | ✓ | 0.3× | — | — | IDE / podczas pisania, akceptacja częściowego pokrycia |
| `thorough` | ✓ | 2× | portfel | — | kompilacje wydaniowe, obowiązkowe niezmienniki i terminacja |
| `reliable` | ✓ | 2× | zgoda dwóch solverów | — | kod o wysokim zaufaniu wymagający zgodności solverów |
| `certified` | ✓ | 3× | portfel + odtwarzanie w jądrze | ✓ | dostarczanie eksportowalnych certyfikatów dowodów |
| `synthesize` | ✓ | 5× | — | — | wyprowadzanie ciał funkcji ze specyfikacji |
| `complexity_typed` | ✓ | ograniczony | — | — | fragmenty wielomianowe w arytmetyce ograniczonej |
| `coherent_static` | ✓ | 1× | — | — | sprawdzenia spójności operacyjnej w czasie kompilacji |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` oraz emisja monitora czasu wykonania |
| `coherent` | ✓ | 2× | dwukierunkowa | — | pełna walidacja spójności statycznej i czasu wykonania |

Pokrętła po stronie solvera (limity czasu, limity pamięci, strategia
kwantyfikatorów, buforowanie) znajdują się w `verum.toml` w sekcji
`[verify.solver]` — zobacz
**[weryfikacja → strojenie solvera](/pl/docs/verification/solver-tuning)** oraz
**[weryfikacja → trasowanie SMT](/pl/docs/verification/smt-routing)**.

**Pierwszeństwo** (od najwyższego do najniższego):

1. Flaga CLI (`verum verify --mode thorough` lub `-m thorough`).
2. `[verify.profiles.<name>]`, jeśli ustawiono `--verify-profile <name>`.
3. Atrybut `@verify(<strategy>)` na elemencie.
4. Najwyższego poziomu `[verify].default_strategy`.
5. Wbudowana wartość domyślna (`formal`).

:::note{title="Nadpisania w manifeście na poziomie modułów"}
Sekcja `[verify.modules."<path>"]` jest akceptowana przez parser manifestu
`verum.toml` jako zarezerwowana sekcja na przyszłość, ale dyspozycja na
poziomie modułów nie jest jeszcze podpięta do potoku weryfikacji. Do aktywnych
nadpisań używaj atrybutów `@verify(...)` na poziomie elementów albo nazwanych
profili `[verify.profiles.<name>]` z flagą `--verify-profile`.
:::

`@verify` jest niepowtarzalne (`W0403` przy dwukrotnym nałożeniu na jeden
element). Łańcuch strategii zapasowych należy zapisać w jednym atrybucie
(`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... formalne ciało dowodu ...
}
```

Ogólnoprojektowa weryfikacja zapasowa jest konfigurowana w `verum.toml` za
pomocą `[verify].default_strategy` (dla potoku weryfikacji) oraz
`[profile.<name>].verification` (dla profili budowania):

```toml
[verify]
default_strategy = "formal"       # dowolna z 13 strategii gramatyki

[profile.release]
verification = "certified"        # dowolna strategia lub "none" (małe litery, bez podkreśleń)
```

| Ustawienie | Domyślnie | Akceptowane wartości |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Dowolna z 13 strategii gramatyki (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` lub dowolny poziom weryfikacji serializowany małymi literami (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Determinizm — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // ostrzeżenie przy niedeterministycznym wywoływanym (domyślnie)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // błąd przy niedeterministycznym wywoływanym
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` jest **nośnym kontraktem determinizmu zmiennoprzecinkowego**,
który blokuje funkcję na powtarzalnej bit po bicie semantyce zmiennoprzecinkowej:

1. **Tryb zaokrąglania** — zaokrąglanie do najbliższej parzystej (round-to-nearest-even);
   ciało nie może otwierać zasięgu `with_rounding(...)`.
2. **Brak kontrakcji FMA** — generacja kodu emituje osobne instrukcje `mul` + `add`
   nawet na sprzęcie z natywnym FMA.
3. **Ograniczenie biblioteki matematycznej** — wywołania funkcji
   transcendentalnych są ograniczone do kanonicznego podzbioru
   [`core.math.ieee754_deterministic`](/pl/docs/stdlib/math). Wywołania
   platformowych funkcji `libm` są oznaczane.

Własność ta propaguje się: wywołanie funkcji nieoznaczonej jako
deterministyczna zmiennoprzecinkowo emituje ostrzeżenie pod
`@deterministic_fp` i twardy błąd pod `@deterministic_fp(strict)`.

#### Dlaczego jest to oddzielone od `pure fn` {#why-this-is-separate-from-pure-fn}

`pure fn` (oraz jego alias `@pure`) deklaruje własność obliczeniową czasu
kompilacji `Pure` (brak efektów ubocznych, zerowy koszt w czasie wykonania).
Determinizm zmiennoprzecinkowy jest niezależną osią: funkcja może być czysta,
a zarazem zależna od sprzętu (używając FMA lub platformowego `libm`), albo
nieczysta, lecz deterministyczna zmiennoprzecinkowo (logując podczas
ograniczania operacji zmiennoprzecinkowych do podzbioru deterministycznego).

| Ścieżka | Zalecenie |
|---|---|
| Obliczanie hasha bloku konsensusu / korzenia stanu | `@deterministic_fp(strict)` |
| Krok CPTP / Lindbladiana na macierzach gęstości holonów | `@deterministic_fp(strict)` |
| Generowanie wielomianów śladu STARK / Halo2 | `@deterministic_fp(strict)` |
| Jądro numeryczne o powtarzalnych kompilacjach | `@deterministic_fp(strict)` |
| Renderowanie UI ograniczone wydajnością, gorące pętle symulacji | pozostawić bez adnotacji (dozwolone FMA + natywna matematyka) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Optymalizacja — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` akceptuje `@vectorize`, `@vectorize(force)` lub
  `@vectorize(width: N)` na pętlach lub funkcjach.
- `@unroll(N)` i `@unroll(full)` dotyczą **pętli** (`@no_unroll` wyłącza
  rozwijanie).
- Pary sprzeczne (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` +
  `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`)
  emitują `W0402`.

### Testowanie — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Kompilacja warunkowa — `@cfg` {#conditional-compilation-cfg}

Wszystkie ułożone jedna na drugiej warunki na deklaracji muszą być spełnione.
Warunek na wariancie sumy decyduje o tym, czy ten wariant istnieje. Warunek na
nazwanym polu ładunku decyduje o polach dostępnych dla konstruktorów i wzorców.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

Na systemie macOS `Data` ma jedno pole i dostępny jest `Darwin`. Na systemie
Windows `Data` ma również `extra`, a `ArmWindows` jest dostępny na AArch64.

`@cfg` nie ogranicza się do deklaracji. Bramkuje również **blok instrukcji**,
**metodę wewnątrz bloku `implement`** oraz może być odczytane jako
**wartość `Bool`**:

```verum
fn tune() {
    // Blok instrukcji: wykluczone bloki nie są kompilowane ANI sprawdzane
    // pod względem typów, więc mogą odwoływać się do nazw specyficznych dla platformy.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Pozycja wartości: własna wartość logiczna predykatu.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Bramkowany blok jest **instrukcją** i nie zwraca żadnej wartości, dlatego
łańcuch bloków `@cfg` nie może być wyrażeniem końcowym funkcji:

```verum
// ŹLE — ciało składa się z dwóch instrukcji, więc `pick` zwraca Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Użyj jawnych instrukcji `return` (z końcowym wyrażeniem zapasowym dla
niewymienionych platform) lub podnieś predykat do wyrażenia `if`, gdy
gałęzie są wartościami:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

Wewnątrz bloków `implement` bramkuj definicje metod specyficzne dla platformy
bezpośrednio:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Wykluczone ciało jest odrzucane przed sprawdzaniem typów, może więc używać
importów i funkcji wewnętrznych (intrinsics) specyficznych dla swojego celu.
Każdy import potrzebny tylko w bramkowanym bloku powinien mieć pasujące
`@cfg(...)`.

### Narzędzia pomocnicze serializacji {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Walidacja {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Dokumentacja {#documentation}

Komentarze `///` rozwijają się do `@doc("...")`. Dołącz `@doc("...")` jawnie
podczas programowego generowania dokumentacji.

### Ekstrakcja programów {#program-extraction}

```verum
// Wyekstrahuj konstruktywny dowód jako wykonywalny kod (domyślny cel Verum).
@extract
public fn double(n: Int) -> Int { n + n }

// Wyekstrahuj do Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Powiąż zweryfikowaną specyfikację z funkcją wewnętrzną środowiska uruchomieniowego
// bez utraty sprawdzonej dowodowo sygnatury powierzchniowej.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Zobacz **[Weryfikacja → Ekstrakcja programów](/pl/docs/verification/program-extraction)**
oraz **[Dokumentacja referencyjna → Rejestr atrybutów](/pl/docs/reference/attribute-registry#program-extraction)**.

## Cele atrybutów {#attribute-targets}

Każdy zarejestrowany atrybut określa, jakie cele AST może adnotować
(funkcje, typy, pola, warianty, bloki `implement`, protokoły, moduły,
pętle, instrukcje, wyrażenia, parametry lub elementy statyczne).

Kompilator egzekwuje reguły celów bezpośrednio:

- Zastosowanie `@repr(...)` do funkcji jest **bezwarunkowo odrzucane** we
  wszystkich poleceniach `verum check`, `verum verify` i `verum run`:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Inne niezgodności celów emitują `W0401` (`@name is not valid on <target>`),
  nieznane nazwy atrybutów emitują `W0400` (lub `W0402` w ścisłym trybie
  walidacji), konflikty emitują `W0402`, a zduplikowane niepowtarzalne
  atrybuty emitują `W0403`.

Zobacz **[Rejestr atrybutów](/pl/docs/reference/attribute-registry)**, aby
poznać dozwolone cele każdego atrybutu.

## Własne atrybuty {#custom-attributes}

Obsługi czasu kompilacji pisze się jako deklaracje `meta fn` wykorzystujące
standardowe metakonteksty (`AstAccess`, `TypeInfo`, `CompileDiag`, `Hygiene`)
i rejestruje za pomocą `@derive_macro("Name")`, `@tagged_literal("tag")`
lub `@interpolation_handler("name")`. Atrybuty informacyjne mogą być
również przeglądane bezpośrednio przez `core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Zwaliduj `content` w czasie kompilacji i wyemituj tokeny przez `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

Zobacz **[Metaprogramowanie](/pl/docs/language/meta/overview)** oraz
**[Cztery rodzaje makr](/pl/docs/language/meta/macro-kinds)**, aby poznać
pełny model rejestracji i rozwijania.

## Układanie w stos {#stacking}

Wiele atrybutów nakłada się na deklarację od góry do dołu:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

Kompilator waliduje każdy atrybut w stosie względem elementu docelowego
oraz sprawdza konflikty i niepowtarzalne duplikaty.
