---
sidebar_position: 5
title: "Funkcje wbudowane (intrinsics)"
description: "Funkcje wbudowane kompilatora — operacje arytmetyczne, bitowe, zmiennoprzecinkowe, pamięciowe, atomowe, tensorowe, GPU, środowiska uruchomieniowego oraz niskopoziomowe operacje sprzętowe."
status: partial
status_detail: "Pokrycie zgodności w interpreterze i kodzie natywnym obejmuje intrynzyki arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor oraz gpu, z udokumentowanymi dla poszczególnych podmodułów brakami Poziomu 1 AOT śledzonymi w INVENTORY.md."
locale: "pl"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/pl/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Funkcje wbudowane kompilatora {#core-intrinsics-compiler-intrinsics}

Udostępniany przez kompilator pomost między kodem Verum a operacjami CPU i
środowiska uruchomieniowego. Moduły wyższego poziomu w bibliotece standardowej
opakowują je w bezpieczne API; niniejsza strona wylicza surową warstwę
interfejsu dla autorów środowisk uruchomieniowych, twórców sterowników oraz
specjalistów od mikrooptymalizacji.

## Preferuj wysokopoziomowe API biblioteki standardowej {#prefer-high-level-apis}

Większość kodu aplikacyjnego powinna montować bezpieczne, wysokopoziomowe opakowania zamiast wywoływać bezpośrednio `core.intrinsics.*`:

| Obszar funkcji wbudowanych | Użyj zamiast tego modułu wysokiego poziomu |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Metody własne typów `Int`, `Float`, `UInt*`, `Int*` w [`core.base`](./base) |
| `float` (trygonometria elementarna, exp, sqrt, zaokrąglenia) | [`core.math`](./math) |
| `atomic` (odczyty, zapisy, CAS, bariery) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` w [`core.sync`](./sync) |
| `memory` (alokacja, kopiowanie, uninit) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` w [`core.base`](./base) i [`core.mem`](./mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor` oraz [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) i [`core.runtime`](./runtime) |

## Wybór grupy funkcji wbudowanych {#choosing-an-intrinsic-group}

Użyj tej tabeli decyzyjnej podczas implementacji niskopoziomowych prymitywów środowiska uruchomieniowego, alokatora lub jądra, których nie można wyrazić za pomocą wysokopoziomowych opakowań biblioteki standardowej:

| Zadanie | Podmoduł funkcji wbudowanych | Pierścień | Uwagi |
| --- | --- | --- | --- |
| Sprawdzana, zawijająca, nasycająca lub poszerzająca arytmetyka całkowitoliczbowa | `core.intrinsics.arithmetic` | Ring 0 | Dokładne co do szerokości prymitywy stojące za własnymi operacjami `Int`/`UInt*` |
| Przesunięcia, rotacje, przesunięcia lejkowate (funnel shifts), `clz`/`ctz`/`popcnt`, zamiana bajtów | `core.intrinsics.bitwise` | Ring 0 | Deterministyczne na Poziomie 0 i Poziomie 1 |
| Zaokrąglenia IEEE 754, FMA/FMS, klasyfikacja, reinterpretacja bitowa | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Preferuj `core.math` dla przenośnej matematyki skalarnej |
| Bezblokadowe odczyty, zapisy, CAS, operacje RMW, bariery pamięci i kompilatora | `core.intrinsics.atomic` | Ring 0 | Preferuj `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Kopiowanie surowych wskaźników, `uninit`/`zeroed`, bloki ulotne (volatile), surowe operacje na wycinkach | `core.intrinsics.memory` | Ring 0 | Zachowują świadectwa układu; preferuj bezpieczne opakowania w `core.mem` |
| Układ typów z czasu kompilacji (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Własności układu należące do deklaracji |
| Wskazówki rozgałęzień, pułapki, `catch_unwind`, metadane celu, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | RNG systemu operacyjnego i granice odwijania stosu (unwind) |
| Linie wektora, nieprzezroczyste operacje tensorowe oraz jądra urządzeń i strumieni GPU | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | Preferuj `core.simd` oraz `core.math.tensor` |
| Bezpośrednie punkty zaczepienia ABI środowiska uruchomieniowego (async, CBGR, surowa pamięć, sync, TLS, skryptowanie) | `core.intrinsics.runtime.*` | Ring 0 | Wewnętrzna granica środowiska uruchomieniowego; użyj `core.async`/`core.runtime`/`core.sys` |
| Rejestry specyficzne dla architektury, funkcje CPU, operacje jądra i MMIO | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64` i `kernel` są `@llvm_only`; `mmio` działa na obu poziomach |

## Szybki start {#quick-start}

Wywołuj bezpośrednio sprawdzaną arytmetykę, dokładne co do szerokości zliczanie bitów oraz należące do deklaracji własności układu typów:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Warstwy pierścieni: Ring 0 a Ring 1 {#ring-layering-ring-0-vs-ring-1}

| Poddrzewo | Pierścień | Powód |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, cohesive)** | Podstawowe prymitywy rozpoznawane przez kompilator, wzajemnie zależne od `core.base` (`Maybe`, `Result`) i `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, cohesive)** | Wykrywanie funkcji sprzętowych (`lowlevel.aarch64`) odczytuje `core.sys.linux.auxv`, a `core.sys` buduje bezpośrednio na tych funkcjach wbudowanych. |

| Kategoria | Moduł / Pliki | Rola |
|---|---|---|
| [Arytmetyka](#arithmetic) | `arithmetic.vr` | Arytmetyka całkowitoliczbowa/numeryczna ze sprawdzaniem, zawijaniem, nasycaniem, raportowaniem przepełnienia i poszerzaniem |
| [Operacje bitowe](#bitwise) | `bitwise.vr` | Manipulacja bitami, przesunięcia, rotacje, przesunięcia lejkowate (funnel shifts), zliczanie zapalonych bitów/zer, zamiana bajtów/bitów |
| [Liczby zmiennoprzecinkowe](#float) | `float.vr` | Matematyka elementarna, zaokrąglenia, FMA/FMS, klasyfikacja IEEE 754 i reinterpretacja bitowa |
| [Operacje atomowe](#atomic) | `atomic.vr` | Generyczne i typowane szerokością atomowe odczyty, zapisy, CAS, operacje RMW oraz bariery pamięci i kompilatora |
| [Pamięć](#memory) | `memory.vr` | Kopiowanie blokowe/typowane, surowe wskaźniki, wycinki, `uninit`/`zeroed`, `list_storage_move`, bloki ulotne (volatile) |
| [Informacje o typach](#type-info) | `type_info.vr` | Własności układu z czasu kompilacji (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Konwersje](#conversion) | `conversion.vr` | Rzutowania numeryczne, `bitcast`, konwersje bajtowe (endianness), kodeki bitowe IEEE 754 |
| [Sterowanie](#control) | `control.vr` | Wskazówki rozgałęzień (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, RNG systemu operacyjnego |
| [Platforma](#platform) | `platform.vr` | Zapytania o cel (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Operacje na liniach wektora: splat, extract/insert, shuffle, arytmetyka, redukcje, maski |
| [Tensory](#tensor) | `tensor.vr` | Tworzenie tensorów na nieprzezroczystych uchwytach, kształty, algebra liniowa, redukcje, sploty, normalizacja |
| [GPU](#gpu) | `gpu.vr` | Zarządzanie urządzeniami, alokacja, transfery, strumienie, zdarzenia, przechwytywanie grafów, uruchamianie jąder |
| [Środowisko uruchomieniowe](#runtime) | `runtime/*.vr` | ABI środowiska uruchomieniowego dla operacji async, CBGR, silnika I/O, surowej pamięci, wywołań systemowych OS, skryptowania, synchronizacji, tekstu, poziomów wykonania, czasu, TLS |
| [Niskopoziomowe](#low-level) | `lowlevel/*.vr` | Sprzętowe funkcje wbudowane specyficzne dla architektury w Ring 1 (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Adnotacje, które można napotkać na deklaracjach funkcji wbudowanych:
- `@intrinsic("…")` — wiąże deklarację z zarejestrowanym kluczem funkcji wbudowanej VBC.
- `@llvm_only` — dostępne wyłącznie po obniżeniu do LLVM (niedostępne w
  interpreterze VBC).
- `@inline(always)` — kompilator zawsze rozwija wywołanie w miejscu.
- `@target_feature(enable = "…")` — wymaga określonej funkcji docelowego CPU.

---

## Niezarejestrowane klucze funkcji wbudowanych {#unimplemented-intrinsic-keys}

Funkcja zadeklarowana z niezarejestrowanym kluczem `@intrinsic` kończy działanie
bezpiecznie przez odrzucenie (fail-closed): kompilacja kodu użytkownika emituje
ostrzeżenie o nieznanym kluczu, a wywołanie funkcji zgłasza pułapkę w czasie
wykonania podającą nazwę brakującego klucza zamiast zwracania wartości zastępczej.

Wszystkie klucze z przestrzeni nazw `verum.*` zadeklarowane w `core/`
(`verum.io.write_stderr`, `verum.process.exit` oraz
`verum.x25519.scalar_mult`) są zarejestrowane w rejestrze VBC, co oznacza zero
niezaimplementowanych kluczy `verum.*` w bibliotece standardowej. Prymitywy
kryptograficzne (SHA-2, SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256 oraz schematy
postkwantowe), TLS 1.3, QUIC, HTTP/3, deterministyczne operacje
zmiennoprzecinkowe IEEE 754 (`core.math.ieee754_deterministic`), tożsamość SPIFFE,
Kubernetes oraz klienci magazynów sekretów (`core.security.secrets`) są
zaimplementowane w czystym języku Verum na bazie zarejestrowanych prymitywów VBC,
a nie niezaimplementowanych funkcji wbudowanych hosta.

Prymitywy języka i biblioteki standardowej są implementowane bezpośrednio jako
zarejestrowane funkcje wbudowane VBC obniżane przez interpreter oraz natywny
backend LLVM, z zerową liczbą warstw pośrednich C/C++ napisanych w ramach
projektu. Obowiązują ograniczenia wynikające z wyboru celu oraz poziomu wykonania
(na przykład sprzętowe funkcje wbudowane `@llvm_only` są niedostępne w
interpreterze VBC). [Narzędzia CLI](/pl/docs/tooling/cli) zgłaszają diagnostykę
funkcji wbudowanych specyficzną dla wybranego celu kompilacji.

## Stan zgodności według podmodułów {#conformance-status-by-submodule}

Statusy są zgodne z [konwencją statusów](./status-convention.md), a zestawy
testów zgodności znajdują się w `core-tests/intrinsics/<module>/`.

| Podmoduł | Status | Zestaw testów zgodności i uwagi |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — generyczne operacje całkowitoliczbowe ze sprawdzaniem i nasycaniem respektują zadeklarowane szerokości operandów; inne rodziny operacji wymagają osobnej walidacji. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — podstawowe przesunięcia, rotacje, zliczanie bitów i zamiany są pokryte testami; wybrane regresje pozostają śledzone. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — funkcje elementarne, zaokrąglenia (`roundeven`/`rint`/`nearbyint` przez `RoundEvenF64`), ekstrema (`minimum`/`maximum`) oraz pomocniki klasyfikacji są pokryte na obu poziomach; polimorficzna negacja zmiennoprzecinkowa (`fneg`/`fms`) pozostaje ograniczona w obniżeniu AOT. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — operacje na poziomie wartości oraz pomost surowych wskaźników; `uninit<T>()` i `zeroed<T>()` zachowują zadeklarowane metadane układu pamięci (`InitMemory`) przez instancjację generyczną na obu poziomach. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — zestaw interpretera testuje load/store/RMW/CAS/bariery; obsługa krotki `(observed, succeeded)` w AOT dla compare-and-swap oraz pamięć atomowa oparta na surowych wskaźnikach z `List` pozostają częściowe. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — własności typów zachowują świadectwa deklaracji na obu poziomach; `needs_drop<T>()` odczytuje zadeklarowany plan destrukcji i odrzuca niekompletne świadectwa. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — zobacz [ograniczenia konwersji bajtowych](#byte-conversion-limitations); reinterpretacja bitów Float32 ma również ograniczenie w AOT. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — wskazówki rozgałęzień, operacje puste i pomocniki losowości OS przechodzą w interpreterze; odzyskiwanie ładunku paniki w `catch_unwind` oraz odpakowywanie generycznego `expect<T>` w arytmetyce pozostają ograniczone. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — metadane celu, możliwości atomowe, zapytania o funkcje CPU, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — interpreter uruchamia pełne jądra CPU; AOT obniża grupę podstawową i jawnie zgłasza pułapkę dla nieobsługiwanych operacji. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` obniża się obecnie do jednoliniowego wariantu skalarnego; `gpu` nie ma pełnej zgodności backendu. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` działa na obu poziomach; `x86_64`, `aarch64` i `kernel` są uprzywilejowane/`@llvm_only` i niedostępne w interpreterze. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — zestawy pomostu uruchomieniowego obejmujące zapytania o poziom wykonania, zegary, surową pamięć, CBGR, futex/spinlock/bariery/waitgroup i gniazda TLS przechodzą w interpreterze. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — niskopoziomowy pomost uruchomieniowy dla UTF-8 i kodowania tekstu przechodzi zestawy testów jednostkowych i własnościowych w interpreterze; wybrane ścieżki integracyjne pozostają częściowe. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — niskopoziomowe pomosty funkcji wbudowanych dla silnika I/O i wywołań systemowych OS pozostają niezweryfikowane. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — interpreter obejmuje klasyfikację wyników, `last_error_kind`, zmienne globalne, paliwo piaskownicy i marshaling `List`; AOT bez zaczepienia kompilatora zgłasza rodzaj błędu `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — surowe deklaracje ABI; należy preferować typowane opakowania w `core.async` i `core.sys`. |
| moduły zbiorcze `mod` | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — należy preferować jawne listy reeksportów zamiast grupowych importów klamrowych z symbolem wieloznacznym. |

Otwarte ograniczenia przekrojowe: dereferencja surowych wskaźników pod kontrolami
Poziomu 0, niedeterministyczne rozstrzyganie grupowych importów klamrowych z
symbolem wieloznacznym, wybrane prekompilowane generyczne ciała funkcji
wbudowanych poza zestawem arytmetycznym, niejawna konwersja gołych literałów
`Int` na parametry `USize`/`ISize` w prekompilowanych funkcjach wolnych, wybór
gałęzi zapasowej `@cfg` na elementach `const` oraz izolacja stanu między testami
przy wysoce współbieżnych uruchomieniach testów interpretera.

---

## Arytmetyka {#arithmetic}

Generyczna arytmetyka dla nieograniczonego `<T>` lub `<T: Integer>`. Wiele wariantów obejmuje semantykę
sprawdzaną (checked), zawijającą (wrapping), nasycającą (saturating) oraz
raportującą przepełnienie (overflowing).

Dla argumentów całkowitoliczbowych tego samego typu `checked_add`, `checked_sub`
i `checked_mul` zwracają `None`, jeśli dokładny wynik wykracza poza zakres tego
typu. Odpowiadające im `saturating_add`, `saturating_sub` i `saturating_mul`
przycinają wynik do najbliższej granicy zakresu. Na przykład dodanie 250 i 10
jako `UInt8` daje `None` dla dodawania sprawdzanego oraz 255 dla dodawania
nasycającego. Dla operandów `Int64` te same wywołania zwracają `Some(260)` oraz 260.

```verum
// Podstawowe
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Sprawdzane — zwracają Maybe<T>; None przy przepełnieniu
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Raportujące przepełnienie — zwracają (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Zawijające — arytmetyka modularna, bez przepełnienia
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Nasycające — przycięcie do T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Porównania
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Arytmetyka szerokiego zakresu
widening_mul<T: Integer>(a, b) -> (T, T)          // młodsza i starsza część
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Narzędziowe
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` zwraca młodszą i starszą połowę iloczynu bez znaku przy
zadeklarowanej szerokości całkowitoliczbowej. `widening_mul_signed` interpretuje
oba operandy jako wartości ze znakiem w kodzie uzupełnień do dwóch o tej samej
szerokości. `carrying_add` oraz `borrowing_sub` zwracają przeniesienie lub
pożyczkę bez znaku o tej samej szerokości, również wtedy, gdy argumenty mają
typ ze znakiem. Na przykład pomnożenie dwóch wartości `255_u8` daje
`(1_u8, 254_u8)`. Operacje na słowach akceptują prymitywne liczby całkowite oraz
ich przezroczyste aliasy za pośrednictwem `core.base.protocols.Integer`.
Konwersja wartości `UInt128` za pomocą `as T` używa szerokości i znaku typu
docelowego, gdy `T: Integer`. Na przykład `254_u128` staje się `-2_i8` dla
`Int8` oraz `254_u8` dla `UInt8`.
Rekordy zdefiniowane przez użytkownika mogą udostępniać arytmetykę poprzez
protokoły operatorów takie jak `Mul`.

Warianty dla konkretnych szerokości (np. `wrapping_add_u32`, `saturating_mul_u8`)
są udostępnione w celu uniknięcia instancjacji generycznej na gorących ścieżkach.

### Warunki paniki dla form przerywających wykonanie {#panic-conditions-on-the-trapping-forms}

Operacje bez przedrostka `checked_`, `wrapping_` lub `saturating_` wywołują
panikę dla poniższych danych wejściowych. Aby obsłużyć błąd bez paniki, należy
użyć rodziny `checked_*`.

| Operacja | Panikuje dla (liczba całkowita ze znakiem T) | Zachowanie dla zmiennoprzecinkowych |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | przepełnienie / niedomiar | IEEE 754 — nasycenie do `±inf` |
| `div` | `b == 0`; **oraz** `T.MIN / -1` (wynik matematyczny jest niereprezentowalny) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (wynik matematyczny `\|T.MIN\|` jest niereprezentowalny) | odwraca znak / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (para `T.MIN / -1` zawija się zamiast panikować) | nie dotyczy |

`signum` jest funkcją całkowitą: zwraca `-1` / `0` / `1` dla liczb całkowitych;
dla zmiennoprzecinkowego NaN zwraca NaN. `add` / `sub` / `mul` dla typu bez
znaku T są zwykłymi operacjami modularnymi na zadanej szerokości bitowej i nigdy
nie panikują z powodu przepełnienia.

### Stan zgodności — arytmetyka (częściowy) {#conformance-status-arithmetic-partial}

Zestaw testów: `core-tests/intrinsics/arithmetic/`.

**Pokryte pod `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(oraz `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow` oraz
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) i warianty o konkretnej szerokości `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` oraz `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
opakowania porównań (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); oraz narzędzia
całkowitoliczbowe (`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Operacje bez
dedykowanych kodów operacji VBC (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
są zaimplementowane bezpośrednio jako ciała w czystym Verum w `core/intrinsics/arithmetic.vr`.
Jawne deklaracje `mount X.{name}` wiążą zamontowaną nazwę funkcji wbudowanej
bezpośrednio, bez kolizji z niezamontowanymi przeciążeniami. Generyczne funkcje
wolne `min`, `max` i `clamp` są obniżane poprzez generyczne funkcje
wbudowane porównania (`le` / `ge`), zapewniając dokładny porządek w typach
całkowitych i zmiennoprzecinkowych (zgodnie z `x.min(y)`, `x.max(y)` oraz
`x.clamp(lo, hi)`).

**Znane ograniczenie:**

- **Dyspozycja wywołań zagnieżdżonych:** zagnieżdżone wywołania generycznych
  funkcji wbudowanych, takie jak `mul(a, add(b, c))`, mogą błędnie przekazać
  sterowanie w wywołaniu zewnętrznym. W zagnieżdżonych wyrażeniach generycznych
  należy preferować formy operatorowe (`==`, `<`, `+`, `*`, …) oraz funkcje
  wbudowane o konkretnej szerokości (`saturating_add_u32`, …).

---

## Operacje bitowe {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arytm.)  lshr (logiczne)  ashr (arytm.)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // przesunięcie lejkowate (funnel shift)

clz<T>(a) -> Int            // liczba wiodących zer
ctz<T>(a) -> Int            // liczba końcowych zer
popcnt<T>(a) -> Int         // liczba zapalonych bitów
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Warianty z określonym rozmiarem: `clz_u32`, `ctz_u64`, `popcnt_u64` itd.

Wszystkie formy generyczne działają na **szerokości 64-bitowej** (wartości
całkowitoliczbowe VBC to w czasie wykonania i64 — ten sam model co w
[arytmetyce](#arithmetic)). Warianty zliczające `_u32` są poprawne względem
szerokości: `clz_u32` odejmuje nadmiarowy nośnik 32-bitowy (`clz64(x) - 32`),
a `ctz_u32` ustawia bit strażniczy (`ctz64(x | 1<<32)`), dzięki czemu słowo
złożone z samych zer daje wynik `32`, a nie `64`.

`byte_swap_bits` odwraca kolejność bitów *wewnątrz* każdego bajtu (pozycje bajtów
pozostają bez zmian) — tożsamość `byte_swap_bits = bswap ∘ bitreverse`. `ashr`
rozszerza znak; `lshr` wypełnia zerami; samo `shr` jest przesunięciem arytmetycznym.

### Stan zgodności — operacje bitowe (częściowy) {#conformance-status-bitwise-complete}

Zestaw testów: `core-tests/intrinsics/bitwise/`. Zarówno `verum test --interp`,
jak i `verum test --aot` ćwiczą publiczną powierzchnię operacji bitowych, w tym
prawa algebry Boole'a (przemienność, łączność, prawa De Morgana, rozdzielność,
idempotentność), niezmienniki manipulacji bitowych (inwolucje, zachowanie
popcnt, odwrotność rotacji), dokładne co do szerokości `clz_u32`/`ctz_u32`,
logiczne i arytmetyczne przesunięcia w prawo (`lshr`/`ashr`) oraz
`byte_swap_bits`. Wybrane regresje pozostają śledzone w inwentarzu zgodności.

W zwykłym trybie budowania AOT moduł (cog) biblioteki standardowej `core` jest
serwowany z wbudowanego prekompilowanego archiwum, dzięki czemu natywna generacja
kodu kompiluje wyłącznie osiągalne funkcje.

---

## Liczby zmiennoprzecinkowe {#float}

```verum
// Elementarne
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Zaokrąglenia
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Operacje łączone (fused)
fma<T>(a, b, c) -> T       // pojedyncze zaokrąglenie a*b+c
fms<T>(a, b, c) -> T       // a*b-c

// Znak / moduł
copysign<T>(mag, sign) -> T
minnum / maxnum            // obsługa NaN wg IEEE 754
minimum / maximum          // uwzględniające zera ze znakiem
fmod / remquo              fabs / fneg

// Trygonometria
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Funkcje hiperboliczne
sinh / cosh / tanh / asinh / acosh / atanh

// Klasyfikacja
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Dla `Float32` i `Float64`, `exp10(x)` oblicza dziesięć do potęgi `x`. Oba zera
ze znakiem dają jedynkę. Ujemna nieskończoność daje dodatnie zero, a dodatnia
nieskończoność daje dodatnią nieskończoność.

`remquo(x, y)` zwraca resztę IEEE oraz `Int`. Zaokrągla iloraz do najbliższej
liczby całkowitej, rozstrzygając remisy w stronę liczby parzystej. Wynik
całkowitoliczbowy zachowuje siedem najmłodszych bitów wartości bezwzględnej
ilorazu ze znakiem ilorazu. Zerowa reszta zachowuje znak `x`. Wartość wejściowa
NaN, nieskończona dzielna lub zerowy dzielnik dają `(NaN, 0)`. Dla skończonej
dzielnej i nieskończonego dzielnika wynik wynosi `(x, 0)`.

### Operacje bitowe IEEE 754 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Model uruchomieniowy: liczby zmiennoprzecinkowe VBC to IEEE **f64** (`Float32`
rozszerza się do `f64` w czasie wykonania); formy generyczne są naturalne dla
`f64`, a `_f32`/`_f64` przenoszą swoją szerokość. Większość funkcji jest
wywoływana przez kod operacji `MathExtended` (~2 ns).

### Stan zgodności — liczby zmiennoprzecinkowe (częściowy) {#conformance-status-float-partial}

Zestaw testów: `core-tests/intrinsics/float/`. Oba poziomy rejestrują i obniżają
matematykę elementarną, zaokrąglenia do parzystej (`roundeven`, `rint`, `nearbyint`
przez `MathSubOpcode::RoundEvenF64`), `trunc` (przez `trunc_f64`), ekstrema
(`minimum`, `maximum`), predykaty klasyfikacji (`is_subnormal`,
`is_sign_negative`, `is_sign_positive`), `expm1`, `log1p`, `hypot`, `cbrt`,
`powi` oraz stałe IEEE-754 (`epsilon`, `min_positive`, `max_float`).

**Znane ograniczenie — tylko AOT (w interpreterze przechodzi):** polimorficzna
negacja zmiennoprzecinkowa (`fneg`/`fms`) nie neguje liczb zmiennoprzecinkowych
w obniżeniu AOT.

---

## Operacje atomowe {#atomic}

`MemoryOrder` ma pięć wariantów: `Relaxed`, `Acquire`, `Release`, `AcqRel`
oraz `SeqCst`. Każda operacja przyjmuje jawny porządek pamięci.

| Operacja | Ograniczenie generyczne | Pamięć i wynik |
|---|---|---|
| `atomic_load` | `T: Atomic` | Odczytuje `&T`, zwraca `T` |
| `atomic_store` | `T: Atomic` | Zapisuje wartość do `&mut T` |
| `atomic_xchg` | `T: Atomic` | Wymienia wartość przez `&mut T`, zwraca starą wartość |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Porównuje i wymienia przez `&mut T`, zwraca `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Aktualizuje przez `&mut T`, zwraca starą wartość |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Stosuje porównanie ze znakiem i zwraca starą wartość |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Stosuje porównanie bez znaku i zwraca starą wartość |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Wykonuje aktualizację bitową i zwraca starą wartość |

Operacja compare-and-exchange przyjmuje osobne porządki pamięci dla sukcesu i
porażki. Słaby wariant może zawieść pozornie (spuriously). `atomic_fence(order)`
oraz `compiler_fence(order)` udostępniają bariery bez operandu pamięciowego.

`Atomic` i `Integer` są niezależnymi możliwościami: arytmetyka całkowitoliczbowa
obejmuje wartości 128-bitowe, podczas gdy standardowe implementacje atomowe
obejmują szerokości skalarne do 64 bitów. `target_has_atomic<T>()` sprawdza
wsparcie dla wybranego celu; sama implementacja protokołu nie przesądza o
wsparciu sprzętowym ani o braku blokad (lock freedom).

11 generycznych operacji RMW (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) ma bezpośrednie wpisy w rejestrze
zachowujące szerokość (`DeclaredAtomicRmw`); `atomic_load`, `atomic_store`,
`atomic_cmpxchg` oraz `atomic_cmpxchg_weak` nadal odwołują się poprzez aliasy
do operacji 64-bitowych VBC, dlatego dla węższej pamięci należy używać jawnych
prymitywów o konkretnej szerokości. Generyczne funkcje przekazujące mogą zostać
również odrzucone z błędem `E312`, gdy kontroler typów ustala pochodzenie
przechowywanych referencji. Ograniczenia te dotyczą ścieżki generycznego
opakowania, niezależnie od zapytania o możliwości celu. Zobacz
[implementację dyspozycji funkcji wbudowanych](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Prymitywy bezpośrednie VBC dla konkretnych szerokości {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Rozmiar Int (szerokość wskaźnika platformy) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Każda funkcja wbudowana `atomic_cas_*` zwraca `(T, Bool)` — `(observed_value, succeeded)`:
w przypadku sukcesu `observed == expected` i zapisywana jest wartość `desired`
(`succeeded == true`); w przypadku porażki `observed` to bieżąca wartość
komórki, a komórka pozostaje nietknięta (`succeeded == false`). Stałe
`ORDERING_*` tworzą drabinę siły typu `UInt8` (`Relaxed` = `0` … `SeqCst` = `4`)
konsumowaną przez funkcje wbudowane typowane szerokością; typ sumaryczny
`MemoryOrder` stanowi typowany interfejs nad nimi.

### Stan zgodności — operacje atomowe (częściowy) {#conformance-status-atomic-partial}

Zestaw testów: `core-tests/intrinsics/atomic/`. Jednowątkowe testy zgodności
weryfikują semantykę wartości (wynik operacji read-modify-write oraz zwróconą
poprzednią wartość) dla load/store, `fetch_add`/`sub`/`and`/`or`/`xor`,
`exchange`, compare-and-swap oraz barier w interpreterze. Operacje atomowe load,
store, compare-exchange oraz RMW działają również jednolicie przez granice
wywołań zarówno na wyeksponowanych lokalnych rejestrach skalarnych, jak i na
polach rekordów w ramach Poziomu 0 oraz Poziomu 1, jednocześnie czysto odrzucając
niezgodne nośniki (nagłówki obiektów zarządzanej sterty, niedopasowane szerokości
skalarne, wycofane adresy wyeksponowanych rejestrów, operandy niecałkowitoliczbowe
oraz zapisy przez pożyczenia tylko do odczytu) przed dostępem do pamięci.

**Znane ograniczenia — tylko AOT:** testy operacyjne wykonujące operacje atomowe
poprzez surowy wskaźnik uzyskany z `List.as_mut_ptr()` kończą się niepowodzeniem
w AOT (włącznie ze zwykłym `store` i `load`) ze względu na ścieżkę pamięci
surowego wskaźnika opartą na `List` w AOT, a nie z powodu samych instrukcji
atomowych. Typ `MemoryOrder`, stałe `ORDERING_*` oraz bariery przechodzą na
obu poziomach. Semantyka porządkowania międzywątkowego należy do zestawu testów
współbieżności (poza zakresem niniejszego opisu).

---

## Pamięć {#memory}

```verum
// Blokowe
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Typowane
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // UB przy nakładaniu się obszarów
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // wyciek, bez destruktora (drop)
transmute<S, D>(value: S) -> D                    // reinterpretacja bitów

// Wskaźnikowe
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Wycinki (unsafe)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Surowa inicjalizacja
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Operacje na pojedynczym rejestrze z core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Operacje blokowe unsafe oraz operacje na magazynie listy z core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Funkcje pokrewne: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Konwersja referencji
ptr_to_ref<T>(p: *const T) -> &T                   // UB dla null
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Surowy wycinek na bazie `*const Byte` odczytuje ciągłe bajty, zaczynając od
podanego adresu. Aby zapisywać bajty w miejscu, należy przekazać `*mut Byte` do
`slice_from_raw_parts_mut`. Długość zlicza elementy. Gdy właścicielem jest
`List<Byte>`, należy użyć jej metody `as_slice()` lub `as_mut_slice()`, aby
widok zachował układ pamięci listy.

`list_storage_move` przesuwa `count` gniazd elementów wewnątrz jednej listy
pożyczonej na wyłączność i zwraca `()`. Oba zakresy muszą mieścić się w
pojemności listy i mogą na siebie zachodzić. Operacja pozostawia długość bez
zmian i nie wykonuje klonowania ani wywołań destruktorów elementów. Wywołujący
musi śledzić, które gniazda pozostają zainicjalizowane, oraz dopilnować, aby
każda żywa wartość została zniszczona dokładnie raz. Przeniesienie referencji
między gniazdami zachowuje jej pierwotny czas życia.

Bezpośrednie wywołania `@intrinsic("replace", slot, replacement)` podlegają temu
samemu kontraktowi sprawdzanego zapisu do gniazda co `core.base.memory.replace`:
kontroler typów weryfikuje arność, wymaga referencji do mutowalnego gniazda na
wyłączność, sprawdza typowanie wartości zastępującej, wymusza reguły pożyczeń
wywołań oraz konsumpcji afinicznej, odrzuca ucieczki referencji sprawdzanych,
zachowuje śledzenie pochodzenia starego ładunku na zwracanej wartości oraz
utrzymuje pochodzenie zapisu przechowywanego pożyczenia w gnieździe docelowym.

### Śledzenie inicjalizacji {#tracking-initialization}

Użyj `Maybe<T>`, gdy potrzebujesz sprawdzić, czy gniazdo przechowuje wartość.
`is_some()` sprawdza wariant bez odczytywania surowej pamięci. `replace(value)`
zapisuje `Some(value)` i zwraca poprzednią opcję. `take()` zwraca bieżącą
opcję i pozostawia `None`. Zero jest prawidłowym ładunkiem.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

W `core.intrinsics.memory` niebezpieczne funkcje `uninit<T>()` i `zeroed<T>()`
zwracają bezpośrednio `T` i zachowują zadeklarowany układ pamięci dla `T`
(`InitMemory`) przez instancjację generyczną na obu poziomach wykonania. Przed
odczytem lub zniszczeniem pamięci uzyskanej z `uninit<T>()` należy ją
zainicjalizować. Wyniku z `zeroed<T>()` należy używać jako wartości wyłącznie
wtedy, gdy wzorzec samych zerowych bitów jest poprawny dla typu `T`.

Do ręcznej inicjalizacji `core.base.memory.MaybeUninit<T>` opakowuje pojedynczą
wartość `T` bez znacznika inicjalizacji. Pomyślne zapisy należy śledzić
samodzielnie, włącznie z zapisami przez `as_mut_ptr()`. Wywołania `assume_init()`,
`assume_init_ref()` lub `assume_init_mut()` wolno wykonywać dopiero po
ustaleniu, że gniazdo zawiera poprawną wartość `T`. Surowa referencja nie może
sama w sobie potwierdzić tego faktu.

Metoda `write(value)` tego opakowania nadpisuje gniazdo bez wywoływania
destruktora starego ładunku. Zniszczenie samego opakowania również pomija
destruktor ładunku. Przed ponownym użyciem lub zwolnieniem pamięci należy
przenieść lub zniszczyć każdą żywą wartość dokładnie raz.

### Surowa pamięć i wyrównanie {#raw-memory-and-alignment}

Użyj `ptr_is_aligned<T>`, aby sprawdzić adres względem `T.alignment`. To
sprawdzenie nie odczytuje wartości ani nie ustala, czy adres jest żywy.
Użyj `ptr_read_unaligned<T>` lub `ptr_write_unaligned<T>` dla wartości pod
adresem, który może nie mieć naturalnego wyrównania dla `T`. Wywołujący wymaga
żywego, czytelnego lub zapisywalnego regionu obejmującego całą wartość. Wartość
odczytana z pamięci musi mieć prawidłową reprezentację dla zadeklarowanego typu.
Wywołuj `volatile_copy` oraz `volatile_set` wewnątrz bloku `unsafe`. Licznik
wyrażony jest w elementach. Przekaż konkretną liczbę całkowitą o szerokości 8,
16, 32 lub 64 bitów, `Float32`, `Float64`, `Bool` albo `Char`. Otwarty parametr
typu lub rekord o tym samym rozmiarze nie mogą ustalać typu elementu.

Dla niezerowego licznika należy dostarczyć wyrównane wskaźniki oraz wystarczającą
ilość zapisywalnego miejsca w miejscu docelowym. Kopiowanie wymaga również
zainicjalizowanych, czytelnych elementów źródłowych. Nakładające się zakresy są
dozwolone. Kopiowanie na samego siebie wykonuje każdy odczyt i zapis ulotny
(volatile). Zerowy licznik dopuszcza wskaźniki puste (null). Dostęp ulotny nie
zapewnia atomowości ani synchronizacji.

Surowy zapis przenosi własność swojego argumentu i pomija destruktor poprzedniej
zawartości. Najpierw zwolnij ewentualnego poprzedniego właściciela. Po
odczytaniu wartości afinicznej z powrotem skonsumuj tego właściciela raz i
traktuj stare bajty jako niezainicjalizowane. Rekord z wieloma polami zajmuje
kompletne gniazda wartości Verum. Dla zewnętrznego formatu binarnego (wire
format) odczytuj poszczególne pola skalarne i jawnie uwzględniaj kolejność
bajtów.

---

## Informacje o typach {#type-info}

Używaj własności typów do określania układu pamięci i tożsamości. Zachowują one
dokładne argumenty typu przez wywołania generyczne oraz w zapisanym kodzie
bajtowym.

| Własność | Wynik | Znaczenie |
|----------|--------|---------|
| `T.size` | `Int` | Zadeklarowany rozmiar w pamięci w bajtach |
| `T.alignment` | `Int` | Wymagane wyrównanie w pamięci |
| `T.stride` | `Int` | Wyrównany krok elementu tablicy (stride) |
| `T.bits` | `Int` | Zadeklarowany rozmiar w pamięci w bitach |
| `T.id` | `UInt64` | Sprawdzona tożsamość w obrębie jednego zlinkowanego programu |
| `T.name` | `Text` | Nazwa diagnostyczna pełnego typu |

Rozmiary pochodzą z rozwiązanej deklaracji, włącznie z aliasami i argumentami
generycznymi. Sama pisownia typu nie wyznacza jego układu. Brakujące metadane
układu stanowią błąd; nie powodują przyjęcia domyślnego rozmiaru słowa maszynowego.

`T.id` identyfikuje pełny rozwiązany typ w obrębie jednego zlinkowanego
programu. Aliasy współdzielą tożsamość ze swoimi typami docelowymi; deklaracje
nominalne oraz argumenty generyczne pozostają rozróżnialne. Implementacja
sprawdza pełny klucz przed zaakceptowaniem zwięzłego identyfikatora. Brakujące
świadectwa lub kolizja powodują błąd. Liczby te nie są trwałymi
identyfikatorami schematów ani identyfikatorami między kolejnymi budowaniami.
Zobacz [własności typów](/pl/docs/language/type-properties#names-and-identifiers).

`T.name` rozwiązuje aliasy oraz uwzględnia nominalnych właścicieli i argumenty
generyczne. Jest to tekst diagnostyczny, a nie unikalny klucz ani upoważnienie
do rzutowania wartości. Typy wywoływalne, których pełny kontrakt obliczeniowy
jest niedostępny dla VBC, oraz nierozwiązane projekcje są odrzucane zamiast
otrzymywać wymazaną nazwę.

`core.intrinsics.type_info` eksportuje dwa dodatkowe zapytania:

- `needs_drop<T>() -> Bool` raportuje, czy rzeczywisty plan destrukcji należący
  do deklaracji wykonuje czyszczenie. Brakujące świadectwa pól lub destruktora
  stanowią błąd. Posiadany rekord wymaga czyszczenia nawet wtedy, gdy jego pola
  są skalarne.
- `min_align() -> USize` pobiera minimalne wyrównanie prymitywne z
  zadeklarowanego układu bajtowego.


---

## Konwersje {#conversion}

```verum
// Liczba całkowita ↔ zmiennoprzecinkowa
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Precyzja
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Reinterpretacja na poziomie bitów
unsafe fn bitcast<S, D>(x: S) -> D   // skalary numeryczne o równej szerokości

// Układy bajtów
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Warianty o konkretnej szerokości: wejście/wyjście Int, z tablicami 2, 4 lub 8 bajtów
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Kolejność bajtów (endianness)
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Funkcje pomocnicze
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Użyj `bitcast` wewnątrz bloku `unsafe`, aby zreinterpretować bity liczby
całkowitej lub zmiennoprzecinkowej IEEE. Oba argumenty typu muszą rozwiązywać
się do skalarów numerycznych o równej szerokości bitowej. Referencja, rekord lub
uchwyt nie mogą służyć jako skalar numeryczny tylko dlatego, że ich pamięć ma
ten sam rozmiar.

Dla stałych par IEEE użyj `f32_to_bits`, `f32_from_bits`, `f64_to_bits` oraz
`f64_from_bits`. Interpreter odrzuca wzorce NaN formatu binary64, które
kolidowałyby z jego znacznikami wartości. Na celach little-endian `to_le` i
`from_le` zachowują kolejność bajtów, natomiast `to_be` i `from_be` ją odwracają.

### Stan zgodności — konwersje (częściowy) {#conformance-status-conversion-partial}

Zestaw testów: `core-tests/intrinsics/conversion/`.

Obsługa konwersji bajtowych zależy od wybranej deklaracji numerycznej oraz
backendu wykonania. Deklaracje w
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
określają kształty wyników; wybrany producent decyduje również o ich
rozmieszczeniu w pamięci.

### Ograniczenia konwersji bajtowych {#byte-conversion-limitations}

Zwykłe sprawdzenia interpretera na macOS arm64 weryfikują każdy bajt wyjściowy
dla następujących form:

| Wywołanie i powiązanie wyniku | Interpreter |
|---|---|
| `UInt64.to_be_bytes()`, wywnioskowany typ wyniku | Oczekiwane bajty przechodzą, włącznie z indeksowanymi odczytami w pętli. |
| `UInt64.to_be_bytes()` lub `UInt64.to_le_bytes()`, jawny wynik `[Byte; 8]` | Oczekiwane bajty przechodzą. |
| Typowany literał `[Byte; 8]` | Oczekiwane bajty przechodzą. |
| `UInt16.to_be_bytes()` z `[Byte; 2]`, lub `UInt32.to_be_bytes()` z `[Byte; 4]` | Oczekiwane bajty przechodzą. |

Walidacja AOT pozostaje oddzielna. Ukierunkowane testy kontrolne LLVM/JIT
obejmują wybrane ciała numeryczne oraz przechowywanie wyników wywołań
zwracających tablice, ale nie potwierdzają pełnych programów AOT, konwersji
odwrotnych ani dowolnego użycia na granicach funkcji. Natywni konsumenci z
nieudowodnionym rozmieszczeniem w pamięci zachowują
[udokumentowane odmowy kompilacji](/pl/docs/architecture/codegen#storage-of-array-call-results).

Tablice bajtów o stałym rozmiarze nie mają jednego uniwersalnego układu w
pamięci. Wybrane funkcje o identycznych sygnaturach tablicowych mogą zwracać
wartości spakowane lub oparte na liście. Powiązanie wyniku z `[Byte; N]` samo w
sobie nie kopiuje go do ciągłego bufora bajtów. Ani zadeklarowany typ zwracany,
ani przechodzący test elementowy nie ustanawiają bezpiecznego surowego wskaźnika
bajtowego dla FFI. Postępuj zgodnie z
[kontraktem bufora bajtów](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
dla faktycznego producenta i konsumenta na docelowym backendzie.

[`Sha256.digest`](/pl/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
zwraca również oczekiwany skrót dla znanego wejścia testowego w zwykłym
interpreterze, włącznie z wewnętrzną konwersją długości big-endian. Inne
funkcje skrótu oraz natywne obliczanie skrótów wymagają własnej walidacji.

Reinterpretacja bitów Float32 ma osobne ograniczenie w AOT:
`f32_to_bits` oraz `f32_from_bits` mogą zwracać `0` zamiast oczekiwanego
wzorca bitowego.

---

## Sterowanie {#control}

```verum
trap() -> !                         // przerwanie — "nie powinno się wykonać"
unsafe fn unreachable() -> !         // wskazówka UB
debugtrap()                          // punkt przerwania (breakpoint)
nop()                                 // wypełniacz bez operacji (no-op)
unsafe fn assume(cond: Bool)          // wskazówka dla optymalizatora
likely(cond: Bool) -> Bool            // wskazówka predykcji rozgałęzień
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // natychmiastowe; bez odwijania stosu
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // RNG systemu operacyjnego
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` uruchamia synchroniczne wywołanie zwrotne
i zwraca jego wartość w `Result.Ok`. Jeśli przechwyci panikę, błędem jest
`IntrinsicPanicInfo`. Wywołaj `message()`, aby pożyczyć jej tekst, oraz
`location()`, aby uzyskać opcjonalne pożyczone `IntrinsicSourceLocation`.
Odczytaj miejsce za pomocą `file()`, `line()`, `column()` i `offset()`.
Wejście `panic_impl` dostarcza plik, wiersz i kolumnę oraz zapisuje zerowe
przesunięcie. [Testy ładunku paniki](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Stan zgodności — sterowanie (niezweryfikowany) {#conformance-status-control-value-surface-both-tiers}

Zestaw testów: `core-tests/intrinsics/control/` (`verum test --interp` oraz `--aot`).

Funkcje wbudowane **wskazówek rozgałęzień** są semantycznie przezroczyste —
kierują optymalizatorem, zwracając jednocześnie swój główny operand bez zmian:
`likely(c)` / `unlikely(c)` zwracają `c`, a `expect<T>(v, hint)` zwraca `v`
(wskazówka ma charakter wyłącznie doradczy).

`likely`, `unlikely` i `expect` są obniżane przez zarejestrowaną funkcję
wbudowaną `expect`, która zwraca swój pierwszy argument bez zmian i traktuje
operand wskazówki jako doradczy na obu poziomach wykonania.

Pokryte operacje obejmują tożsamość wskazówek rozgałęzień (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈
`[0.0, 1.0)`, `random_u64()` oraz wskazówki osadzone w przepływie sterowania.

**Znane ograniczenie:** generyczne `expect<T>` może zwracać opakowaną (boxed)
reprezentację wartości, której użycie arytmetyczne (`acc + expect(i * i, 0)`)
daje niepoprawny wynik; niegeneryczne wskazówki `likely` i `unlikely` są wolne
od tego problemu.

Testy ładunku paniki obejmują normalne zakończenie wywołania zwrotnego oraz
odzyskiwanie zlokalizowanej paniki w interpreterze, włącznie z wykonaniem z
zserializowanego kodu bajtowego. Pokrycie dla operacji rozbieżnych oraz
wstępnego pobierania (prefetch) pozostaje częściowe.

---

## Platforma {#platform}

Stałe docelowe i trybu budowania wykorzystują wybraną konfigurację kompilacji.
`is_debug()` podąża za jej flagą asercji debugowych; `is_release()` jest jej
dopełnieniem. Zapytania te opisują platformę docelową, a nie maszynę
uruchamiającą kompilator.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // zwięzłe kodowanie, zobacz platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // instrukcja pause / yield
```

Na architekturze x86_64 funkcja `rdtscp()` odczytuje jednocześnie licznik
znacznika czasu oraz `IA32_TSC_AUX`. System operacyjny wybiera wartość
pomocniczą. Może ona mieć inne znaczenie niż identyfikator procesora. Wykonanie
wymaga uprawnień do użycia CPUID i odczytu licznika oraz kończy się błędem na
CPU bez instrukcji RDTSCP. Operacja ta nie zapewnia pełnej bariery pamięci ani
synchronizacji między rdzeniami.

`target_has_atomic<T>()` raportuje wsparcie pamięci atomowej dla
zadeklarowanego typu całkowitoliczbowego, logicznego lub wskaźnikowego, włącznie
z aliasami. Łączy limit szerokości atomowej wybranego backendu z szerokościami
zaimplementowanymi w VBC. Równy rozmiar nie czyni rekordu atomowym;
nierozwiązane argumenty typów są odrzucane. Generyczny kod bajtowy zachowuje
świadectwo typu i ewaluuje je względem celu wykonania.

`target_has_feature(feature: Text)` sprawdza katalog cech wybranego CPU po
dokładnej nazwie. Wyłączone oraz nieznane nazwy zwracają `false`; niedostępne
metadane celu są błędem. Opcje CPU i cech rządzą zarówno zapytaniami, jak i
generacją kodu natywnego. Nieprawidłowe nazwy CPU oraz przełączniki cech są
odrzucane.

Wsparcie pamięci atomowej podąża za modelem wykonania celu; nie obiecuje
wielowątkowości z pamięcią współdzieloną. Na przykład WebAssembly może wspierać
operacje pamięci atomowej w swoim jednowątkowym modelu bez cechy CPU `atomics`.
Użyj zapytania o cechę, gdy to rozróżnienie ma znaczenie. Funkcje te nie
rozszerzają obsługiwanych predykatów `@cfg`. Samodzielne osadzenia VBC muszą
jawnie dostarczyć możliwości celu; brakujące możliwości nigdy nie stają się
zgadywaną odpowiedzią.

---

## SIMD {#simd}

Prymitywy na poziomie linii wektora (`core/intrinsics/simd.vr`). API wyższego
poziomu znajduje się w [`simd`](/pl/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Redukcje poziome
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Arytmetyka element po elemencie
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Porównania i wybór z maską
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Operacje bitowe i przesunięcia
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tensory {#tensor}

Obliczenia tensorowe w czasie wykonania na **nieprzezroczystych uchwytach** (`Int`
na powierzchni API). Stanowią zaplecze dla `math.tensor` i stosu
automatycznego różniczkowania. Interpreter wykonuje jądra CPU
(`crates/verum_vbc/src/interpreter/tensor.rs`; włącznie z SVD/QR/eig/einsum/conv2d);
Poziom 1 obniża się bezpośrednio do LLVM IR bez warstw pośrednich C/C++.

**Kontrakt transmisji i kodowanie podkodów operacji.** Każda funkcja wbudowana
tensorowa emituje `Opcode::TensorExtended` (`0xFC`) z operandami
`[dst][mode?][arg-registers…]` — wszystkie wartości docierają w rejestrach,
nigdy jako bezpośrednie stałe wbudowane w instrukcję (inline immediates), a
strumień instrukcji przesuwa koperta bajtów operandów (nie odczyty gałęzi).
Jest to jedyne źródło prawdy współdzielone przez emiter, gałęzie interpretera
oraz obniżenie AOT. W ramach `TensorSubOpcode`:

- `TensorSubOpcode::BatchNorm` ma przypisany podkod **`0xB9`**.
- Bajt podkodu **`0xFF`** jest na stałe zarezerwowany jako
  `TENSOR_EXT_ESCAPE_SUB_OP` dla rozszerzonych kopert ucieczki `TensorExtSubOpcode`
  (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` na stałe zwraca `None`, dzięki czemu
  operandy `BatchNorm` nie mogą kolidować z kopertami ucieczki.

### Typy elementów (`DTYPE_*` stałe) {#element-dtypes-dtype-constants}

Przekazuj je do `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — odzwierciedlają one bajtowe kodowanie `DType` w czasie wykonania:

| Stała | Id | | Stała | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Odczyty (`tensor_get_scalar → Float`) oraz zapisy (`tensor_set_scalar`,
wypełnienia, kopie `from_slice`) wykonują **konwersję dtype** w obie strony,
włącznie z tensorami F32 oraz całkowitoliczbowymi. Natywna alokacja tensora,
inicjalizacja wycinkiem oraz dealokacja (`verum_tensor_free`) obliczają rozmiary
bajtowe bufora bazowego na podstawie zapisanego pola `u8` `dtype` w nagłówku
tensora (`16` bajtów na element dla `DTYPE_COMPLEX128`, `8` bajtów na element
dla skalarnych typów danych), dzięki czemu szerokości alokacji i dealokacji
zawsze się zgadzają.

### Tabele kodów operacji {#op-code-tables}

| operacja `tensor_unop` | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (tensor typu Bool).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 redukuje całość).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

Wartości bajtowe są zdefiniowane przez `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` oraz `CompareOp` w definicjach instrukcji VBC.

### Interfejs według grup {#surface-by-group}

```verum
// Tworzenie                       // Fabryki
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Kształt                         // Indeksowanie
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // List uchwytów
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // List uchwytów
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Element po elemencie            // Algebra liniowa
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Redukcje                        // Normalizacja
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // na linię
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // stabilne LSE
tensor_argmax(t, axis)  // → TENSOR indeksów I64 (axis<0 ⇒ płaski globalny)
tensor_topk(t, k, axis) // → tensor WARTOŚCI, posortowany malejąco
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Sploty (dopełnienie valid, krok 1)
tensor_conv(input, kernel)     // operandy 1-D automatycznie opakowane do NCHW
tensor_conv2d(input, kernel)   // wejście NCHW, jądro OIHW

// Zaawansowane
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Kontrakty pojedynczego wyjścia {#single-output-contracts}

Warstwa `.vr` zwraca JEDEN uchwyt, dlatego każdy rozkład zwraca swój
udokumentowany **czynnik główny**: `tensor_qr → Q`,
`tensor_svd → wartości osobliwe`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → wartości własne`, `tensor_topk → wartości`,
`tensor_split → uchwyt` (zwracający uchwyt do listy podziału). Krotki zwracające wiele czynników
nie są udostępniane na tym surowym poziomie uchwytów; gdy potrzebne są wszystkie
czynniki, należy użyć rozkładów z `core.math.linalg`.

### Kontrakt poziomów wykonania {#tier-contract}

* **Interpreter (Poziom 0)** — pełny interfejs, jądra CPU;
  zgodność: `core-tests/intrinsics/tensor`.
* **AOT (Poziom 1)** — grupa podstawowa (`new`/`fill`/`from_slice`/
  dostęp do elementów/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) obniża się do natywnych ciał IR; każda inna
  operacja obniża się do pułapki w czasie wykonania podającej nazwę
  nieobsługiwanej operacji zamiast do niezdefiniowanego symbolu `extern`, dzięki
  czemu nieobsługiwana operacja zawodzi w miejscu wywołania, a nie na etapie
  linkowania. Redukcja uwzględniająca oś oraz softmax należą do operacji bez
  obniżenia na Poziomie 1.

### Znane ograniczenia {#open-defects}

| Ograniczenie | Co to oznacza w praktyce |
|---|---|
| Rozgłaszanie (broadcasting) nie zwraca nic dla kafelka wiersza względem macierzy | Rozwiń operand jawnie przed operacją. |
| `det` i `trace` odpowiadają przez niewłaściwy kanał wartości | Ich wyniki nie nadają się do użycia; zamiast nich obliczaj je z faktoryzacji. |
| Redukcja i softmax ignorują `axis` przy kompilacji wyprzedzającej (AOT) | Redukują po wszystkich elementach. W interpreterze argument `axis` jest respektowany. |
| Tensory nie mają automatycznego odzyskiwania pamięci ani formatowania `Display` | Natywne tensory przechowują wewnętrzne metadane nagłówka `dtype`/kształtu na potrzeby alokacji oraz `verum_tensor_free`, ale tensory nie są automatycznie zwalniane w długich pętlach i w f-stringach wypisują się jako surowe uchwyty. |
| Dostęp do elementów ignoruje kroki (strides) widoku | Odczytuj przez tensor bazowy zamiast przez widok. |

---

## GPU {#gpu}

Niskopoziomowe funkcje wbudowane orkiestracji (`core/intrinsics/gpu.vr`) używane przez `math.gpu` oraz `@kernel`. Każda funkcja w tej surowej warstwie jest niegeneryczna i wymienia nieprzezroczyste uchwyty/kody statusu typu `Int`:

```verum
// Zarządzanie urządzeniem
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Alokacja
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Transfery
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Strumienie i zdarzenia
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Uruchamianie jąder (6 arg.: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// API grafów (przechwytywanie + odtwarzanie)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Wyliczanie urządzeń
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Profilowanie
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Środowisko uruchomieniowe {#runtime}

Funkcje wbudowane warstwy uruchomieniowej w `core/intrinsics/runtime/` stanowiące zaplecze aktywnych funkcji środowiska uruchomieniowego. Zobacz
[`runtime`](/pl/docs/stdlib/runtime), aby poznać skonfigurowane warianty.

### Async (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Ten moduł deklaruje surowe ABI środowiska uruchomieniowego. Jego
nieprzezroczyste uchwyty nie implementują protokołu `Future`, a sama deklaracja
nie ustanawia wsparcia backendu.

Typowaną funkcją jednorazowego odpytywania (polling) jest
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Wywołuje ona wybraną implementację `Future.poll` jeden raz z przekazanym przez
wywołującego `&mut Context`, zwracając `Some(value)` dla `Poll.Ready(value)`
oraz `None` dla `Poll.Pending`. Oczekująca wartość future może sklonować
dostarczony waker w celu późniejszego powiadomienia, a gotowa wartość zachowuje
każdy czas życia referencji dostarczony przez future lub kontekst. Nie napędza
ona egzekutora.

Surowe operacje `@intrinsic("future_poll_sync")` oraz
`@intrinsic("exec_with_recovery")` nie mają implementacji. Wywołania tych
deklaracji są odrzucane przez VM; obniżenie AOT odrzuca osiągalne
nieobsługiwane deklaracje. Z tych surowych operacji nie wolno wnioskować ani o
wyniku oczekującym, ani o pomyślnym odzyskaniu po błędzie. Do odpytywania
należy używać typowanego interfejsu Future; API odzyskiwania wymagają własnej
implementacji i walidacji.

Pozostałe surowe deklaracje reeksportowane z `core.intrinsics` obejmują
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation` oraz `supervisor_set_parent`,
wraz z `RecoveryError` (reeksportowanym z `RawRecoveryError`) i nieprzezroczystymi
opakowaniami uchwytów `RawJoinHandleOpaque`, `RawExecutorHandle`, `RawFutureHandle`,
`RawSupervisorHandleOpaque`, `RawChildSpecOpaque`, `RawExecutionEnvOpaque`,
`RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`, `RawIODriverHandle`,
`RawMiddlewareChainOpaque` i `RawSingleThreadExecutorOpaque`. Zobacz
[async](/pl/docs/stdlib/async) oraz [runtime](/pl/docs/stdlib/runtime), aby
poznać typowane API i ich ograniczenia.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Wywołania systemowe (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Czas (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` odpytuje hosta wykonania w czasie działania. Obniżenie AOT
dostarcza implementację dla systemów Linux oraz macOS; nieobsługiwane cele są
odrzucane. Błąd zapytania do systemu operacyjnego jest raportowany jako błąd, a
nie jako sfabrykowana liczba procesorów.

### Surowa pamięć (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Operacje pamięciowe na surowych adresach (wskaźniki `Int`) — warstwa o
ziarnistości bajtowej pod typowanymi wskaźnikami z `core/intrinsics/memory.vr`.
Adresy są zwykłymi liczbami całkowitymi (uzyskanymi z `cbgr_allocate` lub FFI);
wszystkie przesunięcia podawane są w bajtach.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // obszary nienakładające się (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // bezpieczne przy nakładaniu się (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // wypełnia wartością value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // opakowanie nad memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // do pierwszego bajtu NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Przyrostek `_addr` w `memcpy_addr`, `memmove_addr`, `memset_addr` oraz
`memcmp_addr` odróżnia te funkcje operujące na adresach `Int` od deklaracji
`memcpy`, `memmove`, `memset` i `memcmp` na typowanych wskaźnikach z
`core.intrinsics.memory`.

### Wywołania systemowe OS (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

Scentralizowane funkcje wbudowane na granicy jądra systemu stanowiące zaplecze
dla `core.sys`, `core.io`, `core.net` i `core.base.panic`. Deklaracje zachowują
konwencję nazewniczą `__*_raw`; Poziom 0 rozsyła wywołania przez procedury
środowiska uruchomieniowego VBC, podczas gdy Poziom 1 emituje LLVM IR zgodnie
z potrójnym identyfikatorem celu (`syscall`/`svc #0` na Linuksie, `libSystem`
na macOS, `kernel32`/`ntdll` na Windows).

| Grupa | Funkcje |
|---|---|
| **Wejście/wyjście plikowe** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **Wejście/wyjście reaktora z limitem czasu** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (status: `>0` postęp, `0` puste/brak, `-1` EOF, `-2` przekroczenie czasu, `-3` błąd reaktora, `-4` błąd I/O) |
| **Czas i surowa alokacja** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Procesy i środowisko** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Kontekst, defer i synchronizacja** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr i zakończenie** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### Silnik I/O i gniazda (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

Niskopoziomowy multiplekser gotowości i funkcje wbudowane opcji gniazd stanowiące
zaplecze dla `core.io.engine` (`epoll` na Linuksie, `kqueue` na macOS, IOCP +
WinSock na Windows):

```verum
// Multiplekser gotowości
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Opcje gniazd
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// Asynchroniczne I/O gniazd obsługiwane przez silnik
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Osadzone skryptowanie (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Wiązania interpretera VBC między hostem a skryptem leżące poniżej ergonomicznego
API [`core.script`](/pl/docs/stdlib/script). Kod aplikacji powinien preferować
`core.script`; z tych funkcji wbudowanych należy korzystać wyłącznie podczas
budowania własnych wiązań hosta. Kompilacja źródeł wymaga zainstalowanego
zaczepienia kompilatora (dostępnego w CLI i REPL); pozbawione go binaria AOT
zgłaszają rodzaj błędu `4` (`compiler-unavailable`).

| Grupa | Typy / Funkcje |
|---|---|
| **Nieprzezroczyste uchwyty** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Silnik i piaskownica** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Ewaluacja i sesje zlinkowane** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` brak, `1` kompilacja, `2` wykonanie, `3` brak punktu wejścia, `4` brak kompilatora, `5` wewnętrzny) |
| **Inspekcja wyniku** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` nieprzezroczysty), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Marshaling kolekcji** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Zmienne globalne i wywołania zwrotne** | Po stronie hosta: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. Po stronie skryptu: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Współdzielone światy** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Synchronizacja (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Surowe prymitywy WaitGroup:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Walidacja — bez wywoływania pułapki (zwraca werdykt; pułapki w stylu ChkRef
// to sprawdzenia w miejscu dereferencji, a nie to API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Publiczny pomost alokacji — API wskaźników użytkownika nad 32-bajtowym
// modelem AllocationHeader (size@0, align@4, generation@8, epoch@12,
// flags@20). Oba poziomy współdzielą ten układ: AOT poprzez środowisko
// verum_cbgr_*, a interpreter poprzez identyczną bitowo implementację.
// Wyrównanie jest respektowane do 32 (potęga dwójki); 0 = porażka.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // brak operacji dla 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // zachowuje min(old,new)

// Dodatkowe prymitywy cyklu życia i kontroli w czasie wykonania:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Tekst (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

Kopia jest właścicielem swoich bajtów UTF-8 i zachowuje osadzone bajty NUL.
Długość zlicza bajty. Obie operacje akceptują pożyczony tekst, włącznie z
wartościami utworzonymi w czasie wykonania.

| Operacja | Wynik |
| --- | --- |
| `text_capacity(&Text)` | Użyteczna pojemność pamięci w bajtach |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Surowy widok bajtowy oraz funkcje pomocnicze cyklu życia własnościowej pamięci |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` i `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | Posiadany `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` oraz `(Char, Int)` dla wycinka bajtów |
| `char_encode_utf8(ch, buf)` | Liczba bajtów UTF-8 zapisanych do mutowalnego wycinka bajtów |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Predykaty klasyfikacji znaków Unicode (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Mapowanie wielkości liter, ucieczka znaków dla debugowania i wyszukiwanie kategorii ogólnej Unicode |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Haki środowiska uruchomieniowego dla paniki z komunikatem tekstowym oraz asercji debugowych |


### Poziom wykonania (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // true w interpreterze VBC (Poziom 0); false w AOT
get_tier() -> UInt8             // 0 = interpreter VBC, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // wskazówka promocji poziomu
```

`get_tier()` raportuje poziom wykonania VBC/AOT (`0` dla interpretera VBC,
`3` dla LLVM AOT); Verum kompiluje do interpretera VBC lub natywnego AOT bez
kompilatora JIT. Poziomy bezpieczeństwa referencji CBGR (`ExecutionTier`) są
odrębnym typem zdefiniowanym w `core.runtime.env`.

---

## Niskopoziomowe (Ring 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel` znajduje się w **Ring 1 (`platform`)** zamiast w
Ring 0, ponieważ wykrywanie sprzętu współdziała z `core.sys` (na przykład
`lowlevel.aarch64` odczytuje `core.sys.linux.auxv`). Specyficzne dla
architektury funkcje wbudowane w `x86_64`, `aarch64` oraz `kernel` są oznaczone
`@llvm_only` i nie są dostępne w interpreterze VBC; ulotne prymitywy rejestrów
w `lowlevel.mmio` są obsługiwane na obu poziomach.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Element | Sygnatura / Typ | Opis |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Przenośna migawka możliwości docelowego CPU. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Maksymalna szerokość rejestru SIMD celu w bitach. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Preferowana szerokość rejestru SIMD celu w bitach. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Ulotne (volatile) dostępy do rejestrów I/O odwzorowanych w pamięci oraz bariery
pamięci, współdzielone między sterownikami bare-metal (`core.sys.mmio`) a
niskopoziomową synchronizacją. Zarówno interpreter, jak i natywne AOT emitują
dostępy ulotne o szerokości rejestru (wskaźniki muszą adresować żywą, naturalnie
wyrównaną pamięć).

```verum
// Ulotne odczyty i zapisy rejestrów
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Bariery pamięci (BarrierKind jest reeksportowane przez core.sys.mmio)
public type BarrierKind is
    | Compiler    // Zapobiega wyłącznie zmianie kolejności przez kompilator
    | Acquire     // Bariera odczytu
    | Release     // Bariera zapisu
    | AcqRel      // Acquire + release
    | SeqCst;     // Pełna spójność sekwencyjna

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Bariera synchronizacji danych

@intrinsic("isb")
public fn isb();   // Bariera synchronizacji instrukcji
```

Na celach hostowanych (interpreter i AOT) `barrier(kind)` jest obecnie pustym
opakowaniem (no-op), podczas gdy `volatile_load_acquire` /
`volatile_store_release` oraz atomowe funkcje wbudowane niosą jawną semantykę
porządkowania; kompilacje jądra i systemów wbudowanych łączą `volatile_*` z
`dsb()` oraz `isb()`.


### `lowlevel/x86_64.vr` (tylko x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Manipulacja bitami
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Kryptograficzne
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Uprzywilejowane i sterowanie jądrem
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Pomiar czasu / serializacja
rdtsc / rdtscp / mfence / lfence / sfence / pause

// Porty I/O
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (tylko aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Każde pole możliwości ma przedrostek `has_`, włącznie z polami
// skróconymi tutaj wcześniej; `sve_width` jest jedynym polem typu UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // przenośny alias
cpu_features() -> Aarch64CpuFeatures

// NEON zmiennoprzecinkowe
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON całkowitoliczbowe
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Iloczyn skalarny (akumulujący: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Kryptograficzne
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Operacje atomowe LSE
ldadd_i64 / swp_i64 / cas_i64

// Rejestry systemowe i wyjątki
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Bariery pamięci
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Pamięć podręczna i TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Wskazówki
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Punkty wejścia uruchomienia
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Prologi/epilogi przerwań oraz sterowanie przerwaniami
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Odsyłacze {#cross-references}

- **[simd](/pl/docs/stdlib/simd)** — wysokopoziomowe opakowania wokół funkcji wbudowanych SIMD.
- **[math](/pl/docs/stdlib/math)** — warstwy libm, tensorowe i GPU zbudowane na tych funkcjach wbudowanych.
- **[mem](/pl/docs/stdlib/mem)** — CBGR wykorzystuje atomowe i pamięciowe funkcje wbudowane.
- **[sys](/pl/docs/stdlib/sys)** — funkcje wbudowane wywołań systemowych napędzają operacje platformowe.
- **[Język → atrybuty](/pl/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
