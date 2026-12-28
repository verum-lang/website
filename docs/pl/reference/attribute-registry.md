---
sidebar_position: 4
title: Rejestr atrybutów
description: "Pełna dokumentacja referencyjna atrybutów deklaracji języka Verum, prawidłowych celów, argumentów i reguł walidacji."
locale: "pl"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/pl/docs/reference/attribute-registry"
---

# Rejestr atrybutów {#attribute-registry}

Wszystkie standardowe atrybuty deklaracji uporządkowane według przeznaczenia.
Każda tabela zawiera zapis atrybutu, jego prawidłowe cele oraz semantykę.

Atrybuty deklaracji są walidowane przez walidator atrybutów parsera
(`crates/verum_fast_parser/src/attr_validation.rs`) oraz standardowy rejestr
atrybutów (`crates/verum_types/src/attr/standard.rs`). Każdy atrybut ze
`standard.rs` jest rozpoznawany przez `attr_validation.rs`, wraz z atrybutami
specyfikacji przetwarzanymi przez kompilator oraz prefiksem `@builtin_*`.

:::caution{title="Kody walidacji atrybutów i nazwy niezarejestrowane"}

Walidator parsera emituje cztery kody diagnostyczne dla atrybutów deklaracji:

| Kod | Znaczenie |
|-----|-----------|
| `W0400` | Nieznany atrybut (akceptowany jako ostrzeżenie bez efektu w trybie domyślnym). |
| `W0401` | Prawidłowy atrybut umieszczony na nieobsługiwanym celu (na przykład `@inline` na polu lub `@value` na funkcji). |
| `W0402` | Konfliktująca para atrybutów na jednym elemencie (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) lub nieznany atrybut odrzucony w trybie ścisłym (`allow_unknown = false`). |
| `W0403` | Zduplikowany niepowtarzalny atrybut (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

Ponadto `@repr` na funkcji jest bezwarunkowo odrzucany jako błąd kompilacji
podczas walidacji celów w potoku kompilacji
(`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
wywoływanej z `phase_type_check`).

**Atrybuty obecnie niezarejestrowane (emitują `W0400`):** następujące nazwy
są udokumentowane jako adnotacje na poziomie projektowym lub nieobsługiwane i
**nie** są zarejestrowane w `attr_validation.rs`:

- `@cap` — nieobsługiwany jako wbudowana adnotacja autoryzacji (zob.
  [uprawnienia](/pl/docs/stdlib/security/capabilities)).
- `@fuzz` — adnotacja uprzęży fuzzingowej VCS (nie znajduje się w tabeli atrybutów kompilatora).
- `@requires_runtime` — niezarejestrowany znacznik zależności od funkcji środowiska uruchomieniowego (niezaimplementowany; emituje `W0400` w kodzie źródłowym).
- `@tactic` — taktyki dowodzenia są deklarowane za pomocą składni taktyk, a nie atrybutu.
- `@vbc_direct_lowering` — wewnętrzny znacznik obniżania (lowering), nie jest zarejestrowanym atrybutem źródłowym.

**Konwencje nazewnicze Verum:** Verum deklaruje makra za pomocą `meta fn`,
`meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")`
oraz `@interpolation_handler("name")` — wszystkie z nich są zarejestrowane.
Używaj kanonicznych zapisów `@noreturn`, `@offset(N)` oraz `@ignore`.

:::

## Szybki start {#quick-start}

Połącz `@derive(Clone, PartialEq, Eq)`, `@repr(C)` oraz `@inline(always)` na
rekordzie i funkcji pomocniczej sprawdzanych przez rejestr atrybutów:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Derywacja (`@derive`) {#derive}

| Atrybut | Cel | Rezultat |
| --- | --- | --- |
| `@derive(Clone)` | Nominalny typ wartościowy | Odtwarza wartość przy użyciu zadeklarowanych operacji jej składowych. |
| `@clone(copy)` | Nazwane pole typu derywującego `Clone` | Kopiuje przechowywaną wartość dokładnie. Wymaga `Copy` na swoim nośniku i zachowuje zadeklarowane uściślenie pola. |
| `@derive(PartialEq)` | Nominalny typ wartościowy | Generuje porównanie strukturalne z użyciem implementacji pól. |
| `@derive(Eq)` | Nominalny typ wartościowy | Generuje porównanie strukturalne i wymaga `Eq` na swoich składowych. |
| `@derive(Hash)` | Nominalny typ wartościowy | Oblicza skrót pól oraz aktywnego dyskryminatora dla typów sumarycznych. |
| `@derive(Ord)` | Niepusty rekord projektu | Generuje porównanie leksykograficzne. Biblioteka standardowa dostarcza `PartialOrd` poprzez swoją ogólną implementację (blanket implementation) dla `Ord`. |
| `@derive(Default)` | Niepusty rekord projektu | Konstruuje rekord z wartości domyślnych typów jego pól. |

Nieobsługiwana derywacja w projekcie powoduje `W0507`. Typ wymagający `Copy`,
serializacji, wyświetlania lub konstruktora typu builder wymaga jawnej
implementacji odpowiedniego kontraktu, chyba że jest budowany przez generator
derywacji zarejestrowany w narzędziach. Zob.
[implementacje derywowanych protokołów](/pl/docs/language/meta/derives).

## Układ pamięci (`Layout`) {#layout}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@repr(C)` | typ | układ zgodny z C, bez zmiany kolejności pól |
| `@repr(transparent)` | typ (jedno pole) | układ identyczny z polem wewnętrznym |
| `@repr(align(N))` | typ | wymusza wyrównanie do `N` bajtów |
| `@repr(packed)` | typ | brak dopełnienia (padding) między polami |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | typ sumaryczny | wybiera szerokość dyskryminatora (akceptowane są także ze znakiem `Int8`..`Int64`, `Byte`, `USize`/`ISize` oraz aliasy małymi literami takie jak `u8`..`u64`) |
| `@align(N)` | typ, pole | wymusza wyrównanie do `N` bajtów |
| `@packed` | typ | usuwa dopełnienie między polami (konflikt z `@bitfield`) |
| `@bitfield` | typ | deklaruje spakowany kontener pól bitowych (konflikt z `@repr` i `@packed`) |
| `@bits(N)` | pole | określa szerokość bitową `N` dla pola w typie `@bitfield` |
| `@offset(N)` | pole | określa jawne przesunięcie bitowe `N` w rzadkim układzie `@bitfield` |
| `@endian(big \| little \| native)` | typ, pole | określa kolejność bajtów dla wielobajtowych pól bitowych i serializacji |
| `@register_block` | typ | oznacza blok rejestrów sprzętowych mapowanych w pamięci |
| `@used` | static, const | zapobiega eliminacji martwego kodu dla tego symbolu |

[Zapytanie o układ typu](/pl/docs/language/type-properties) może wyznaczyć
rozmiar i wyrównanie typu sumarycznego zawierającego dane w każdym wariancie dla
pojedynczej reprezentacji 8-, 16- lub 32-bitowej bez znaku. Pierwsze pole
zaczyna się od następnej granicy ośmiobajtowej.

## Weryfikacja {#verification}

Atrybut `@verify` przyjmuje **strategię semantyczną** — bazowy mechanizm
rozwiązujący (pojedynczy adapter, portfolio, …) jest szczegółem
implementacyjnym wybieranym przez router zdolności (capability router).
Strategie są ułożone na ściśle monotonicznej drabinie porządkowej ν; zobacz
**[weryfikacja → weryfikacja stopniowalna](../verification/gradual-verification.md)**,
aby poznać pełną drabinę i jej semantykę operacyjną.

Pełny zestaw dopuszczany przez gramatykę:

| Atrybut | Cele | Liczba porządkowa ν | Semantyka |
|---------|------|:-------------------:|-----------|
| `@verify(runtime)` | fn, type | 0 | tylko sprawdzanie asercji w czasie wykonania; brak dowodu formalnego |
| `@verify(static)` | fn, type | 1 | tylko statyczna weryfikacja na poziomie typów |
| `@verify(fast)` | fn, type | 2 | optymalizacja pod kątem szybkiej weryfikacji (router zdolności ze skróconym limitem czasu); może poświęcić zupełność dla trudnych celów |
| `@verify(complexity_typed)` | fn, type | < ω (n) | weryfikacja arytmetyki ograniczonej (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); czas wielomianowy; budżet CI ≤ 30 s. Stosować do protokołów kryptograficznych, czasu rzeczywistego i systemów wbudowanych |
| `@verify(formal)` | fn, type | ω | pełna weryfikacja SMT z domyślną strategią (zalecana wartość domyślna dla produkcji) |
| `@verify(proof)` | fn, type | ω + 1 | blok taktyk dostarczony przez użytkownika; jądro sprawdza ponownie. Dominuje nad SMT i dopuszcza indukcję. Stosować do twierdzeń i lematów fundamentalnych |
| `@verify(thorough)` | fn, type | ω · 2 | maksymalna zupełność; wyścig portfolio z wydłużonym limitem czasu; obowiązkowe `decreases` / `invariant` / `frame` |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + zgodność krzyżowa solverów: dwa niezależne adaptery muszą oba zwrócić UNSAT; każda niezgodność → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + materializacja certyfikatu, ponowne sprawdzenie przez jądro, eksport wieloformatowy — wymagane do eksportu `.verum-cert` (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | słaba koherencja operacyjna — α-cert + symboliczne twierdzenie ε; wielomianowe w `\|P\|·\|φ\|`; CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | hybrydowa koherencja operacyjna — α-cert + monitor ε w czasie wykonania; ograniczone śladem; CI ≤ 5 min |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | ścisła koherencja operacyjna — dwukierunkowe sprawdzenie α/ε; pojedynczo-wykładnicze; CI ≤ 30 min. Stosować do kodu krytycznego dla bezpieczeństwa wymagającego pełnej koherencji operacyjnej |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | tryb syntezy — generuje term spełniający specyfikację zamiast jej sprawdzania; router zdolności kieruje do adaptera zdolnego do syntezy (opartego na SyGuS) |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | oznacza stwierdzenie jako zaufany aksjomat zapożyczony z zewnętrznego frameworka. Ujawniane przez `verum audit --framework-axioms`. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | cytowanie pomostu translacji między frameworkami. |

Wiele strategii można łączyć w łańcuch (`@verify([proof, static, runtime])`),
aby wyrazić weryfikacyjny *łańcuch awaryjny* (fallback chain) — pierwsza
udana strategia wygrywa; późniejsze strategie służą jako siatka bezpieczeństwa
dla zobowiązań, których wcześniejsze strategie nie zdołały rozładować. Łańcuchy
zapisuje się od lewej do najbardziej zaufanej; drabina strategii po stronie
jądra wymusza ścisłą monotoniczność, więc `@verify([runtime, proof])` jest
odrzucane jako źle uformowany łańcuch.

## Bezpieczeństwo {#safety}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@trusted` | fn | oznacza funkcję jako zweryfikowaną jako bezpieczną mimo operacji `unsafe` (śledzone w audycie) |
| `@unsafe_fn` | fn | oznacza funkcję jako wymagającą kontekstu `unsafe` |
| `@must_use` / `@must_use("msg")` | fn, type | ostrzega, jeśli wartość zwracana nie jest używana |
| `@must_consume` | type | alias dla `type linear` — wartość musi zostać skonsumowana dokładnie raz |
| `@must_handle` | type | typ błędu/rezultatu, który wywołujący muszą obsłużyć |
| `@noescape` | param | ogranicza zapożyczenie zarządzanego parametru do synchronicznego wywołania |
| `@unreachable` | match arm, expr | dokumentuje, że ta ścieżka kodu jest nieosiągalna |
| `@pure` | fn | alias atrybutu deklarujący brak skutków ubocznych (preferuj modyfikator `pure fn`) |
| `@deterministic_fp` | fn | semantyka zmiennoprzecinkowa powtarzalna co do bitu. Blokuje tryb zaokrąglania do parzystej najbliższej; zabrania kontrakcji FMA; ogranicza wywołania libm do `core.math.ieee754_deterministic`. Domyślnie ostrzega przy niedeterministycznej wywoływanej funkcji. |
| `@deterministic_fp(strict)` | fn | tryb ścisły: każde wywołanie funkcji niespełniającej wymogu deterministycznego FP jest błędem kompilacji zamiast ostrzeżenia. |
| `@constant_time` | fn | oznacza kryptograficzną ścieżkę kodu jako działającą w stałym czasie |

Uwaga: status czystej funkcji kanonicznie wykorzystuje modyfikator słowa
kluczowego **`pure fn`** w sygnaturze funkcji (śledzony przez
`verum_types::computational_properties` w czasie kompilacji z zerowym narzutem
w czasie wykonania), zamiast `@pure`. Zob.
**[język → atrybuty](/pl/docs/language/attributes)**.

## Ekstrakcja programów {#program-extraction}

Atrybuty `@extract*` oznaczają konstruktywne dowody i twierdzenia do
**ekstrakcji programów** za pomocą `verum extract`: wyemitowany plik zawiera
*treść obliczeniową* funkcji w wybranym języku docelowym. Różni się to od
`verum export`, które emituje *certyfikaty dowodowe* do ponownego sprawdzenia
przez zewnętrzny dowodziciel.

### Gramatyka argumentów {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

Argument nazwany `realize=` skraca ścieżkę syntezy ciała — emiter generuje
cienką warstwę opakowującą delegującą do nazwanej funkcji natywnej. Pozwala to
zachować zweryfikowaną sygnaturę powierzchniową przy jednoczesnym powiązaniu
wyekstrahowanego szkieletu z ręcznie napisanym prymitywem środowiska
uruchomieniowego (zaślepką kryptograficzną, wrapperem funkcji wewnętrznej,
wywołaniem systemowym).

### Tabela atrybutów {#attribute-table}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@extract` | fn, theorem, lemma, corollary | ekstrahuje jako uruchamialny program w domyślnym celu (`verum`). |
| `@extract(<target>)` | j.w. | ekstrahuje do `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | j.w. | wiąże zweryfikowany interfejs z natywną funkcją `fn` zamiast syntezy. Domyślny cel = `verum`. |
| `@extract(<target>, realize="fn")` | j.w. | połączenie jawnego celu i natywnego powiązania. |
| `@extract_witness` | theorem | emituje wyłącznie egzystencjalnego świadka z konstruktywnego dowodu istnienia; zobowiązanie dowodowe jest rozładowywane na drabinie weryfikacji Verum, nie jest emitowane ponownie. |
| `@extract_witness(<target>)` | theorem | to samo z jawnym celem. |
| `@extract_witness(realize="fn")` | theorem | powiązanie świadka z funkcją natywną. |
| `@extract_witness(<target>, realize="fn")` | theorem | pełna kombinacja. |
| `@extract_contract` | funkcja z typami uściślającymi | zachowuje uściślenie jako sprawdzanie kontraktu w czasie wykonania w wyekstrahowanym kodzie. |
| `@extract_contract(<target>)` | j.w. | z jawnym celem. |
| `@extract_contract(realize="fn")` | j.w. | wrapper kontraktu powiązany z prymitywem natywnym. |
| `@extract_contract(<target>, realize="fn")` | j.w. | pełna kombinacja. |

Pojedyncza deklaracja może posiadać wiele atrybutów `@extract*` — każdy z nich
emituje osobny plik w katalogu swojego celu.

### Ścieżki wyjściowe {#output-paths}

`verum extract` zapisuje jeden plik na parę (deklaracja, cel):

| Cel | Ścieżka | Możliwe ponowne sprawdzenie przez |
|-----|---------|-----------------------------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Katalog nadrzędny można nadpisać za pomocą `verum extract --output <dir>`.

### Przykłady {#examples}

```verum
// Domyślna ekstrakcja Verum — możliwa do ponownego sprawdzenia przez `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Ekstrakcja OCaml z pełnym ciałem.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Ekstrakcja samego świadka (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// Ekstrakcja zachowująca kontrakt przez granicę FFI.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Powiązanie zweryfikowanej specyfikacji z wrapperem funkcji wewnętrznej czasu wykonania.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Połączenie celu Coq oraz natywnego powiązania.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Wdrożenie wielodocelowe jednej zweryfikowanej definicji.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Pełny przewodnik — macierz pokrycia, ślad audytu, typowe pułapki oraz
integracja z potokiem budowania — znajduje się w
**[Weryfikacja → Ekstrakcja programów](/pl/docs/verification/program-extraction)**.

Domyślne ustawienia na poziomie projektu oraz nadpisania dla poszczególnych
modułów znajdują się w sekcji `[verify]` pliku `verum.toml` — zob.
**[dokumentacja referencyjna → verum.toml](/pl/docs/reference/verum-toml#verify-formal-verification)**.

## FFI i platforma {#ffi-and-platform}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@extern("C")` | fn, extern block | wiązanie C (C linkage) |
| `@extern("C", calling_convention = "X")` | fn | nadpisuje konwencję wywołań |
| `@export` / `@export("C")` | fn | eksportuje symbol dla FFI |
| `@import(from = "lib", name = "sym")` | fn | importuje symbol zewnętrzny |
| `@link(name = "lib", kind = static \| dylib)` | module | konsoliduje zewnętrzną bibliotekę |
| `@calling_convention(C \| stdcall \| ...)` | fn | określa konwencję wywołań funkcji |
| `@no_mangle` | fn, static | zachowuje nazwę symbolu dla konsolidatora |
| `@link_name("name")` | fn | nadpisuje nazwę symbolu dla konsolidatora |
| `@link_section("name")` | fn | umieszcza symbol w nazwanej sekcji ELF / Mach-O / PE |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | przekazanie własności na granicy |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | zapożyczona lub współdzielona własność przez granicę |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (domyślne; ignorowane poza Windows) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (bez okna konsoli; ignorowane poza Windows) |

## Cel docelowy, dyspozycja i współbieżność {#target-dispatch-and-concurrency}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@device(cpu)` | fn | wykonanie na CPU (domyślnie) |
| `@device(gpu)` | fn | kieruje przez obniżanie (lowering) dla GPU |
| `@kernel` | fn | oznacza jako jądro GPU z semantyką uruchamiania jądra |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | włącza automatyczne różniczkowanie (eksperymentalne) |
| `@thread_local` | static, const | pamięć lokalna dla wątku |
| `@lock_level(level = N)` | type | deklaruje poziom porządku blokad w celu zapobiegania zakleszczeniom |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | włącza wykrywanie zakleszczeń w czasie wykonania |
| `@naked` | fn | pomija prolog i epilog funkcji (wyłącznie trampoliny asemblerowe) |
| `@interrupt` | fn | oznacza procedurę obsługi przerwania |
| `@intrinsic("name")` | fn | wiąże deklarację z funkcją wewnętrzną VBC dostarczaną przez kompilator |

## Optymalizacja {#optimisation}

### Rozwijanie w miejscu (`inlining`) {#inlining}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@inline` | fn | sugeruje rozwinięcie w miejscu wywołania (decyduje kompilator — równoważne `@inline(suggest)`) |
| `@inline(always)` | fn | wymusza rozwinięcie w każdym miejscu wywołania |
| `@inline(never)` | fn | zabrania rozwijania (dla zimnych ścieżek błędów) |
| `@inline(release)` | fn | rozwija wyłącznie w kompilacjach release; w kompilacjach debugowych traktowane jak `suggest` |
| `@hot` | fn | oznacza gorącą ścieżkę; ukierunkowuje optymalizację i układ (konflikt z `@cold`) |
| `@cold` | fn | oznacza zimną ścieżkę; odsuwa w układzie (konflikt z `@hot` i `@inline`) |
| `@likely` | expr, match arm | wskazówka predykcji gałęzi — prawdopodobnie wybrana (konflikt z `@unlikely`) |
| `@unlikely` | expr, match arm | wskazówka predykcji gałęzi — mało prawdopodobna (konflikt z `@likely`) |

### Pętle i wektoryzacja {#loops-vectorisation}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@unroll(N)` | loop | rozwija pętlę na `N` iteracji (konflikt z `@no_unroll`) |
| `@unroll(full)` | loop | całkowicie rozwija pętlę |
| `@no_unroll` | loop | zapobiega rozwijaniu pętli (konflikt z `@unroll`) |
| `@vectorize` | loop, fn | włącza automatyczną wektoryzację (domyślnie — równoważne `@vectorize(auto)`) |
| `@vectorize(force)` | loop, fn | wymusza wektoryzację; emituje komunikat diagnostyczny, jeśli pętli nie można zwektoryzować |
| `@vectorize(width: N)` | loop, fn | opcjonalna wskazówka szerokości SIMD (np. 4, 8, 16); ortogonalna do trybu |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | alias wektoryzacji SIMD dla `@vectorize` |
| `@no_vectorize` | loop, fn | całkowicie wyłącza wektoryzację (konflikt z `@vectorize`) |
| `@no_alias` | loop, fn, param | deklaruje, że wskaźniki nie aliasują się |
| `@ivdep` | loop | deklaruje brak zależności danych między iteracjami |
| `@parallel` | loop | oznacza pętlę do wykonania równoległego |
| `@reduce(op)` | loop | deklaruje operator redukcji (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or` lub odpowiadające im tokeny operatorów) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | wskazówka wstępnego pobierania do pamięci podręcznej; `locality` to 0–3 (0 = strumieniowe; 3 = wysoka lokalność czasowa) |
| `@assume(expr)` | stmt, expr | dostarcza predykat założenia optymalizacyjnego |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | deklaruje wzorzec dostępu dla optymalizacji układu i prefetchingu |

### Generowanie kodu {#code-generation}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | nadpisuje poziom optymalizacji |
| `@multiversion` | fn | emituje wiele wersji dla dyspozycji według cech CPU |
| `@cpu_dispatch(features)` | fn | tabela dyspozycji dla poszczególnych cech celu |
| `@target_cpu("name")` | fn, module | celuje w konkretny CPU (np. `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | włącza lub wyłącza określone cechy CPU |
| `@black_box` | expr | bariera optymalizacyjna zapobiegająca zwijaniu stałych przez wartość w benchmarku |
| `@optimize_barrier` | stmt | zapobiega zmianie kolejności instrukcji przez kompilator przez granicę instrukcji |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | wymusza ewaluację / zwijanie / propagację w czasie kompilacji |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | semantyka zmiennoprzecinkowa powtarzalna co do bitu — zob. [Bezpieczeństwo](#safety) |

### LTO i konsolidacja {#lto-linkage}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@no_lto` | fn, module | wyklucza z optymalizacji czasu konsolidacji (LTO) |
| `@lto(always)` | fn, module | wymusza LTO nawet w kompilacjach debugowych |
| `@lto(thin)` | fn, module | używa Thin LTO dla tej jednostki |
| `@visibility(hidden \| default \| protected)` | fn | widoczność symbolu |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | drobnoziarniste wiązanie (`weak` / `linkonce*` / `common` scalają duplikaty) |
| `@weak` | fn | skrót dla `@linkage(weak)` |
| `@noreturn` | fn | funkcja nigdy nie wraca (wywołuje panikę, przerywa lub zapętla się w nieskończoność) |
| `@section("name")` | fn | umieszcza symbol w nazwanej sekcji konsolidatora |

### PGO (optymalizacja sterowana profilem) i kontrola modułów {#pgo-profile-guided-optimisation-and-module-control}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@profile(application \| systems \| research)` | module | deklaruje profil językowy modułu |
| `@feature(enable: ["..."])` | module | włącza opcjonalne cechy języka dla modułu |
| `@no_implicit_prelude` | module | wyłącza niejawny import preludium |
| `@frequency(N)` | fn | ręcznie podana oczekiwana liczba wywołań na sekundę przy braku danych PGO |
| `@branch_probability(P)` | expr, match arm | ręcznie podane prawdopodobieństwo wybrania gałęzi (`0.0`–`1.0`) |

### Dyscyplina poziomów {#tier-discipline}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | funkcja nie może działać w interpreterze VBC Poziomu 0; `--tier=interpret` odrzuca wywołania do niej docierające |
| `@vbc_direct_lowering` | fn (intrinsic) | niezarejestrowany wewnętrzny znacznik (nie jest atrybutem dla użytkownika; emituje `W0400` w kodzie źródłowym) |
| `@requires_runtime` | fn | niezarejestrowany znacznik (niezaimplementowany; emituje `W0400` w kodzie źródłowym) |

## Testowanie {#testing}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@test` | fn (bez argumentów) | rejestruje jako test jednostkowy; przechodzi wtedy i tylko wtedy, gdy wraca bez paniki |
| `@property` | fn (typowane parametry) | test własnościowy — uprząż podaje losowe dane wejściowe (domyślnie 256) i redukuje je przy błędzie. Zob. **[Narzędzia → Testowanie własnościowe](/pl/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | nadpisuje liczbę iteracji dla pojedynczego testu własnościowego (dodatnia liczba całkowita). |
| `@property(seed = 0x…)` | fn | ustala pojedyncze deterministyczne ziarno na potrzeby CI lub odtworzenia błędu. |
| `@test_case(args…)` | fn (parametry pozycyjne) | parametryzuje test. Powtarzanie atrybutu rozwija się w osobne przypadki testowe akceptujące literały `Int`, `Bool`, `Text` i `Float`. |
| `@ignore` / `@ignore("reason")` | fn | pomija w zwykłych uruchomieniach; ponownie włącza się przez `--include-ignored` lub `--ignored`. |
| `@should_panic` / `@should_panic(expected = "...")` | fn | test przechodzi tylko wtedy, gdy wywoła panikę (opcjonalnie dopasowując podciąg komunikatu). |
| `@bench` / `@bench(group)` | fn | rejestruje jako test wydajnościowy — zob. **[Narzędzia → Testy wydajnościowe](/pl/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | fn | znacznik uprzęży fuzzingowej VCS (niezarejestrowany w walidatorze parsera; emituje `W0400`). |

## Kompilacja warunkowa {#conditional-compilation}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@cfg(feature = "X")` | dowolny | dołącza, jeśli włączona jest cecha `X` |
| `@cfg(target_os = "X")` | dowolny | strażnik docelowego systemu operacyjnego (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | dowolny | strażnik docelowej architektury (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | dowolny | strażnik kompilacji debugowej lub testowej |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | dowolny | kombinatory predykatów logicznych |

## Parametry, serializacja i walidacja {#parameters-serialization-and-validation}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@unused` | param, field, item | wycisza ostrzeżenia o nieużywanych elementach |
| `@must_use` | fn, type | ostrzega, jeśli wynik zostanie zignorowany |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | ograniczenia walidacji |
| `@range(min = X, max = Y)` | field | ograniczenie zakresu liczbowego |
| `@length(min = N, max = N, exact = N)` | field | ograniczenie długości tekstu lub kolekcji |
| `@pattern("regex")` | field | ograniczenie wyrażeniem regularnym |
| `@custom(validator_path)` | type, field | własna funkcja walidująca |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | dostosowuje serializację |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | dostosowuje deserializację |
| `@skip_serialize` | field | wyklucza pole z serializacji |
| `@skip_deserialize` | field | wyklucza pole z deserializacji |
| `@rename(name = "...")` | field, variant | alternatywna zserializowana nazwa |
| `@flatten` | field | wbudowuje zagnieżdżone pola podczas serializacji |
| `@default` / `@default(expr)` | field, variant | wartość domyślna przy braku podczas deserializacji |
| `@flag("-x")` / `@positional` | field | znaczniki argumentów wiersza poleceń `ShellRender` |

## Rejestracja w metasystemie {#meta-system-registration}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@derive_macro("Name")` | `meta fn` | rejestruje własną obsługę makra derywującego |
| `@tagged_literal("tag")` | `meta fn` | rejestruje obsługę literału znakowanego czasu kompilacji (`tag#"..."`) |
| `@interpolation_handler("name")` | `meta fn` | rejestruje bezpieczną obsługę interpolacji ciągów (`name"..."`) |
| `@const_eval` | fn | wymusza ewaluację w czasie kompilacji |
| `@llvm_only` | fn | nie może działać w interpreterze VBC |

## Dokumentacja {#documentation}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@doc("...")` | dowolny (powtarzalny) | komentarz dokumentacyjny (`///` rozwija się do `@doc`) |
| `@deprecated(since = "...", use = "...", reason = "...")` | dowolny | oznacza element jako przestarzały |
| `@experimental` | dowolny | oznacza API jako eksperymentalne / niestabilne |
| `@todo` / `@todo("...")` | dowolny (powtarzalny) | oznacza nieukończoną implementację |

## Protokoły i różne {#protocols-and-miscellaneous}

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@std` / `@std(Group)` | fn | automatyczne dostarczanie standardowych kontekstów |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | specjalizacja implementacji protokołu |
| `@marker` | protocol | oznacza protokół jako protokół znacznikowy (bez metod) |
| `@auto` | protocol | automatycznie implementuje protokół dla kwalifikujących się typów |
| `@sealed` | protocol, type | zapobiega zewnętrznym implementacjom lub rozszerzeniom |
| `@prototype` | fn, module | włącza złagodzone wnioskowanie typów do szybkiego prototypowania |
| `@internal` | dowolny | wyłącznie wewnętrzny (wykluczony z generowanej dokumentacji) |
| `@universe_poly` | fn, type | oznacza deklarację jako polimorficzną względem uniwersów |
| `@sync_cleanup` | type | semantyka synchronicznego czyszczenia |
| `@cap(name = "X", domain = "Y")` | fn | niezarejestrowany / nieobsługiwany jako wbudowana adnotacja autoryzacji; zob. [ograniczenia uprawnień](/pl/docs/stdlib/security/capabilities). |

## Tłumienie i podnoszenie reguł lintera {#lint-suppression-promotion}

Nadpisania poziomu ważności w kodzie źródłowym dla `verum lint`. Pierwszym
argumentem jest nazwa reguły (zgodna z kluczami `[lint.severity]`);
`reason = "..."` jest opcjonalny i zalecany.

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@allow("rule", reason = "...")` | dowolny (powtarzalny) | tłumi komunikaty diagnostyczne wskazanej reguły w obrębie zakresu elementu |
| `@deny("rule")` | dowolny (powtarzalny) | wymusza dla wskazanej reguły poziom **błędu** w obrębie zakresu elementu |
| `@warn("rule")` | dowolny (powtarzalny) | wymusza dla wskazanej reguły poziom **ostrzeżenia** |

Przykłady:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

W przypadku nakładania się zakresów wygrywa najbardziej szczegółowe
(najmniejszy zakres źródłowy) tłumienie; atrybuty w kodzie źródłowym zawsze
mają pierwszeństwo przed `[lint.severity]` i flagami wiersza poleceń. Zob.
**[Dokumentacja referencyjna → Konfiguracja lintera → stos pierwszeństwa](/pl/docs/reference/lint-configuration#precedence-stack)**.

## Atrybuty doradcze Diakrisis {#diakrisis-advisory-attributes}

Te atrybuty opatrują funkcje, twierdzenia i typy wzdłuż fundamentalnych osi
Diakrisis. Mają one charakter *doradczy* — kompilator akceptuje je bez
zahardkodowanej dyspozycji, a parsowanie semantyczne znajduje się w
`core/meta/diakrisis_attrs.vr`, dzięki czemu dalsze narzędzia (audyt, IDE,
drabiny weryfikacji) mogą je badać.

Zauważ, że `@effect(<kind>)` jest tu doradczym klasyfikatorem Diakrisis — jest
on odrębny od wnioskowanych w Verum **własności obliczeniowych** (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`) oraz **kontekstów** czasu wykonania (`using [...]`).

| Atrybut | Cele | Semantyka |
|---------|------|-----------|
| `@effect(<kind>)` | fn, theorem | Doradczy klasyfikator Diakrisis. Rodzaje: `pure` \| `io` \| `state` \| `async` \| `exception` (alias `exn`) \| `nondet` (alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | Poziom (∞,∞)-kategorialny: liczba całkowita \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | Współrzędna punktu stałego ε + budżet aproksymacji o skończonej głębokości. |
| `@ludic_design` | type, value | oznacza wartość jako projekt ludyczny (leniwie ewaluowane drzewo dowodu). |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | ograniczenie liczby kroków eliminacji cięcia (domyślnie 1000). |

Przykłady:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Odczytywanie atrybutów doradczych {#reading-advisory-attributes}

Nazwę oraz zakres źródłowy odczytujesz poprzez `Attribute.name()` oraz
`Attribute.span()`. `first_arg()` i `get_arg(index)` zapożyczają argumenty w
kolejności źródłowej. Brakujący argument, indeks ujemny lub indeks poza
zakresem zwraca `Maybe.None`. `AttributeArg.is_named()` odróżnia argumenty
nazwane od pozycyjnych. `has_name(name)`, `as_ident()`, `as_string()` oraz
`as_int()` sprawdzają nazwę argumentu i rodzaj jego wartości.

`get_named_arg(name)` zapożycza pierwszy pasujący argument. `named_args()` i
`positional_args()` zachowują kolejność źródłową, wliczając duplikaty.
`as_key_values()` zwraca własnościowe nazwy i zapożyczone wartości;
`into_key_values()` konsumuje atrybut, zwracając własnościowe pary klucz–wartość.
Obie zachowują zduplikowane nazwy i pomijają wpisy pozycyjne.

`as_ident_list()` kopiuje wartości identyfikatorów z argumentów pozycyjnych
i nazwanych w kolejności źródłowej, pomijając literały znakowe i liczby.

Parsery doradcze w `core.meta.diakrisis_attrs` (`parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`,
`parse_cut_elimination`) zachowują dostarczony zakres źródłowy. Na przykład
identyfikator `ExN` przekazany do `parse_effect_attr` daje
`DiakrisisEffectKind.Exception`, podczas gdy literał znakowy o tej samej
pisowni zwraca `Maybe.None`. Zwalidowane wartości odczytujesz za pomocą
`kind()`, `level()`, `epsilon()` i `depth()` lub `bound()`.

## Atrybuty własne {#custom-attributes}

Zdefiniowane przez użytkownika procedury obsługi czasu kompilacji pisze się
za pomocą `meta fn` i rejestruje przez `@derive_macro("Name")`,
`@tagged_literal("tag")` lub `@interpolation_handler("name")` (zob.
**[Język → metaprogramowanie](/pl/docs/language/meta/overview)**).
Klasyfikatory doradcze można także parsować bezpośrednio z wartości `Attribute`
za pomocą `core.meta.attribute`, dokładnie tak, jak robi to
`core.meta.diakrisis_attrs`.

## Zobacz też {#see-also}

- **[Język → atrybuty](/pl/docs/language/attributes)** — przewodnik poziomu użytkowego.
- **[Język → metaprogramowanie](/pl/docs/language/meta/overview)** — pisanie metafunkcji i procedur obsługi.
- **[Dokumentacja referencyjna → metafunkcje](/pl/docs/reference/meta-functions)** — funkcje `@name(...)` w pozycji wyrażeń.
- **[Dokumentacja referencyjna → gramatyka](/pl/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** — produkcje gramatyczne atrybutów.
