---
sidebar_position: 1
title: math
description: "Warstwowy stos matematyczny — libm, algebra liniowa, analiza numeryczna, tensory, autodiff, sieci neuronowe, SSM, agenty i matematyka czysta."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą dla core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), podczas gdy poddrzewa obliczeń naukowych (w tym advanced, autodiff, checked, complex, internal, tensor), sieci neuronowych/SSM/agentów, matematyki czystej i ∞-toposów (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) oraz fundamentów teoretycznych (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) mają częściowe pokrycie w interpreterze; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/pl/docs/stdlib/math"
---

# `core.math` — Matematyka {#core-math-mathematics}

`core.math` to warstwowa biblioteka matematyczna języka Verum: 10-warstwowy stos
obliczeń naukowych wraz z rozbudowaną gałęzią matematyki czystej, ∞-toposów
oraz pakietów podstawowych. Nie zależy od `libm` — każda procedura skalarna,
transcendentalna i algebry liniowej jest zaimplementowana w języku Verum na
bazie instrukcji wbudowanych procesora.

- **Warstwy pierścieni** (`core/rings.toml`):
  - **Ring 2 (`data`)**: główny stos matematyczny (`core.math` oraz
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: podmoduły łączące warstwę uruchomieniową i wektorową
    (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: katalogi aksjomatów zewnętrznych frameworków oraz
    samorozpoznanie (`core.math.frameworks`, `core.math.foundations`).
- **Ścieżki importu (`mount`):** `core.math` reeksportuje powszechnie używane
  elementy z warstw 0–7; można też importować poszczególne podmoduły bezpośrednio
  (takie jak `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott` lub `core.math.frameworks`).
- **Kiedy wybrać `core.math` a kiedy alternatywy:** użyj `core.math.simple`
  dla wygodnych funkcji pomocniczych tensorów i treningu, `core.math.advanced`
  dla jawnego kafelkowania, buforów i własnych jąder CPU, `core.simd` dla
  surowych przenośnych linii SIMD oraz `core.random` dla skalarnych generatorów
  pseudolosowych lub kryptograficznie bezpiecznej generacji losowej.

## Wybór domeny `core.math` {#choosing-a-math-domain}

| Zastosowanie | Zacznij od | Pierścień | Typowe punkty wejścia |
|---|---|---|---|
| Matematyka skalarna, arytmetyka całkowitoliczbowa, wielkie liczby, wektory bitowe | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, dzielenie euklidesowe / z zaokrągleniem w dół / w górę |
| Wektory, macierze, rozkłady, analiza numeryczna | `linalg`, `calculus`, `complex` | Ring 2 | Operacje macierzowe, transpozycja, całkowanie/różniczkowanie numeryczne |
| Tensory, automatyczne różniczkowanie, sieci neuronowe, SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, autodiff w przód/wstecz, warstwy |
| Operacje kolektywne rozproszone i wektorowy PRNG | `distributed`, `random_vec` | Ring 3 | Metadane kolektywne, podzielny generator wektorowy RNG |
| Matematyka czysta, HoTT/kubiczna, ∞-toposy i aksjomaty frameworków | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | Ścieżki, fibracje, teorie epistemiczne, OWL 2 FS |

## Szybki start {#quick-start}

Zaimportuj bezpośrednio wybrany podmoduł — tutaj `core.math.integers` do dzielenia euklidesowego / z zaokrągleniem w dół oraz operacji teorii liczb:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Status modułów {#module-status}

Każdy zaudytowany moduł `core.math.*` śledzi zgodność w `core-tests/math/`
zgodnie ze [wspólną konwencją statusów](./status-convention.md#status-keywords):

| Moduł | Status | Zestaw testów zgodności |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — warianty `DivMode`, dzielenie euklidesowe / z zaokrągleniem w dół / w górę, NWD/NWW (GCD/LCM) oraz arytmetyka modularna |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — konstrukcja `RandomKey` oraz operacje na podzielnych kluczach PRNG |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` oraz prymitywy stanu agenta |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — arytmetyka bez znaku o dowolnej precyzji `BigUint` |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — konstruktory i operacje wektorów bitowych o stałej szerokości |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — transpozycja macierzy oraz interfejs danych algebry liniowej |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — interfejs `OttType` obserwacyjnej teorii typów |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — warianty i znaczniki `Stratum` stratyfikacji MSFS |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — wycinki bajtów, nośniki całkowitoliczbowe, własność pamięci, rzutowania, widoki z krokiem (strided) oraz granice w interpreterze i AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — porównania bit-po-bicie dla `exp`, `exp2`, `expm1`, `ln` oraz `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — podzbiór automatycznego różniczkowania w przód i wstecz |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — typy komunikacji kolektywnej i metadane |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — ekstrema ze znakiem, remisy oraz moduły liczb w interpreterze i AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` oraz operacje ze sprawdzaniem przepełnienia i nasyceniem dla `Int64` |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — kategorie skończone, obiekty, morfizmy oraz wyszukiwanie złożenia |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — nośniki różniczkowalne, deskryptory GPU, protokół neuronowy `Module`, prymitywy RAG/guardrails/SSM oraz wektorowy PRNG |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Zestawy matematyki czystej, ∞-toposów i teorii kategorii w [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) obejmujące struktury algebraiczne/topologiczne/analityczne, ścieżki HoTT/kubiczne, modalności kohezyjne, rozszerzenia Kana, splot Daya, macierze gęstości logiki kwantowej, protokoły symplicjalne/modelowe/∞-kategorii/∞-toposów, sigma-algebry Giry'ego, syntetyczną geometrię różniczkową oraz świadki nośników epistemicznych/Diakrisis/MSFS |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Zestawy nośników aksjomatów frameworków w [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) obejmujące klasyfikację katastrof, znaczniki epistemiczne, typy/liczności OWL 2 FS, unikalność kanonicznego rejestru frameworków oraz protokoły świadków kategorycznych/geometrycznych |

## Przegląd warstw {#layer-overview}

Płaskie podmoduły w `core/math/` są pojedynczymi plikami `.vr` (bez końcowego
`/`); jedynie `frameworks/`, `foundations/`, `rich_s/` oraz `s_definable/` to
podkatalogi.

```text
Warstwa 9  Agenty, mechanizmy ochronne i RAG    agent  guardrails  rag
Warstwa 8  Modele przestrzeni stanów i rozpr.   ssm  distributed (Ring 3)
Warstwa 7  Sieci neuronowe                      nn
Warstwa 6  Automatyczne różniczkowanie          differentiable  autodiff
Warstwa 5  GPU / akcelerator                    gpu
Warstwa 4  System tensorów                      tensor
Warstwa 3  Analiza numeryczna i wekt. losowość  calculus  random_vec (Ring 3)  (skalarny PRNG: core.random.deterministic)
Warstwa 2  Algebra liniowa (w stylu BLAS)       linalg
Warstwa 1  Matematyka skalarna                  constants  elementary  hyperbolic  special
Warstwa 0  Podstawy                             ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Matematyka czysta:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**Podstawy ∞-toposów:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Pakiety podstawowe i ramowe:** podkatalogi `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, a także moduły najwyższego poziomu
Diakrisis i MSFS (`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Inne:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Warstwa 0 — Podstawy {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Funkcje dekompozycji zwracają rekordy z trzema publicznymi polami. `sign`
ma wartość `true` dla ujemnego bitu znaku. `exponent` to pole wykładnika
ze znakiem przesuniętym (bez znaku). `mantissa` zawiera zapisane bity części ułamkowej. Odpowiadająca funkcja kompozycji przyjmuje typ rekordowy pokazany poniżej.

| Format | Dekompozycja | Rekord | Kompozycja |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` oraz `classify_f32` rozróżniają wartości zerowe, subnormalne, normalne,
nieskończone oraz NaN. Moduł udostępnia również odpowiednie predykaty,
a ponadto funkcje `signbit` i `copysign`. Dla formatu binary64 `next_up`
i `next_down` zwracają sąsiednią reprezentowalną wartość w wybranym kierunku.
`ulp_distance` zlicza reprezentowalne kroki, traktuje oba zera ze znakiem jako
równe i zwraca `UInt64.MAX`, jeśli którykolwiek argument jest wartością NaN.

Instrukcja wbudowana `core.intrinsics.conversion.f64_from_bits` reinterpretuje
wartość `UInt64` jako binary64. Natywne rzutowania bitowe i zserializowane stałe
zmiennoprzecinkowe zachowują wszystkie 64 bity, w tym ładunki (payload) NaN.

Rejestry interpretera zachowują każdą wartość skończoną, nieskończoność oraz
sygnalizujące NaN. W przypadku cichego NaN (quiet NaN) zawsze przetrwają znak oraz
dolne 48 bitów części ułamkowej. Górne trzy bity ładunku (bity części ułamkowej
od 50 do 48) decydują o tym, które ciche NaN mieszczą się dokładnie. Dodatnie ciche
NaN mieści się wtedy, gdy te bity są zerowe. Ujemne ciche NaN mieści się dla
wartości od zera do sześciu. W każdym z pozostałych przypadków jawne rzutowanie
bitowe lub załadowanie stałej zmiennoprzecinkowej zgłasza limit rejestru.
Wyniki arytmetyczne, liczby zmiennoprzecinkowe zaimportowane ze skryptu lub
wywołania obcego oraz liczby odczytane ze spakowanej pamięci mogą już mieć te
trzy bity wyzerowane w momencie, gdy `f64_to_bits` odczytuje wartość.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

Moduł eksportuje funkcje `sqrt(x: Float) -> Float` oraz
`sqrtf(x: Float32) -> Float32`. Obie zachowują znak zera.
Dla dodatniej nieskończoności zwracają dodatnią nieskończoność, a dla ujemnych
argumentów niezerowych wartość NaN. Interpreter i kod natywny używają
pierwiastka kwadratowego w zadeklarowanej precyzji.

`hypot(x, y)` i `hypotf(x, y)` obliczają długość wektora dwuwymiarowego.
Jeśli którakolwiek ze składowych jest nieskończona, wynik jest dodatnią
nieskończonością, nawet gdy druga składowa jest wartością NaN. Dwie składowe
zerowe dają zero dodatnie.

`cbrt(x)` i `cbrtf(x)` obliczają rzeczywisty pierwiastek sześcienny. Zachowują
znak zera i nieskończoności oraz akceptują ujemne argumenty skończone.

Te cztery funkcje operują na całkowitoliczbowych mantysach i zaokrąglają raz
do najbliższego reprezentowalnego wyniku, przy remisie wybierając mantysę
parzystą. Nazwy zakończone literą `f` przyjmują i zwracają `Float32`. Pozostałe
dwie używają typu `Float` (binary64).

Naturalna funkcja wykładnicza `exp(x)` oblicza *e* do potęgi *x*. Dwójkowa
funkcja wykładnicza `exp2(x)` oblicza dwa do potęgi *x*. Obie używają formatu
binary64. Odpowiadające funkcje binary32 to `expf(x)` i `exp2f(x)`.
Wszystkie cztery zwracają jeden dla dowolnego znaku zera, zero dla ujemnej
nieskończoności oraz dodatnią nieskończoność dla dodatniej nieskończoności.
Argumenty NaN dają w wyniku NaN.

Funkcja `expm1(x)` służy do obliczania *e* do potęgi *x* minus jeden, a `expm1f(x)`
jest jej odpowiednikiem dla binary32. Funkcje te odejmują jedynkę przed
zaokrągleniem. Pozwala to zachować małe wyniki w pobliżu zera, gdzie wcześniejsze
zaokrąglenie funkcji wykładniczej mogłoby dać dokładnie jeden. Obie zachowują
znak zera. Ujemna nieskończoność odwzorowuje się na −1, dodatnia nieskończoność
na dodatnią nieskończoność, a NaN na NaN.

Implementacja ogranicza wynik za pomocą arytmetyki całkowitoliczbowej. Dla
naturalnej funkcji wykładniczej najpierw wyznacza przedział dla reszty po
odjęciu wielokrotności ln(2). Zwiększa precyzję do momentu, aż oba końce
przedziału zaokrąglą się do tej samej wartości — również dla wyników
subnormalnych. Jeśli budżet precyzji wyczerpie się przed uzgodnieniem końców,
operacja kończy się paniką.

Pozostałe funkcje trygonometryczne (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`atan2`), hiperboliczne (`sinh`, `cosh`, `tanh`), logarytmiczne (`ln`, `log2`,
`log10`, `ln1p`) oraz potęgowa (`pow`) — wraz z ich odpowiednikami binary32 `*f`
— są również zaimplementowane w czystym języku Verum w pliku
`core/math/ieee754_deterministic.vr`, przy użyciu adaptacyjnych przedziałów
stałoprzecinkowych zbudowanych wyłącznie na zarejestrowanych instrukcjach
wbudowanych `sqrt_f64`/`sqrt_f32` oraz `f{32,64}_{to,from}_bits`. Szybsze funkcje
transcendentalne ogólnego przeznaczenia bez ścisłego zaokrąglania co do bitu
znajdują się w modułach `core.math.libm` oraz `core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory udostępnia mod_pow
```

Funkcje `gcd`, `gcd_binary` oraz `lcm` zwracają nieujemne liczby całkowite ze
znakiem. Jeśli wynik przekracza `Int.MAX`, wywołują panikę. Wersje ze
sprawdzaniem przepełnienia `try_gcd` i `try_lcm` zwracają `Maybe<Int>`. Na
przykład `try_gcd(Int.MIN, -12)` zwraca `Some(4)`, a `lcm(0, Int.MIN)` zwraca
zero.

`gcd_magnitude(a, b)` zwraca dokładny dzielnik jako `UInt64`. Jest ona również
dostępna jako `core.math.number_theory.gcd`. Dla `(Int.MIN, 0)` dzielnik wynosi
9223372036854775808. Aby obliczyć najmniejszą wspólną wielokrotność z wynikiem
typu `UInt64`, należy użyć `try_lcm_magnitude(a, b)`. Zwraca ona `None`, gdy
iloczyn przekracza `UInt64.MAX`.

`core.math.number_theory.prime_factors` rozkłada wartość bezwzględną na czynniki
i powtarza każdą liczbę pierwszą zgodnie z jej krotnością. Dla `Int.MIN` zwraca
63 dwójki. `IntFraction.try_new(p, q)` skraca oba składniki przed sprawdzeniem ich
zakresów ze znakiem. Zwraca `None` dla zerowego mianownika lub ułamka po
skróceniu, który nie może mieć dodatniego mianownika przy obu składnikach
mieszczących się w `Int`.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

Opakowania arytmetyki bezpiecznej pod względem przepełnienia (cienka warstwa nad
instrukcjami wbudowanymi, ale wykorzystująca typy uściślające do dokumentowania
niezmienników).

### `math.big_uint` {#math-biguint}

Liczby całkowite bez znaku o dowolnej precyzji (`BigUint`) przechowywane jako
znormalizowane człony `List<UInt32>` w porządku little-endian bez końcowych
członów zerowych (`BigUint.zero()` ma zero członów). Zaprojektowane z myślą o
weryfikacji kluczy publicznych RSA/DH oraz arytmetyce modularnej tam, gdzie
stałe 64-bitowe liczby całkowite nie wystarczają.

| Element | Sygnatura | Semantyka |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Elementy neutralne dodawania i mnożenia |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Konstrukcja z 64-bitowej liczby całkowitej bez znaku |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Dekodowanie bajtów sieciowych big-endian (usuwa wiodące bajty zerowe) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Kodowanie big-endian z dopełnieniem zerami z lewej do `target_len`; zwraca `Maybe.None`, jeśli długość jest ujemna lub zbyt mała dla `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` wtedy i tylko wtedy, gdy `self` nie ma członów |
| `BigUint.bit_len` | `fn(&self) -> Int` | Pozycja najwyższego ustawionego bitu (`0` dla zera) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Porównanie trójwartościowe (`-1`, `0`, `+1`) oraz równość wartości |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Dokładne dodawanie bez znaku |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Zwraca `Maybe.None` przy niedomiarze (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Mnożenie szkolne członów o złożoności `O(n · m)` |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Znormalizowane dzielenie pisemne o podstawie `2^32` (algorytm D); zwraca `BigUint.zero()`, gdy `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Logiczne przesunięcie w lewo o `n` bitów |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Binarne potęgowanie przez podnoszenie do kwadratu i mnożenie od prawej do lewej z redukcją modulo `modulus` w każdym kroku |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="Brak stałego czasu wykonania"}
`core.math.big_uint` wykonuje mnożenie szkolne o zmiennym czasie wykonania
oraz potęgowanie modularne zależne od rozgałęzień. Nadaje się do weryfikacji
kluczy publicznych i jawnych wykładników, a nie do podpisywania kluczami
tajnymi ani deszyfrowania wrażliwych wykładników.
:::

### `math.libm` {#math-libm}

Biblioteka matematyki skalarnej w czystym języku Verum (`sin`, `cos`, `exp`,
`log`, `pow` itd.), zaimplementowana na bazie powyższych prymitywów bitowych
bez jakiejkolwiek zależności od biblioteki języka C. `core.math.libm.atan` i
`atan2` wykorzystują krótki szereg wielomianowy w pobliżu `|x| = 1`; należy
preferować `core.math.elementary` w przypadku `atan`/`atan2` z redukcją zakresu
lub `core.math.ieee754_deterministic` dla wyników zaokrąglonych poprawnie.

---

## Warstwa 1 — Matematyka skalarna {#layer-1-scalar-math}

### Mnożenie liczb zespolonych {#complex-multiplication}

`core.math.complex.Complex<T>` obsługuje `left * right`, gdy składowe implementują
`Copy`, a dodawanie, odejmowanie i mnożenie zwracają `T`. Na przykład
`Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` daje
`Complex<Int>.new(-7, 22)`.

Dla składowych implementujących `Clone`, `left.product(&right)` zapożycza oba
operandy i mnoży ich sklonowane składowe. Należy utrzymywać operandy przy życiu,
jeśli typ składowej może zapożyczać z odbiornika klonu. `left.scale(&factor)`
mnoży obie składowe przez zapożyczony skalar typu `T`.

:::note{title="Zachowanie i precyzja matematyki skalarnej"}

Zarejestrowane testy kontrolne `core.math.elementary` wykorzystują niezerowe
argumenty, aby odróżnić wybraną funkcję od wyniku o wartości domyślnej:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Każdy z wyników to poprawna liczba. Pozostałe odchylenia wynikają ze zwykłej
precyzji, a nie z błędnego wywołania: `exp`, `expm1` i `log` osiągają około
dziewięciu cyfr znaczących, co odpowiada implementacji tego stosu w czystym
języku Verum, a nie platformowemu `libm`.

`atan` stosuje redukcję zakresu, aby zachować swój zbiór wartości `(−π/2, π/2)`
i uniknąć wolnej zbieżności krótkiego szeregu Taylora w pobliżu `|x| = 1`.
Zarejestrowane porównania dają:

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

Zarejestrowany błąd maksymalny na przedziale `[−40, 40]` wynosi `1.65e-10`;
jest to ograniczona numeryczna kontrola, a nie gwarancja dla wszystkich
wartości zmiennoprzecinkowych na wejściu. `atan2` korzysta z tej samej
implementacji.

**Trzy implementacje `atan`.** `core.math.elementary.atan` / `atan2` stosuje
redukcję zakresu i osiąga dokładność około `1.65e-10` (`atan(1.0) ≈ 0.7853981636`);
`core.math.libm.atan` / `atan2` oblicza krótki szereg Taylora w pobliżu
`|x| = 1` (`atan(1.0) ≈ 0.7543`); natomiast `core.math.ieee754_deterministic.atan` /
`atan2` wykorzystuje adaptacyjne przedziały stałoprzecinkowe dla wyników
binary64 zaokrąglonych poprawnie (`atan(1.0) = 0.7853981633974483`). Samo
`mount core.math.*` rozwiązuje nazwę do `core.math.elementary`; w przypadku gdy
ścisłe zaokrąglenie ma znaczenie, należy podać nazwę modułu jawnie.

`core.math.elementary.asin` oraz `acos` przyjmują wartości z przedziału `[−1, 1]`
i zwracają radiany. W punkcie `0.5` wyniki wynoszą π/6 oraz π/3 z dokładnością
zmiennoprzecinkową. W pobliżu `1` funkcja `acos` oblicza mały kąt bezpośrednio.
Dla argumentu o nieznanym zakresie funkcje `asin_safe` i `acos_safe` zwracają
`None` dla wartości NaN lub wartości spoza przedziału.
:::

### `math.constants` {#math-constants}

Podstawowe stałe formatu binary64/binary32 oraz aliasy typów uściślających dla
dziedzin matematycznych:

| Symbol | Definicja / Wartość | Dziedzina lub rola |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | Stałe `Float` | Stałe okręgu, wykładnicza oraz złotego podziału (ponadto `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | Stałe `Float` IEEE 754 | Specjalne wartości i granice formatu binary64 (ponadto `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` dla `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Przedział otwarty `(0, 1)` (`Probability` jest aliasem dla `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Przedział domknięty `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Kąt główny `[-π, π)` w radianach |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Kąt nieujemny `[0, 2π)` w radianach |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Współczynnik korelacji `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Nieujemna liczba całkowita, dodatnia liczba całkowita oraz dodatni wymiar macierzy |

### `math.elementary` {#math-elementary}

```verum
// Trygonometria
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Funkcje wykładnicze i logarytmy
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Potęgi i pierwiastki
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Zaokrąglanie
floor / ceil / round / rint / trunc / fract

// Min/maks/obcinanie
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Operacje łączone
fma(a, b, c)                            // (a*b + c) z pojedynczym zaokrągleniem
lerp(a, b, t)                            // interpolacja liniowa
inverse_lerp(a, b, x) -> Float           // położenie x w [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // odwzorowanie x z [lo1, hi1] na [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Warianty bezpieczne — zwracają Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Funkcje hiperboliczne i odwrotne hiperboliczne w czystym języku Verum, zbudowane
na bazie `core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Funkcje specjalne w czystym języku Verum (aproksymacje Lanczosa / Stirlinga oraz
rozwinięcia w szeregi), zbudowane na bazie `core.math.elementary`.

---

## Warstwa 2 — Algebra liniowa {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` przyjmuje listę w porządku wierszowym
(row-major). Oba wymiary muszą być nieujemne, ich iloczyn musi mieścić się w
`Int`, a lista musi zawierać dokładnie tyle elementów. Pusta lista może
reprezentować macierz o zerowej liczbie wierszy lub zerowej liczbie kolumn.
`get(row, col)` oraz `set(row, col, value)` wymagają, aby obie współrzędne
mieściły się w granicach własnych osi. Współrzędna spoza zakresu wywołuje panikę.

`transpose()` zamienia liczbę wierszy z liczbą kolumn, także wtedy, gdy
którykolwiek z tych wymiarów wynosi zero. `matmul()` na macierzy `m` na `k`
oraz macierzy `k` na `n` zwraca macierz `m` na `n` w porządku wierszowym. Gdy
`k` wynosi zero, każdy element wyjściowy jest elementem neutralnym dodawania.
`matvec()` stosuje tę samą regułę dla każdego wiersza wyjściowego.

`Vector.get(i)` i `Matrix.get(row, col)` zwracają element przez wartość.
Obie metody wywołują panikę dla indeksu spoza zakresu. Ich odbiornik
`@noescape &self` ogranicza współdzielone zapożyczenie kontenera do czasu
trwania wywołania. Wszelkie referencje przechowywane w zwracanym elemencie
zachowują swoje pierwotne czasy życia.

`Vector.get_ref(i)` oraz `Matrix.get_ref(row, col)` zwracają współdzieloną
referencję do przechowywanego elementu. Obie sprawdzają każdy indeks, włącznie
z jego dolnym ograniczeniem. Z tych akcesorów należy korzystać, aby odczytać
element afiniczny za pośrednictwem jego właściciela. Dla elementu kopiowalnego
`Vector.get_or(i, default)` zwraca element, gdy indeks mieści się w zakresie,
a w przeciwnym razie podaną wartość.

`clone()` na każdym z tych kontenerów wymaga `T: Clone` i wywołuje implementację
klonowania elementu. `Vector.swap(&mut other)` wymienia listy bazowe wektorów
o równej długości. `Matrix.swap_rows(i, j)` zamienia dwa wiersze w miejscu. Obie
operacje zamiany obsługują również elementy bez implementacji klonowania.

`gemv` przyjmuje `Transpose.NoTrans`, `Transpose.Trans` oraz `Transpose.ConjTrans`.
Dla macierzy o `m` wierszach i `n` kolumnach mnożenie z transpozycją odczytuje
`m` elementów wejściowych i aktualizuje `n` elementów wyjściowych. Niezgodność
kształtów wywołuje panikę.

`gemm` oblicza `C = α op(A) op(B) + β C`. Dwie flagi transpozycji niezależnie
wybierają oryginalną macierz, jej transpozycję lub jej sprzężenie hermitowskie
(transpozycję sprzężoną). Wymiary wewnętrzne muszą być zgodne, a macierz `C`
musi mieć wynikową liczbę wierszy i kolumn. Przy pustym wymiarze wewnętrznym
operacja skaluje `C` przez `β`.

`trsm` nadpisuje `B` rozwiązaniem równania `op(A) X = α B` po lewej stronie
lub `X op(A) = α B` po prawej stronie. Flaga trójkątności opisuje zapisaną
macierz kwadratową `A` przed transpozycją. `DiagonalType.Unit` traktuje jej
przekątną jako jedynki.

`syrk` aktualizuje wybrany trójkąt kwadratowego wyniku wartością
`α A Aᵀ + β C` lub `α Aᵀ A + β C`. Przeciwległy trójkąt zachowuje swoje
pierwotne elementy. Ten iloczyn symetryczny używa zwykłej transpozycji nawet
wtedy, gdy wywołujący przekaże `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` i `Matrix<T>` mają wymiary określane w czasie wykonania.
`StaticVector<T, N>` i `StaticMatrix<T, M, N>` przenoszą swoje dodatnie wymiary
jako parametry `meta USize`. `StaticMatrix.from_rows` przyjmuje dokładnie `M`
wierszy po `N` elementów. Wywołanie `into_rows()` konsumuje macierz i zwraca
wiersze w ich pierwotnej kolejności. Interpreter VBC obsługuje wyodrębnianie
tych stałych wierszy. Kompilacja natywna programu, który je wyodrębnia i
indeksuje, może zatrzymać się podczas dowodzenia pamięci zwracanej tablicy
poprzez rozgałęzienia sterowania.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Poziom 1 (operacje wektorowe)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // indeks elementu o maks. |wartości|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Poziom 2 (macierz-wektor)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // układ trójkątny
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // symetryczna aktualizacja rzędu 1

// Poziom 3 (macierz-macierz)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Rozkłady
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Rozwiązywanie układów równań
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` wybiera element główny (pivot) według modułu w każdej kolumnie.
`T` jest typem elementów macierzy, a `R` jest typem rzeczywistym zwracanym
przez jej normę. Z `lu_solve` dla tego samego rozkładu kwadratowego należy
korzystać przy kolejnych prawych stronach. Dokładne zero na przekątnej czynnika
górnego powoduje panikę w `lu_solve`. `solve<T, R>` zwraca `Maybe.None` dla
osobliwej macierzy kwadratowej. `inverse<T, R>` wyznacza każdą kolumnę macierzy
odwrotnej za pomocą jednego rozkładu LU i również zwraca `Maybe.None` dla
macierzy osobliwej.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` rozkłada symetryczną, dodatnio określoną macierz kwadratową
przy użyciu jej dolnego trójkąta. Niedodatni element główny zwraca `Maybe.None`.
Przekazanie czynnika do `cholesky_solve` pozwala rozwiązać kolejny układ z tą
samą macierzą.

Dla macierzy rzeczywistej o liczbie wierszy nie mniejszej niż liczba kolumn
`qr_solve` używa jej rozkładu QR Householdera do rozwiązania zadania najmniejszych
kwadratów. Dla macierzy o pełnym rzędzie kolumnowym wektor reszt (rezyduum)
jest ortogonalny do kolumn macierzy wejściowej. Jeśli element na przekątnej
czynnika trójkątnego ma moduł nie większy niż epsilon maszynowy, `qr_solve`
ustawia tę składową rozwiązania na zero.

Dla skończonej macierzy rzeczywistej o `m` wierszach i `n` kolumnach
`svd(&a).into_factors()` zwraca `(u, values, vt)`. Przy `k = min(m, n)`, `u` ma
`k` ortonormalnych kolumn, `values` zawiera `k` nieujemnych wartości
osobliwych w porządku malejącym, a `vt` jest pełnym transponowanym prawym
czynnikiem `n` na `n`. Przemnożenie `u`, macierzy diagonalnej z `values` oraz
pierwszych `k` wierszy `vt` odtwarza `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` zwraca `Maybe.Some` ilorazu największej i najmniejszej wartości
osobliwej. Puste widmo lub najmniejsza wartość osobliwa równa zero daje
`Maybe.None`. `cond(&a)` wywołuje panikę dla pustego widma. Dla macierzy
osobliwej dzieli jedynkę przez zero w typie skalarnym. `Float` i `Float32`
zwracają dodatnią nieskończoność. `rank(&a, tol)` zlicza wartości osobliwe
ostro większe od nieujemnej tolerancji bezwzględnej. Kolumny `null_space(&a, tol)`
tworzą bazę ortonormalną odpowiedniego prawego jądra (przestrzeni zerowej).

Dla skończonej symetrycznej macierzy kwadratowej `eigh(&a).into_eigenpairs()`
zwraca wartości własne w porządku malejącym oraz macierz, której kolumny są
odpowiadającymi im wektorami własnymi. Niesymetryczne wejście wywołuje asercję.
`into_eigenvalues()` konsumuje ten sam rozkład i zwraca jedynie jego wartości
własne jako `List<T>`.

Dla skończonej rzeczywistej macierzy kwadratowej `schur(&a).into_factors()`
zwraca `(t, z)`. Ortogonalne kolumny `z` spełniają `a z = z t`. Przekątna
`t` zawiera rzeczywiste bloki jeden na jeden oraz bloki dwa na dwa dla par
sprzężonych. `eig(&a).into_parts()` zwraca równoległe wektory części
rzeczywistych i urojonych w kolejności bloków. Każda para sprzężona podaje
najpierw swoją dodatnią część urojoną. Iteracja Schura wywołuje panikę, jeśli
osiągnie limit iteracji.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` rozpoczyna od znormalizowanego wektora
samych jedynek. Zatrzymuje się, gdy norma euklidesowa `a v − λ v` jest nie
większa niż `tol` lub wyczerpie się budżet iteracji.
`inverse_iteration(&a, sigma, max_iter, tol)` ponownie wykorzystuje rozkład
macierzy `a − sigma I`. Kolejne wektory jednostkowe różniące się jedynie znakiem
reprezentują ten sam kierunek. Osobliwe rozwiązanie z przesunięciem wywołuje
panikę.

---

## Warstwa 3 — Analiza numeryczna i losowość {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Różniczkowanie
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // druga pochodna, O(h²)
diff_central_5pt(f, x, h) -> Float           // szablon 5-punktowy, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // różnica centralna z optimal_h
richardson(f, x, h, order: USize) -> Float   // rząd w 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Całkowanie
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // wymaga dodatniego parzystego n
simpson38(f, a, b, n: USize) -> Float        // wymaga dodatniego n podzielnego przez 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2-, 3- lub 5-punktowa (domyślnie 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// Rozwiązywanie równań różniczkowych zwyczajnych (ODE) — układ dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Wyznaczanie miejsc zerowych
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // przenosi ostatnie przybliżenie

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // jawna pochodna df
newton(f, x0, tol, max_iter: USize) -> RootResult               // bez pochodnej (różnica centralna)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Optymalizacja
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

Zwróć uwagę na rozróżnienie między `newton` a `newton_raphson`: `newton`
nie wymaga pochodnej i przybliża `f'(x)` za pomocą różnic centralnych z
użyciem `optimal_h(x)`, podczas gdy `newton_raphson` przyjmuje analityczną
pochodną `df`. Każda metoda wyznaczania miejsc zerowych zwraca `RootResult`
(`Found(x)` lub `NoConvergence(last)`), a każdy optymalizator zwraca
`OptimResult` (zawierający końcowy punkt `x`, wartość funkcji celu `f_val`,
flagę zbieżności `converged` oraz liczbę iteracji `iterations`).

### Próbkowanie losowe (`core.random.deterministic`) {#mathrandom}

Deterministyczne generatory liczb pseudolosowych oraz rozkłady skalarne i
listowe znajdują się w `core.random.deterministic` (Ring 1.5). Próbniki
wektorowe zwracające lub zapożyczające `core.math.linalg.Vector<Float>`
znajdują się osobno w `core.math.random_vec` (Ring 3, opisane poniżej).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// SUROWE GENERATORY — strumień bitów, nic więcej.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // dwa słowa: ziarno i strumień

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// PRÓBKOWANIE — `Rng` jest REKORDEM przechowującym klucz i posiada
// stanowe metody rozkładów. Powyższe surowe generatory ich NIE posiadają.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```

```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="Próbkowanie skalarów i list z kluczem w core.random.deterministic"}
`Rng` jest stanowym opakowaniem wokół `RandomKey` (`{ high: UInt64, low: UInt64 }`),
natomiast surowe generatory takie jak `XorShift128` i `PCG` to odrębne typy.
Bezstanowe wolne funkcje przyjmujące klucz w `core.random.deterministic`
obejmują `uniform_01`, `uniform`, `uniform_int`, `uniform_int_range`,
`normal_01`, `normal`, `truncated_normal`, `exponential`, `bernoulli`,
`bernoulli_vec` (zwraca `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement` oraz
`choice_without_replacement`.

Próbniki dla `Vector<Float>` — w tym `categorical`, `categorical_logits`,
`multinomial` oraz generatory wektorowe `*_vec` — znajdują się w
`core.math.random_vec`, a nie w `core.random.deterministic`.
:::

### Próbniki wektorowe (`core.math.random_vec`, Ring 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` łączy `core.random.deterministic.RandomKey` (Ring 1.5)
z `core.math.linalg.Vector<Float>` (Ring 2), dlatego znajduje się w
**Ring 3 (`runtime`)**, aby zachować ścisłe zależności pierścieniowe w dół.
Każda funkcja dzieli podany `RandomKey` na niezależne podklucze dla
poszczególnych elementów za pomocą `key.split_n(...)`.

| Funkcja | Sygnatura | Semantyka |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Próbkuje `n` niezależnych wartości z przedziału `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Próbkuje `n` niezależnych wartości z przedziału `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Próbkuje `n` wartości ze standardowego rozkładu normalnego `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Próbkuje `n` wartości z rozkładu normalnego `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Próbkuje `n` wartości z rozkładu wykładniczego o parametrze `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Próbkuje jeden indeks kategorii z `0..probs.len()` według znormalizowanych prawdopodobieństw |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Numerycznie stabilne próbkowanie Gumbel-max ze nieznormalizowanych log-prawdopodobieństw |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Wykonuje `n` niezależnych losowań kategorialnych i zwraca liczebności poszczególnych kategorii |

---

## Warstwa 4 — System tensorów {#layer-4-tensor-system}

`DynTensor<T>` ma typ elementów oraz kształt określane w czasie wykonania.
`Tensor<T>` i `RuntimeShapedTensor<T>` są aliasami tego samego typu.
`DynTensor<USize>` może przenosić indeksy, a `DynTensor<Bool>` może przenosić
predykaty powstałe z porównania element po elemencie. Przekazanie tej maski do
`where_tensor(&mask, &x, &y)` wybiera element z `x` na każdej pozycji `true`
oraz z `y` na każdej pozycji `false`. Wszystkie trzy tensory muszą mieć ten
sam kształt i urządzenie. Wynik zachowuje kształt oraz typ elementów `x`. Na
CPU `ge(&scores, &zero)` uwzględnia wyniki równe zero. Dla wyników
`[-1, 3, 0, -2]` maska wybiera drugą i trzecią wartość z `x` oraz pierwszą i
czwartą z `y`. Każdy operand używa własnych kroków (strides).

Zapytania o kształt używają tego samego interfejsu dla każdego typu elementów.
`rank()` i `ndim()` zwracają liczbę osi. `dim(axis)` odczytuje długość jednej
osi i wymaga `axis < rank()`. Funkcje arytmetyczne deklarują własne wymagania.
Na przykład `tensor_sqrt` wymaga elementu typu `RealField`.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

Kompilator akceptuje zapytanie o rząd na tensorze indeksów. Zastosowanie
`tensor_sqrt` do tego tensora powoduje błąd ograniczenia typu w miejscu wywołania.
To samo rozróżnienie dotyczy funkcji generycznych względem typu elementów.

`core.math.tensor.Device.from_device_id(id)` konwertuje identyfikator rejestru
na `Maybe<Device>`. Identyfikator CPU daje `Maybe.Some(Device.CPU)`. Indeksowane
GPU zachowuje swój indeks. Identyfikator TPU daje `Maybe.None`. `Device.current()`
odczytuje to umiejscowienie z dostarczonego `ComputeDevice`. Dwa umiejscowienia
CPU są równe. Dwa umiejscowienia GPU są równe, gdy zgadzają się ich indeksy
urządzeń. Umiejscowienie CPU i umiejscowienie GPU są różne.
`core.math.simple.device()` odczytuje domyślne umiejscowienie z rejestru. Obie
funkcje zgłaszają nieobsługiwane umiejscowienie, jeśli wybrany identyfikator
nie może być reprezentowany.

Konstruktory z `core.math.simple` — `zeros`, `ones`, `full`, `arange`, `linspace`,
`eye` oraz `tensor` — wymagają `ComputeDevice` wywołującego. `layer_norm(shape)`
używa tego samego kontekstu do utworzenia tensorów skali i przesunięcia (bias).
`rms_norm(width)` używa go do utworzenia tensora skali. Funkcje próbkujące
`rand` i `randn` oraz konstruktory warstw `linear` i `linear_no_bias` wymagają
zarówno `Random`, jak i `ComputeDevice`. Wywołujący może zadeklarować te
konteksty w swojej sygnaturze lub dostarczyć je przed wywołaniem. Na przykład
następujące deklaracje przechodzą sprawdzanie typów.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` akceptuje długości osi ze znakiem. Jedna wartość
`-1` żąda unikalnej długości zachowującej liczbę elementów wejścia. Dla 24
elementów `[2, -1, 3]` rozwiązuje się do `[2, 4, 3]`. Pusty kształt opisuje
jeden skalar. Dla pustego tensora `[3, -1]` rozwiązuje się do `[3, 0]`,
natomiast `[0, -1]` pozostawia wywnioskowaną oś niejednoznaczną. Obliczenie
kształtu odrzuca wiele osi wywnioskowanych, inne ujemne długości, iloczyn
przekraczający `USize` oraz zmianę liczby elementów.

Wypełnione tensory używają pamięci CPU wybranej przez `ComputeDevice`
wywołującego. `full<Float>` przechowuje wartości 64-bitowe, a `full<Float32>`
wartości 32-bitowe. `zeros_like`, `ones_like` i `full_like` alokują na
urządzeniu tensora wejściowego z jego kształtem. Pusty kształt zawiera jeden
skalar. Oś o długości zero czyni tensor pustym i zachowuje długości pozostałych
osi. Pamięć CPU obsługuje do ośmiu osi. Żądanie wypełnienia na GPU kończy się
niepowodzeniem przed alokacją.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

Przy dostawcy CPU `make_sheet().get(&[1, 2])` odczytuje `-3.5`, a pozostałe
pięć współrzędnych zachowuje `7.25`. Fabryki CPU `eye`, `arange` i `linspace`
udostępniają kształt i typ elementów swojej obliczonej pamięci. Na przykład
`eye(2)` ma kształt `[2, 2]` z jedynkami na przekątnej.

`core.math.tensor.mm` mnoży dwa tensory rzędu drugiego. Na przykład
`[[1, -2, 3], [4, 0, -1]]` razy `[[2, 1], [-1, 3], [0, 2]]` daje
`[[4, 1], [8, 2]]`. `bmm` paruje macierze w dwóch tensorach rzędu trzeciego o
równych rozmiarach wsadu (batch). `matmul` rozgłasza (broadcasts) wiodące
wymiary wsadowe i zwęża ostatnią oś lewego operandu z osią wierszy macierzy
prawego operandu. Jednoelementowe osie wsadowe mogą rozszerzać się niezależnie.
Dwa wektory dają skalarny iloczyn skalarny. Wektor połączony z macierzą daje
wektor. Puste zwężenie daje zera. Niezgodne wymiary zwężenia lub wsadu zgłaszają
błąd.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)`
zlicza elementy w logicznej kolejności `source`. Przesunięcie `offset` wybiera
pierwszy element. Kształt `[2, 2]`, kroki `[3, -1]` i przesunięcie `2`
wybierają indeksy `[[2, 1], [5, 4]]`. Widok zachowuje tensor bazowy. Wywołanie
`to_tensor()` materializuje wybrane wartości.

`core.math.advanced.tensor_with_buffer` zapożycza zapisywalny wycinek (slice)
bez kopiowania jego elementów. Przy kształcie `[2, 2]` i krokach `[3, 1]`
dwa wiersze zajmują pozycje `0, 1` oraz `3, 4`. Element na pozycji `2` pozostaje
nietknięty. Należy zachować widok zwrócony przez `write` dla kolejnego dostępu.
Dla odwróconej kolejności wierszy należy użyć `HostTensorView<Float>.at_offset`
z krokami `[-3, 1]` i początkiem `3`. Zapisywalne osie muszą mieć rozłączne
przedziały.

`core.math.internal.tensor_debug_info` tworzy migawkę `DynTensor`. Jej pole `id`
identyfikuje wynik w środowisku uruchomieniowym. `storage_size` zlicza
zaalokowane bajty danych, co może różnić się od iloczynu logicznej liczby
elementów i rozmiaru typu elementu.

Dla dwóch macierzy CPU należy ustawić `PrecisionMode` na `MatrixFloat32` dla
elementów `Float32` lub `MatrixFloat64` dla `Float`. Oba tryby zaokrąglają do
najbliższej wartości, przy remisie do parzystej, i zachowują wartości
subnormalne. `core.math.advanced.matmul_precise` używa kafelków (tiles) o
rozmiarze 32 wzdłuż każdej osi. `matmul_tiled` przyjmuje trzy dodatnie rozmiary
kafelków i wymaga CPU `ComputeDevice`. Obie funkcje odrzucają niezgodne typy
elementów oraz tryby `Float16`, `BFloat16` i `TensorFloat32`.

W `core.math.advanced` wywołanie `CpuStream.new(DeviceId.cpu(), initial, tasks)`
przejmuje własność partii wartości `CpuTask`. `record_event(&work, 2)` oznacza
punkt po dwóch zadaniach bez ich uruchamiania. Należy zachować strumień zwrócony
przez `wait_event(work, &event)`. Wywołanie uruchamia zadania do tego punktu bez
powtarzania zadań już ukończonych. `stream_synchronize` uruchamia pozostałe i
zwraca strumień. `with_stream` uruchamia pozostałe zadania i przekazuje
końcowy stan do funkcji zwrotnej (callback). Strumień odrzuca zdarzenia z innej
partii i nie może wysyłać pracy na GPU.

Aby zarejestrować jądro CPU w `core.math.advanced`, należy zachować nowy
`KernelRegistry<T>`, który `register_kernel` zwraca po sukcesie. Oryginalny
rejestr pozostaje niezmieniony.
`core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` wyszukuje
dokładną nazwę i zapożycza tensory wejściowe. Akceptuje tensory CPU typu `Float`
lub `Float32` i sprawdza obsługę SIMD celu oraz liczbę wejść przed uruchomieniem
którejkolwiek funkcji zwrotnej. Funkcja zwrotna kształtu uruchamia się jako
pierwsza. Jeśli jądro zwróci inny rząd lub długość osi, wywołanie zwraca
`KernelError.ShapeMismatch`.

Dla tensora indeksów `indices: DynTensor<USize>`, `indices.cast<Float32>()`
zachowuje kształt i zaokrągla każdą liczbę całkowitą bezpośrednio do binary32.
Na przykład `16777217` staje się `16777216`. Do dokładnych odczytów należy
zachować oryginalny tensor indeksów.

### Redukcje i klasyfikacja {#reductions-and-classification}

W VBC funkcje `core.math.simple.sum`, `mean`, `min` oraz `max` redukują cały
tensor do skalara. `sum_dim` i `mean_dim` usuwają wybraną oś i zachowują
pozostałe osie w kolejności. Ujemna oś liczy od końca. Dla tensora zawierającego
liczby całkowite od 0 do 23 w kształcie `[2, 3, 4]` suma wzdłuż osi 1 ma
kształt `[2, 4]`, a jej element na `[1, 2]` wynosi 54.
`core.math.tensor.sum_keepdim` zachowuje tę oś z długością jeden. Oś spoza
rzędu tensora zgłasza błąd. Na natywnym backendzie macOS redukcja osi dla
kształtu `[2, 3]` może dać tensor jednoelementowy w miejscu, gdzie wymagane są
trzy sumy kolumn.

W VBC `core.math.tensor.softmax` oraz `log_softmax` normalizują każdy pas
wzdłuż wybranej osi. Wiersze są niezależne, gdy oś wynosi `-1`. Dla logitów
`[[1000, 1001], [1000, 999]]` pierwszy wiersz ma prawdopodobieństwa
`[0.26894142, 0.73105858]`. Wzdłuż osi `0` pierwsza kolumna ma prawdopodobieństwa
`[0.5, 0.5]`. Obie funkcje zachowują kształt i typ elementów tensora. Natywny
`softmax` normalizuje wszystkie elementy razem zamiast wzdłuż osi.

`core.math.tensor.one_hot<Float32>(labels, 3)` zamienia w VBC `DynTensor<USize>`
zawierający `[2, 0, 1]` w trzy wiersze `[0, 0, 1]`, `[1, 0, 0]` i `[0, 1, 0]`.
`one_hot<Float>` tworzy wpisy podwójnej precyzji. Etykiety muszą tworzyć tensor
rzędu pierwszego, liczba klas musi być dodatnia, a każda etykieta musi być
mniejsza niż ta liczba. Pusty wektor etykiet daje kształt `[0, classes]`.
Natywna operacja one-hot zgłasza błąd.

`core.math.tensor.accuracy` zlicza równe elementy w tensorach o tym samym
kształcie. `top_k_accuracy` przyjmuje wyniki o kształcie `[rows, classes]` oraz
jeden indeks klasy na wiersz, który może pochodzić z `argmax_axis`. Przy remisie
wyników niższy indeks klasy zajmuje wyższą pozycję. Indeksy klas muszą mieścić
się w zakresie, a `k` musi znajdować się między jeden a liczbą klas. Dla
wyników i etykiet ze znakiem `true_positives`, `false_positives` oraz
`false_negatives` traktują wartości większe od zera jako klasę pozytywną.

W VBC z dostawcą obliczeń CPU `bernoulli<Float>(shape, p)` pobiera jedno
losowanie jednostajne z aktywnego dostawcy `Random` na element. Losowanie
poniżej `p` daje `1.0`, a losowanie równe lub większe od `p` daje `0.0`.
Akceptowany zakres dla `p` to od 0 do 1 włącznie. Dla logitów o kształcie
`[rows, classes]`, `categorical_sample<Float>(&logits)` losuje raz dla każdego
logitu i zwraca po jednym całkowitoliczbowym indeksie klasy dla każdego
wiersza.

---

## Warstwa 5 — GPU {#layer-5-gpu}

`get_registry()` wykrywa urządzenia przy pierwszym wywołaniu i zwraca
współdzieloną migawkę. CPU zajmuje indeks zero. `get_registry().get_device(DeviceId.cpu())`
zwraca informacje o jego procesorze, a `select_device(DeviceSelector.ByIndex(i))`
zwraca `None` dla indeksu wykraczającego poza rejestr. W domyślnym interpreterze
alokacje i kopie na `DeviceId.cpu()` wykorzystują pamięć hosta. Fizyczna
enumeracja GPU poprzez ten rejestr jest niedostępna dla Metal, CUDA, ROCm
oraz Vulkan.

| Operacja | Wynik |
|---|---|
| `get_registry().device_count()` | Liczba zarejestrowanych urządzeń, włącznie z CPU |
| `GPUBuffer.allocate(count, device)` | Posiadana (owned) pamięć na `count` elementów zadeklarowanego typu bufora |
| `to_device(&values[..], device)` | Posiadany bufor zawierający elementy wycinka hosta |
| `to_host(&buffer)` | Nowa lista `List<T>` w pierwotnej kolejności elementów |
| `buffer.free()` | Konsumuje bufor i zwalnia jego alokację |
| `parallel_devices(&ids[..], &data[..], f)` | Stosuje `f(device, &element)` w kolejności urządzeń i zwraca wyniki na liście |

Transfery akceptują liczby całkowite o rozmiarze maszynowym, 8-, 16-, 32- i
64-bitowe liczby całkowite, `Float32` oraz `Float`. Przed kopiowaniem
sprawdzają typ elementu i liczbę bajtów. Pusty wycinek numeryczny daje pusty
bufor i odczytuje się z powrotem jako pusta lista. Mapowanie na urządzenia
wymaga co najmniej jednego elementu wejściowego na każde żądane urządzenie.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` przesuwa `DevicePtr<T>` o `n` elementów. Pierwotny
uchwyt zachowuje swój adres. Przesunięcie o trzy elementy przesuwa o trzy
bajty dla `UInt8` i o sześć bajtów dla `UInt16`. Przesunięcie w bajtach musi
mieścić się w `ISize`. Wynik musi pozostać w tej samej alokacji lub wskazywać
jeden element poza jej końcem. Wyłuskać (dereferencjonować) można wyłącznie
wskaźnik mieszczący się w granicach.

`MemorySpace` opisuje umiejscowienie, a `PinnedBuffer<T>` identyfikuje
przypięty (pinned) zakres pamięci hosta. API jąder deklaruje
`launch(config, kernel, args)` oraz `device_synchronize()`. Jego typy strumieni,
zdarzeń i grafów to `GpuStream`, `GpuEvent` oraz `CudaGraph`.

Zobacz [`simd.gpu`](/pl/docs/stdlib/simd#gpu-simd-gpu) oraz
[`intrinsics → gpu`](/pl/docs/stdlib/intrinsics#gpu), aby poznać instrukcje
wbudowane po stronie urządzenia.

---

## Warstwa 6 — Automatyczne różniczkowanie {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Wybiera ForwardMode, gdy output_dim > input_dim, w przeciwnym razie ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradienty
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Iloczyny wektor-jakobian
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Pochodne wyższego rzędu
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // iloczyn hesjan-wektor
gnvp(f, &x, &v) -> Vector<Float>            // iloczyn Gaussa–Newtona

// Kontrola
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Pamięć
core.math.autodiff.checkpoint(f, x)         // oznacz aktywną taśmę gradientów
recompute(values)
```

`ComputeGraph.new()` tworzy pusty graf. Metoda `record_op` zapisuje zależności
w kolejności operandów. Zewnętrzne wejścia nie wnoszą żadnej krawędzi. Dwukrotne
użycie obliczonej wartości dodaje dwie krawędzie. Ponowne użycie
identyfikatora wyjścia lub użycie wejścia jako wyjścia zwraca błąd bez
modyfikacji grafu. Samo nagrywanie nie oblicza gradientów.

`core.math.autodiff.TensorTape` jawnie rejestruje operacje CPU. Na każdym
liściu należy wywołać `watch(&w)`. `apply` służy do operacji `Add`, `Sub`,
`Mul`, `Div`, `Neg` oraz pełnej `Sum`. Dla operacji niestandardowej należy
wywołać `register_vjp` oraz `apply_custom` na tej samej taśmie. `backward(&loss)`
wymaga zarejestrowanej straty o jednym elemencie. `get_grad(&w)` zwraca
gradient tylko dla liści, które miały udział w stracie.

Aby uśrednić gradienty z dwóch kroków, należy użyć
`accumulated_backward(&first, 2, false)`, ponownie wywołać `watch` na tych
samych wagach, nagrać drugi graf i wywołać
`accumulated_backward(&second, 2, true)`. Dopiero ostatni krok udostępnia
lokalną średnią. Dla `w = 3` oraz strat `w²` i `4w` gradient wynosi
`(6 + 4) / 2 = 5`. Dla kolejnej partii (batch) należy utworzyć nową taśmę.

### Zakresy nagrywania {#recording-scopes}

`GradientScope.no_grad()` zawiesza nagrywanie na bieżącej taśmie.
`GradientScope.enable_grad()` może wznowić nagrywanie wewnątrz zakresu
`no_grad`. `GradientScope.inference_mode()` utrzymuje zawieszenie nagrywania
również przez zagnieżdżone wywołania `enable_grad`. Zwolnienie strażnika
(guard) przywraca tryb otaczający. Kontrolowany wyjątek przywraca tryb,
który był aktywny w momencie wejścia do wyrażenia `try` bloku odzyskiwania.

Nagrywanie podąża za aktywnym obliczeniem i nie wymaga dostawcy
`AutodiffContext`. `with_no_grad(f)` i `with_inference(f)` utrzymują
odpowiedniego strażnika podczas wykonywania `f`. Rozpoczęcie różniczkowania,
gdy nagrywanie jest zawieszone, zgłasza błąd. Obliczenie skalarne wykonane
przy zawieszonym nagrywaniu nadal wnosi swoją wartość do wyniku, ale wnosi
zero do jego pochodnej.

### Pozycje punktów kontrolnych {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` zwraca
pozycje warstw w porządku rosnącym. Pusta sekwencja nie ma żadnych pozycji. Dla
niepustej sekwencji pozycja zero reprezentuje wejście początkowe. Budżet
ogranicza liczbę dodatkowych pozycji zachowywanych w harmonogramie. Dziewięć
warstw z jednym dodatkowym miejscem daje `[0, 5]`. Przy ośmiu miejscach odstępy
pierwiastkowe dają `[0, 3, 6]`.

### Punkty kontrolne tensorów {#tensor-checkpoints}

W interpreterze kodu bajtowego `core.math.advanced.checkpoint(segment, inputs)`
uruchamia segment tensorowy jeden raz. Zwracany `GradientCheckpoint` jest
właścicielem segmentu i jego tensorów wejściowych. `value()` zwraca wynik w
przód, a `pullback(seed)` zwraca listę gradientów wejściowych w kolejności
wejść. Każdy `pullback` ponownie oblicza segment. Należy zaimplementować
`CheckpointSegment.forward` tak, aby ponowne odtworzenie dawało ten sam wynik
z zapisanych wejść. Jego metoda `pullback` otrzymuje te wejścia, ponownie
obliczone wyjście oraz nadchodzący gradient. Należy dostarczyć iloczyn
wektor–jakobian dla własnej operacji. Ziarno (`seed`) musi odpowiadać
kształtowi i urządzeniu wyjścia, a każdy zwracany gradient musi odpowiadać
swojemu wejściu.

Dla kwadratu z 3 ziarno −2 daje gradient −12.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

Dla sekwencji segmentów jednoargumentowych `optimal_checkpoint(layers, input)`
zachowuje wejście na granicy każdego bloku. Każdy blok zawiera maksymalnie
`ceil(sqrt(layers.len()))` warstw. Przebieg wsteczny odwiedza bloki w
odwrotnej kolejności, ponownie oblicza wyjścia każdego bloku i stosuje metody
`pullback` segmentów od ostatniego do pierwszego. Pusta sekwencja zwraca
wejście i przepuszcza ziarno bez zmian. Osobno kwalifikowana funkcja
`core.math.autodiff.checkpoint` oznacza aktywną taśmę gradientów w
interpreterze. Powyższego API tensorowego należy używać wtedy, gdy przebieg
wsteczny musi odtworzyć dostarczony segment.

### Skalowanie straty przy mieszanej precyzji {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` przyjmuje dodatnią,
skończoną wartość `Float`. `scale_loss` stosuje tę skalę przed zaokrągleniem
wyniku do precyzji pamięci tensora. Na przykład przy skali 4 zapisany gradient
`Float32` o wartości −10 po odskalowaniu daje −2.5.
`unscale_and_check(&mut grads)` aktualizuje każdy tensor na liście, włącznie z
widokami krokowymi (strided). Zwraca `false`, gdy dowolny wynik jest
nieskończony lub NaN. Ten krok zmniejsza skalę o połowę i zeruje licznik
wzrostu. Po 2000 kolejnych skończonych krokach skala ulega podwojeniu.
Aktualizacja zachowuje poprzednią skalę, jeśli nowa wartość uległaby niedomiarowi
do zera lub przepełnieniu do nieskończoności.

### Hesjany funkcji skalarnych {#hessians-of-scalar-functions}

`hessian(f)(&point)` wywołuje funkcję zwrotną raz i zwraca macierz kwadratową
`Matrix<Float>` w porządku wierszowym. Każda współrzędna wejściowa ma własną
pochodną, również współrzędne o równych wartościach. Pusty punkt daje macierz
zero na zero. Funkcja zwrotna przyjmuje współdzielony `Vector<Float>` i zwraca
skończoną wartość `Float`. Do odczytu współrzędnej służy `point.get_or(i, 0.0)`.

`hvp(f, &point, &direction)` oblicza iloczyn hesjanu przez wektor kierunku w
jednym przebiegu kierunkowym. Przyjmuje po jednej skończonej składowej kierunku
na każdą współrzędną wejściową. Dla `f(x, y) = x³ + 2xy + xy²` w punkcie
`(-2, 3)` wiersze hesjanu to `[-12, 8]` oraz `[8, -4]`. Kierunek `(2, -3)`
daje `(-48, 28)`.

Obie operacje różniczkują instrukcje skalarne osiągnięte przez funkcję zwrotną.
Odrzucają nieskończoną współrzędną wejściową i zgłaszają błąd, jeśli funkcja
zwrotna zapisze różniczkowaną współrzędną w polu rekordu.

### Skalarne pochodne w trybie w przód {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` zwraca `JVPResult`. Wywołanie `primal()` zapożycza
wartość `f(x)`, a `tangent()` zapożycza pochodną kierunkową. Funkcja zwrotna
wykonuje się raz. Dla kwadratu z 3 kierunek −2 daje wartość pierwotną 9 i
pochodną kierunkową −12. Zerowy kierunek daje zerową pochodną kierunkową.
Dla funkcji zawsze zwracającej 3 pochodna kierunkowa wynosi zero, nawet gdy
jej wejście również wynosi 3.

Interpreter oraz natywny backend macOS obsługują te wielomiany typu `Float`,
w tym funkcje zwrotne przechwytujące niezależny współczynnik. Zagnieżdżone
nagrywanie gradientu zgłasza błąd różniczkowania wyższego rzędu. Przekazanie
rekordu z własną implementacją `Differentiable` zgłasza błąd nieobsługiwanego
nośnika podczas skalarnego różniczkowania w przód.

### Gradienty skalarne w interpreterze {#scalar-gradients-in-the-interpreter}

`grad(f)` zwraca funkcję pochodnej. `value_and_grad(f)` zwraca funkcję, która
wylicza wartość pierwotną raz i zwraca zarówno wartość, jak i jej pochodną.
Typ wejściowy tych synchronicznych funkcji implementuje `Differentiable` oraz
`Copy`. Świadek `Copy` gwarantuje, że wycofanie wejścia nie uruchomi
destruktora użytkownika. Ogólne interfejsy `vjp` i `jvp` przyjmują wejście
typu `Differentiable`. Ich taśma skalarna wykonuje arytmetykę `Float` w
interpreterze.

Dla `f(x) = (x − 2)⁴ + x` wywołanie `value_and_grad(f)(4.0)` daje `(20.0, 33.0)`,
a `value_and_grad(f)(-1.0)` daje `(80.0, -107.0)`.

`grad_argnums(f, positions)` przyjmuje funkcję zwrotną z jednym argumentem
pozycyjnym. Wybór `[0]` zwraca listę zawierającą kowektor styczny (cotangent)
tego argumentu. Wybór `[]` wywołuje funkcję zwrotną raz i zwraca pustą listę.
Powtórzona pozycja lub indeks spoza listy parametrów funkcji zwrotnej zgłasza
błąd w momencie konstruowania transformacji.

`jacobian` oraz `gnvp` przyjmują funkcję zwrotną typu `fn(&Vector<Float>) ->
Vector<Float>`. Ich wejścia i pochodne są wektorami. Wykonywanie tych
iloczynów na niepustych wektorach wymaga nagrywania agregatów, czego skalarna
taśma interpretera nie obsługuje.

`vjp(f, x)` wywołuje `f` raz. Wynik przechowuje wartość pierwotną oraz nagrane
operacje. Wywołanie `primal()` zapożycza tę wartość, a `pullback(seed)` mnoży
pochodną przez ziarno kowektora stycznego. Każdy `pullback` rozpoczyna się od
podanego ziarna, dzięki czemu wynik można wykorzystać ponownie po
zróżniczkowaniu innego wejścia.

Dla `f(x) = x³ − 4x + 1` wartość pierwotna w punkcie 2 wynosi 1, a pochodna
wynosi 8. Ziarno −0.5 daje −4. W punkcie −1 wartość pierwotna wynosi 4, a
pochodna −1. Ziarno 3 daje wtedy −3. Interpreter zachowuje nagraną taśmę
skalarną po wyjściu wyniku poza zakres, więc powtarzane nagrania mogą zwiększać
zużycie pamięci.

W interpreterze każde nagranie skalarne może pomieścić do 65 536 węzłów
tensorowych. Wejście, wyniki pośrednie oraz wszelkie osobno nagrane operandy
wliczają się do tego limitu. Jeśli taśma nie może przechować kolejnej
operacji, interpreter odrzuca to różniczkowanie. Nowe nagranie rozpoczyna się
z własną pojemnością.

Podczas skalarnego nagrywania gradientu typu `Float` wybrana numeryczna metoda
źródłowa wnosi arytmetykę wykonywaną przez swoje ciało. Odbiornik oraz jawne
argumenty zachowują swoje połączenia gradientowe poprzez wywołanie, podobnie
jak zwracany skalar. Dotyczy to wartości bezpośrednich oraz lokalnych
referencji przekazywanych do `self` przez wartość. Odbiorniki referencyjne,
których pochodzenia na taśmie gradientów nie da się odtworzyć, powodują błąd
nieobsługiwanego gradientu. Wbudowana reguła pochodnej dla nazwy takiej jak
`sin` ma zastosowanie, gdy wykonuje się ta operacja wbudowana. Metoda
źródłowa o tej nazwie podąża za własnym ciałem.

To zachowanie interpretera nie ustanawia różniczkowania tensorowego ani
natywnego, ani nie waliduje osobnej transformacji kompilatora dla funkcji
`@differentiable`. Zobacz
[kompilacja autodiff](/pl/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Skalowana uwaga iloczynu skalarnego {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` przyjmuje zapytania
o kształcie `[B,H,Q,D]`, klucze o kształcie `[B,H,K,D]` i wartości o kształcie
`[B,H,K,V]`. Jej wyjście ma kształt `[B,H,Q,V]`. Wszystkie trzy tensory
współdzielą urządzenie. Każda partia i głowica oblicza własny `softmax` nad
kluczami ze skalą `1 / sqrt(D)`. Szerokość cech musi być dodatnia, a niepusta
sekwencja zapytań wymaga co najmniej jednego klucza.

`memory_efficient_attention_pullback(q, k, v, dy)` przyjmuje kowektor styczny
o kształcie wyjścia i zwraca trzy gradienty wejściowe w kolejności: zapytania,
klucze i wartości. Funkcja `pullback` ponownie oblicza po jednym wierszu wag
uwagi naraz. Obie funkcje obsługują tensory CPU `Float` i `Float32` w
interpreterze. Dla tej operacji należy wywoływać tensorowy `pullback`
bezpośrednio.

Dla jednej partii i jednej głowicy zapytania `[0, ln(3)]` oraz klucze `[0, 1]`
dają prawdopodobieństwa wierszy `[1/2, 1/2]` oraz `[1/4, 3/4]`. Z wartościami
`[[2, -1], [6, 3]]` wyjście wynosi `[[4, 1], [5, 2]]`. Wyjściowy kowektor
styczny `[[2, -1], [-3, 2]]` daje gradienty zapytań `[1, -0.75]`.

### Wartości styczne i współczynniki skalarne {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` definiuje `Differentiable` oraz `AutodiffScalar`.
Oba są dostępne poprzez `core.math` i `core.math.autodiff`. Wywołanie
`primal.zero_tangent()` daje element neutralny dodawania. Wektor zachowuje
swoją długość, macierz zachowuje liczbę wierszy i kolumn, a tensor dynamiczny
używa kształtu i urządzenia tensora pierwotnego.

`Float`, `Vector<Float>` oraz `Matrix<Float>` implementują `Differentiable`.
Ich wartości styczne mają ten sam typ co wartość pierwotna. `scale_tangent`
mnoży każdy element przez podany współczynnik i zwraca przeskalowaną wartość
styczną. Tensory dynamiczne implementują protokół dla elementów spełniających
`AutodiffScalar`, który rozszerza `RealField` o
`from_float(value: Float) -> Self`.

Konwersja `Float` zachowuje współczynnik. Konwersja `Float32` zaokrągla do
binary32. Na przykład 16777217 konwertuje się na 16777216 jako `Float32` i
pozostaje 16777217 jako `Float`. Te konwersje pozwalają regułom tensorowym
wyrażać stałą w typie elementu. Samodzielna skalarna implementacja
`Differentiable` dotyczy typu `Float`. Rekordy zdefiniowane przez użytkownika
mogą implementować protokół bezpośrednio. `@derive(Differentiable)` zgłasza
ostrzeżenie `W0507`, ponieważ kompilator nie posiada generatora dla tego
protokołu.

---

## Warstwa 7 — Sieci neuronowe {#layer-7-neural-networks}

Kontrakt przebiegu w przód wybiera się na podstawie zależności wymaganych przez
warstwę. `Module<In, Out>` posiada bezkontekstowe `forward(&self, input: In) -> Out`.
`StochasticModule<In, Out>` deklaruje `using [Random, ComputeDevice]` na tej
samej operacji. `Random` należy zaimportować z `core.context.random`, a
`ComputeDevice` z `core.math.gpu`. Oba protokoły udostępniają `parameters()` i
`parameters_mut()` do zapożyczania wag tensorowych.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` oraz warstwy normalizacji
implementują `Module`. Ich konstruktory mogą wymagać urządzenia lub losowej
inicjalizacji, nawet jeśli ich przebieg w przód jest bezkontekstowy.
`Dropout`, `MultiHeadAttention`, `FeedForward` oraz `TransformerBlock`
implementują `StochasticModule`. Bloki uwagi i transformera przyjmują
`AttentionInput(input, mask)`. Dla modelu przestrzeni stanów zawierającego
uwagę należy użyć ograniczenia stochastycznego podczas wywoływania `Jamba`,
`JambaLayer` lub `MoETransformerBlock`.

`Dropout.new(p)` akceptuje `0 ≤ p < 1` i uruchamia się w trybie treningu.
`eval()` przełącza go w tryb wnioskowania (inference). Wnioskowanie oraz
trening z `p == 0` zwracają wejście bez zmian i wykonują zero losowań. Przy
dodatnim `p` operacja w przód próbkuje maskę i skaluje zachowane elementy
przez `1 / (1 - p)`. Wywołanie wstrzykniętego dostawcy `Random`
zaimplementowanego za pomocą zwykłych metod rekordu może również zakończyć się
niepowodzeniem w czasie wykonania podczas wybierania metody dostawcy.

Dla rekordów parametrów ze stanem gradientu należy używać `Parameterized.params()`
i `params_mut()`. `Parameter.from_tensor(data)` przyjmuje istniejący tensor
zmiennoprzecinkowy. `Parameter.new(shape)` tworzy zera i wymaga `ComputeDevice`.
Optymalizator otrzymuje mutowalne referencje do parametrów w `step` i `zero_grad`.
Zarówno `SGD.simple(lr)`, jak i `AdamW.new(lr, weight_decay)` obsługują odczyt
i zmianę współczynnika uczenia poprzez `Optimizer`.

`core.math.simple.train` przyjmuje model implementujący jednocześnie
`Trainable<SimpleTensor, SimpleTensor>` oraz `Parameterized`. Należy
zaimplementować `zero_grad`, aby wyzerować gradienty modelu, oraz `backward`,
aby zakumulować podaną pochodną w jego parametrach. Każda niepusta partia
dostarcza po jednym całkowitoliczbowym indeksie klasy na wiersz logitów. Pętla
treningowa zeruje gradienty, uruchamia przebiegi modelu w przód i wstecz,
a następnie przekazuje `params_mut()` do `AdamW.step`. Optymalizator zachowuje
swoje momenty pomiędzy epokami w ramach tego samego wywołania `train`. Pusta
epoka pozostawia wagi bez zmian.

Rozważmy na przykład model dwuklasowy, który do zerowych wejść dodaje po
jednym przesunięciu (bias) na klasę. Ustawmy oba przesunięcia na `1.0` i
trenujmy na klasie `1`, raz na epokę. Na interpreterze VBC CPU dwie epoki
przy wbudowanym współczynniku uczenia `0.001` i rozpadzie wag `0.01` dają
przesunięcia około `0.9979800363` i `1.0019799639`. Zgłaszana strata spada z
`0.6931` do `0.6921`.

W trybie treningu `BatchNorm.new(channels).forward(input)` zachowuje oś 1 dla
kanałów i oblicza średnią oraz wariancję populacyjną każdego kanału wzdłuż
partii oraz wszystkich osi przestrzennych. Wyjście ma ten sam kształt co
wejście. Przy początkowej skali równej jeden i przesunięciu równym zero kanał
ze stałym wejściem daje same zera.

| Operacja | Wejścia |
| --- | --- |
| `Linear.new` | Szerokość wejścia, szerokość wyjścia, flaga przesunięcia (bias) |
| `Embedding.new` | Rozmiar słownika, szerokość osadzenia |
| `Conv2d.new` | Kanały wejściowe, kanały wyjściowe, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Wycinek kształtu / szerokość / liczba cech |
| `MultiHeadAttention.new` | Szerokość osadzenia, liczba głowic, prawdopodobieństwo dropoutu |
| `FeedForward.new` | Szerokość, szerokość ukryta, prawdopodobieństwo dropoutu, aktywacja |
| `TransformerBlock.new` | Szerokość, liczba głowic, szerokość ukryta, prawdopodobieństwo dropoutu |
| `RoPE.new` | Dodatnia parzysta szerokość i dodatnia baza częstotliwości |
| `SGD.new` | Współczynnik uczenia, pęd (momentum), rozpad wag |
| `CosineScheduler.new` | Współczynnik początkowy, współczynnik minimalny, kroki rozgrzewki, łączna liczba kroków |
| `LinearWarmup` | `target_lr` i `warmup_steps` |
| `cross_entropy_loss` | Zmiennoprzecinkowe logity `[batch, classes]` i całkowitoliczbowe indeksy klas `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Tensory predykcji i celu |
| `clip_grad_norm` | Mutowalna lista parametrów i nieujemna maksymalna norma |

Funkcje aktywacji obejmują `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis`
oraz `softplus`.

---

## Warstwa 8 — SSM i obliczenia rozproszone {#layer-8-ssm-distributed}

### `math.ssm` — modele przestrzeni stanów {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

W interpreterze kodu bajtowego `DataParallel<M, I, O>.new(model, devices)`
konfiguruje klonowalny `Module<DynTensor<I>, DynTensor<O>>` do przetwarzania
partii wierszy. `I` oraz `O` przyjmują domyślnie typ `Float`. Należy przekazać
niepusty wycinek wpisów `Device.CPU`. Dla jednego wpisu CPU `forward` wywołuje
oryginalny model raz. Przy wielu wpisach odwiedza niepuste fragmenty (shards)
w kolejności, przekazując każdemu klon modelu. Rozmiary fragmentów różnią się
co najwyżej o jeden wiersz, przy czym dodatkowe wiersze przydzielane są
pierwszym fragmentom. Na przykład pięć wierszy i dwa wpisy dają partie po
trzy i dwa wiersze. Wyjścia są łączone wzdłuż osi zero w kolejności wejściowej.
Pusta partia przechodzi przez oryginalny model raz.

`parameters()` i `parameters_mut()` udostępniają wagi oryginalnego modelu.
Zmiany tam wprowadzone są widoczne dla klonów utworzonych przez kolejne
wywołanie `forward`. Wpisy GPU są odrzucane przy konstruowaniu opakowania. Na
macOS natywna kompilacja wieloreplikowego `forward` może zatrzymać się przed
wykonaniem, gdy kompilator nie może określić pamięci spakowanej tablicy poprzez
gałęzie.

`ProcessGroup.world()` odczytuje zmienne uruchomionego workera `WORLD_SIZE` i
`RANK`, albo zmienne Open MPI `OMPI_COMM_WORLD_SIZE` i `OMPI_COMM_WORLD_RANK`.
Każda para musi być dostarczona łącznie. Jeśli istnieją obie pary, ich
rozmiary i rangi muszą się zgadzać. Bez żadnej z par proces ma rangę zero w
świecie o rozmiarze jeden. `ProcessGroup.from_ranks(ranks)` przyjmuje niepustą,
uporządkowaną listę rozłącznych rang świata. Jej `rank()` to pozycja
wywołującego na tej liście. Wywołujący spoza grupy nie może uczestniczyć.
[Środowisko workerów](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Środowisko Open MPI](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

W grupie jednoelementowej redukcje zachowują przekazane wartości. `all_gather`
i `gather` dodają wiodącą oś o długości jeden. `broadcast` i `gather`
identyfikują swoje źródło lub cel według rangi świata. Operacja zbiorowa
wymagająca drugiego procesu zgłasza, że transport międzyprocesowy jest
niedostępny.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
dzieli cechy wyjściowe w ramach grupy. Przy wyłączonym zbieraniu każda ranga
zwraca własne kolumny wyjściowe.
`RowParallelLinear.new(in_features, out_features, group, input_is_parallel)`
dzieli cechy wejściowe. Oba konstruktory wymagają `Random` i `ComputeDevice`,
a dzielona liczba cech musi dzielić się bez reszty przez rozmiar grupy.
`with_bias()` dodaje trenowalne przesunięcie zainicjalizowane zerami.
`parameters_mut()` udostępnia lokalną macierz wag, a po niej jej opcjonalne
przesunięcie.

`RowParallelLinear.local_contribution(input)` oblicza lokalny iloczyn przed
sumowaniem lub dodaniem przesunięcia. Dla pełnego wejścia `[1, 2, 3, 4]` i
lokalnych wierszy wag `[1, 2]` oraz `[3, 4]` dwa wkłady wynoszą `5` i `25`.
Przy włączonym `input_is_parallel` należy przekazać wyłącznie cechy wejściowe
tej rangi. Pełne wierszowo-równoległe `forward` sumuje wkłady i dodaje
przesunięcie raz. Wymaga ono operacji zbiorowej grupy, podobnie jak zbierające
kolumnowo-równoległe `forward`.

`DistributedDataParallel` przyjmuje model oraz grupę procesów.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` przyjmuje
uporządkowaną listę jednoargumentowych etapów `CheckpointSegment<T>` oraz ich
rang świata. Dla lokalnego `OneFOneBSchedule` wywołanie
`forward_backward_1f1b(inputs, &objective)` przepuszcza każdą mikropartię przez
każdy etap, stosuje skalarną funkcję celu, a następnie wywołuje `pullback`
każdego etapu w odwrotnej kolejności. Zdalne umiejscowienie kończy się błędem
przed uruchomieniem pierwszego etapu. Pozostałe warianty harmonogramu nie
posiadają egzekutora.

Funkcja celu jest jednoargumentowym `CheckpointSegment<T>`, którego wyjście ma
jeden element. Jej `pullback` otrzymuje ziarno równe `1 / num_microbatches`.
Zwrócony `PipelineStep<T>` udostępnia średnią stratę poprzez `mean_loss()` oraz
po jednym gradiencie wejściowym na mikropartię, w kolejności wejść, poprzez
`input_gradients()`. Dla wejść `2` i `−1`, etapów `x²` i `3x + 1` oraz
kwadratowej funkcji celu średnia strata wynosi `92.5`, a gradienty wejściowe
to `156` i `−24`.

`FSDP<M, In, Out>` opakowuje `Module<In, Out>`. Typy wejścia i wyjścia mają
domyślnie typ `DynTensor<Float>`. W grupie jednoelementowej każdy parametr i
jego gradient zachowują swoje pierwotne kształty i wartości. Wywołania
`parameters_mut()` zmieniają model używany przez następne `forward`.
`NoShard` i `ShardGradOp` mogą uruchomić zreplikowany przebieg w przód lokalnie.
Przy kilku uczestnikach `FullShard` wymaga wymiany parametrów, a
`reduce_scatter_grads()` wymaga wymiany gradientów. Żądanie którejkolwiek
wymiany lub konfiguracja mieszanej precyzji powoduje błąd przed wywołaniem
modelu lub aktualizacją parametrów.

`ActorMesh.spawn(dims, init, capacity)` tworzy lokalnych aktorów oraz
ograniczone kolejki pocztowe FIFO. Program uruchamiający obsługuje jednego
hosta. Wywołuje `init(rank)` raz dla każdego logicznego GPU i gniazda potoku w
kolejności rang. Na przykład `MeshDims.new(1, 2, 2)` tworzy czterech aktorów o
rangach od 0 do 3. Do odczytu bieżącego stanu aktora służy `mesh.state_at(rank)`.

`mesh.broadcast(message)` należy wywołać z klonowalnym komunikatem typu aktora.
Zwrócona `List<Bool>` rejestruje, czy każda skrzynka przyjęła komunikat w
kolejności rang. Pełna lub zamknięta skrzynka zwraca `false`. Wywołanie
`mesh.process_one(rank)` dostarcza najstarszy komunikat do tego aktora i
zwraca jego opcjonalną odpowiedź. Pusta skrzynka zgłasza `TryRecvError.Empty`,
gdy jest otwarta, oraz `TryRecvError.Disconnected` po zamknięciu.

`mesh.slice_mesh(selector)` wybiera rangi wzdłuż osi hosta, GPU i potoku. Dwa
nakładające się wybory adresują tych samych aktorów. Do metody `broadcast`,
`process_one` lub `close` wycinka należy przekazać oryginalną siatkę (`mesh`).
Dla siatki z dwoma GPU i dwoma gniazdami potoku wybranie GPU 1 i wszystkich
gniazd potoku wskazuje na rangi 2 i 3.

`RdmaRef<T>.from_local(value, actor)` przenosi własność do transportu. Należy
dostarczyć zaufany `RdmaContext` z unikalnym identyfikatorem domeny i
zaimplementować `RdmaPayload` dla typu wartości. Każdy token regionu
identyfikuje pojedynczą generację rejestracji. `fetch` i `write` sprawdzają
domenę i żywotność przed transferem. Rejestracja może wygasnąć po
`is_valid()`, więc dostawca musi ponownie sprawdzić właściciela i generację
podczas odczytu lub zapisu. Biblioteka standardowa nie dostarcza sprzętowego
sterownika RDMA.

---

## Warstwa 9 — Agenty, RAG, mechanizmy ochronne {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` przyjmuje komunikat systemowy i dostarcza schemat
JSON Schema zwracany przez `T.json_schema()`. Na typie wynikowym należy
zaimplementować `JsonSchemaType` oraz
`TryFrom<JsonValue, Error = AgentParseError>`. Przykłady przekazywane do
`add_example` używają `core.encoding.json.JsonValue`. `parse_response`
akceptuje kompletny dokument JSON lub odpowiedź JSON w bloku kodu
(fenced JSON), odrzuca zduplikowane klucze obiektów i propaguje błąd konwersji
typu wynikowego. Błąd składniowy przenosi swoje przesunięcie w bajtach w
odpowiedzi.

`FunctionCall.parse_arguments<T>()` odczytuje jeden kompletny dokument JSON z
wywołania. Aby zwalidować zdekodowane argumenty, należy zaimplementować
`TryFrom<JsonValue, Error = AgentParseError>` na `T`. Końcowy tekst po
dokumencie, bloki Markdown oraz wartości odrzucone przez konwersję zwracają
błąd.

`PromptTemplate<Params>` wykorzystuje wartości tekstowe dostarczane przez
`Params.to_map()`. Dla szablonu takiego jak `é {name}, {name}` wyrenderowanie
z nazwą `Ada` daje `é Ada, Ada`. Renderowanie zachowuje nieznane symbole
zastępcze oraz nawiasy klamrowe wewnątrz wartości zastępujących. Do
sprawdzenia, czy każdy symbol zastępczy ma dostarczoną wartość, służy
`validate(&params)`.

`Agent.think(&mut self, observation: Text)` zwraca odpowiedź `Text`.
`Agent.act(&mut self, action: Text)` zwraca `Result<JsonValue, Error>`. Jego
wartość sukcesu używa `core.encoding.json.JsonValue`. Obie metody otrzymują
posiadane (owned) żądanie, które stanowy agent może zapisać po powrocie z
wywołania.

Narzędzie `Tool` rejestruje się za pomocą `LLMAgent.with_tool(tool)` lub
`ReActAgent.with_tool(tool)` i dalej używa się zwróconego agenta.
`Tool.execute` otrzymuje współdzieloną mapę `Map<Text, JsonValue>` i zwraca
`Result<JsonValue, Error>`. Narzędzie dodające liczbę znaków etykiety do
liczby otrzymuje tekst `é,к` oraz liczbę całkowitą `7` z wywołania
`score(label="é,к", count=7)` i może zwrócić `JsonValue.JsonInt(10)`. Forma
JSON `{"name":"score","arguments":{"label":"x","count":3}}` przekazuje te same
typy argumentów. Nieznane narzędzie lub niepoprawnie sformułowany argument
nazwany zwraca błąd.

Udane wywołanie narzędzia dodaje jego wynik JSON do konwersacji. Wykonanie
ReAct prezentuje ten wynik modelowi jako kolejną obserwację, albo prezentuje
błąd, gdy narzędzie zawiedzie. Ostateczna odpowiedź kończy pętlę. Wyczerpanie
limitu `with_max_iterations(n)` zwraca błąd. Zastąpienie narzędzia pod tą
samą nazwą zachowuje narzędzie w każdym innym agencie, który nadal jest jego
właścicielem. Kolejne bezpośrednie wywołania `act` na tym samym
zarejestrowanym `LLMAgent` mogą zgłosić diagnostykę zapamiętanej referencji
podczas sprawdzania typów.

`LLMAgent` podczas generowania odpowiedzi uwzględnia prompt systemowy oraz
wcześniejsze tury. `generate(&prompt)` odczytuje historię konwersacji.
`think(observation)` zapisuje ponadto wiadomość użytkownika i odpowiedź
asystenta jako jedną turę. Wywołanie `reset()` czyści tury i zachowuje prompt
systemowy.

`with_max_tokens(n)` ogranicza każdą odpowiedź do `n` wygenerowanych tokenów.
Zerowy budżet pomija wywołanie modelu. Przy dodatnim budżecie tokenizer musi
dostarczyć niepusty prefiks. Model otrzymuje pełny prefiks w każdym kroku i
zwraca logity o kształcie `[1, długość prefiksu, słownik]`. Generowanie
zatrzymuje się przed dodaniem do odpowiedzi tokenu EOS (identyfikator tokenu 2).

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` przyjmuje odrębne
implementacje protokołu `Guardrail`. Na przykład wejściowy
`LengthGuardrail.max_only(3).with_truncation()` przekazuje agentowi `"écl"`
dla obserwacji `"éclair"`. Reguła wyjściowa sprawdza odpowiedź z `think`.
Zablokowana akcja zwraca błąd przed dotarciem `act` do bazowego agenta.

`GuardedAgent<A>` dla obu typów polityk przyjmuje domyślnie `GuardrailChain`.
Łańcuch będący właścicielem heterogenicznych reguł zgłasza błąd czasu wykonania
podczas zwalniania reguły o wymazanym typie. Powtarzane wywołania mutowalne
na agencie z tymi łańcuchami mogą również powodować diagnostykę zapamiętanej
referencji podczas sprawdzania typów. Konkretne typy reguł zachowują informacje
o swojej własności.

`LlmTokenizer.encode(&text)` zwraca `List<U32>`, a `decode(tokens)` przyjmuje
`&[U32]`. Aby przekazać identyfikatory tokenów do modelu, należy zbudować
tensor CPU za pomocą `DynTensor.from_indices(values, shape)`. Wartości
wejściowe to `&[USize]` w porządku wierszowym, a ich liczba musi być równa
iloczynowi wymiarów. `to_indices()` zwraca dokładne wartości całkowitoliczbowe
w porządku wierszowym.

`SpeculativeDecoder.new(draft, target, k)` przyjmuje dwa modele przyczynowe
implementujące `Module<DynTensor<USize>, DynTensor<Float>>`. Do
`generate_step(&ids)` należy przekazać niepusty tensor tokenów CPU o kształcie
`[1, długość]`. Każdy model otrzymuje kompletny prefiks i zwraca logity o
kształcie `[1, długość prefiksu, słownik]`. Model roboczy (draft) proponuje `k`
zachłannych tokenów. Pojedyncze wywołanie modelu docelowego (target) sprawdza
propozycje względem predykcji z poprzedzających pozycji wejściowych.

Wynikiem jest para zawierająca wyemitowaną listę `List<U32>` oraz jej długość.
Przy pierwszej niezgodności lista kończy się poprawką modelu docelowego. Jeśli
wszystkie propozycje się zgadzają, lista zawiera jeden dodatkowy token modelu
docelowego. Budżet równy zero wywołuje model docelowy raz i zwraca jeden token.

`ContinuousBatcher.new(model, max_batch_size)` przyjmuje dodatni rozmiar
partii. Identyfikatory tokenów i budżet generowania zgłasza się przez
`add_request`, zachowując zwrócony identyfikator żądania. Każde `step()`
przyjmuje zakolejkowane żądania w kolejności przybycia, wykonuje jedno
wywołanie modelu dla aktywnych żądań potrzebujących tokenów i zwraca
ukończone pary `(id, tokens)`. Żądanie kończy się po wyczerpaniu budżetu
tokenów lub na tokenie EOS (identyfikator 2). Żądanie o zerowym budżecie
zwraca pustą listę. Dodatni budżet wymaga niepustego prefiksu.

Model otrzymuje tensor CPU dopełniony z prawej strony o kształcie
`[batch, time]` i zwraca logity o kształcie `[batch, time, vocabulary]`.
Harmonogram pobiera każdą predykcję z końcowego tokenu danego żądania. Krok
zawierający wyłącznie żądania o zerowym budżecie pomija wywołanie modelu.

W interpreterze `sample_top_p(logits, p)` traktuje elementy niepustego
`DynTensor<Float>` jako jeden rozkład. Sortuje prawdopodobieństwa tokenów od
najwyższego do najniższego, zachowuje najkrótszy prefiks, którego suma
prawdopodobieństw wynosi co najmniej `p`, i losuje z tego prefiksu. Zwracana
wartość `U32` jest indeksem w logicznym porządku wierszowym. Przy zerowej
masie prawdopodobieństwa próbnik wybiera najbardziej prawdopodobny token. Pusty
tensor lub `p` spoza przedziału `[0, 1]` zgłasza błąd. Backend natywny obniża
tę operację do `argmax` dla każdego `p`.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` buduje warstwę wnioskowania z
warstwy `Linear` i zachowuje jej opcjonalne przesunięcie. Każdy wiersz
wyjściowy macierzy wag otrzymuje własną skalę i punkt zerowy. Obie
obsługiwane szerokości kodu, 4 i 8 bitów, wykorzystują pamięć bajtów ze
znakiem. W interpreterze `forward` przyjmuje wektor wejściowy lub partię
wektorów, których ostatni wymiar odpowiada szerokości wejścia.

`CallableTool<Params, Output>` parsuje jeden dokument JSON i wywołuje
dostarczoną funkcję, gdy `Params.try_from` akceptuje jego wartość. Należy
zaimplementować `JsonSchemaType` oraz
`TryFrom<JsonValue, Error = AgentParseError>` na typie parametru oraz
`Into<JsonValue>` na typie wyjściowym. Na przykład narzędzie podwajające
nieujemną liczbę całkowitą zwraca `JsonValue.JsonInt(14)` dla tekstu
argumentu `7`. Niepoprawny JSON oraz wartości odrzucone przez typ parametru
generują błąd.

`FunctionCallingAgent.with_tool(tool)` rejestruje `ExecutableTool`. Jego
schemat dostarcza nazwę, opis oraz schemat parametrów wysyłane do modelu.
`generate_with_tools(messages)` akceptuje odpowiedź modelu zawierającą tablicę
`tool_calls`. Każdy wpis podaje identyfikator, nazwę oraz wartość argumentu
JSON. Na przykład ta odpowiedź wywołuje po kolei dwa narzędzia arytmetyczne.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Gdy `offset` dodaje trzy, a `scale` mnoży przez trzy, kolejne wejście modelu
zawiera `5` pod `first` oraz `12` pod `second`. Błędy narzędzi również przenoszą
swój identyfikator wywołania. Następnie model może zwrócić swój końcowy tekst.
Partia przekraczająca pozostały budżet nie wykonuje żadnego wywołania. Brakujący
argument lub pusta partia zwraca błąd. `ToolChoice.Required` wymaga
początkowego wywołania, `Specific(name)` sprawdza całą partię względem tej
nazwy, a `None` pomija wywoływanie narzędzi.

`FunctionCallResult.success(id, value).to_message_content()` zwraca
`MessageContent.FunctionResultContent`. Jego publiczne pole `name` zawiera
identyfikator wywołania, a publiczne pole `content` zawiera tekst JSON wyniku.

`MemoryStore.new(model, dimension)` przyjmuje model osadzający (embedding model),
który dla każdego tekstu zwraca jeden skończony, niezerowy wektor o podanym
wymiarze. `add(content, metadata)` zapisuje jeden wpis.
`add_batch(contents, metadata_list)` paruje każdy tekst z mapą metadanych na
tej samej pozycji i wymaga list o równej długości.

`retrieve(&query, k)` zwraca do `k` par złożonych z tekstu i podobieństwa
kosinusowego, uporządkowanych według wyniku, z wcześniejszymi wpisami na
pierwszym miejscu w razie remisu. Pusty magazyn lub zerowy limit zwraca pustą
listę bez wywoływania modelu. `remove(predicate)` usuwa każdy wpis, którego
metadane spełniają predykat.

### `math.guardrails` {#math-guardrails}

Wywołanie `ClassificationResult.new()` tworzy pusty wynik. `set_score(label, score)`
zapisuje lub zastępuje pewność z przedziału od 0 do 1 włącznie. `get(&label)`
zwraca `Maybe<Float>`. Brakująca etykieta zwraca `Maybe.None`. Wynik równy
zero zwraca `Maybe.Some(0.0)`. `exceeds_threshold(&label, threshold)` akceptuje
równość i zwraca `false` dla brakującej etykiety.

| API | Przeznaczenie |
|---|---|
| `ContentClassifier.new(model)` | Opakowuje model z domyślnymi progami kategorii. |
| `Guardrail` | Protokół do sprawdzania tekstu wejściowego i wyjściowego. |
| `PIIFilter.with_patterns(patterns, replacement)` | Używa dostarczonych przez wywołującego wzorców redakcji i tekstu zastępującego. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Sprawdza wyniki tematyczne względem skonfigurowanych list. |
| `GuardrailChain.new(mode)` | Łączy kontrole wejścia i wyjścia w ramach `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Dołącza osobne kontrole do wejścia i wyjścia agenta. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight domyślnie wynosi 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` przyjmuje zapożyczony wycinek dokumentów. Wywołujący może
zbudować lokalną listę `List<Document>` i przekazać jej wycinek do
generycznego magazynu. Magazyn przechowujący dokumenty po zakończeniu
wywołania musi posiadać zatrzymywane dane na własność. Implementacja HNSW
klonuje dokumenty posiadające osadzenia.

`TextChunker.chunk` mierzy rozmiar i nakładkę w wartościach skalarnych Unicode.
Separator wlicza się do docelowego rozmiaru. Przy rozmiarze docelowym cztery,
nakładce jeden oraz `|` jako separatorze, `A𝄞|λ|界` daje `A𝄞|λ` oraz `λ|界`.
Akapity pozostają nienaruszone, więc fragment może przekroczyć rozmiar
docelowy.

`TextChunker.chunk_with_metadata(&text, &metadata)` zwraca listę dokumentów.
Każdy dokument jest właścicielem mapy metadanych z dostarczonymi wpisami,
liczonym od zera `chunk_index` oraz liczbą `total_chunks`. Tekstowe pole
`source` dostarcza prefiks identyfikatora dokumentu. Na przykład źródło
`manual` daje `manual_0` i `manual_1`. Brakujące źródło lub źródło innego
typu daje prefiks `doc`. Mapa wejściowa zachowuje swoją pierwotną zawartość.

`Document.clone()` daje kopii własną mapę metadanych. Wpis metadanych można
zastąpić lub dodać w kopii, podczas gdy oryginalny dokument zachowuje swoje
wpisy.

`HNSWIndex.search(&query, k)` szereguje sąsiadów według odległości
euklidesowej i zwraca do `k` par identyfikatora dokumentu oraz wyniku
podobieństwa. Wynik wynosi `1 / (1 + distance)`, więc bliżsi sąsiedzi pojawiają
się jako pierwsi. Wyszukiwanie z `k = 0` zwraca pustą listę.

---

## Matematyka czysta {#pure-mathematics}

Interfejsy, modele wykonywalne oraz jawne założenia matematyczne używane przez
system weryfikacji i `theory_interop`. Wsparcie różni się w zależności od
gałęzi: zadeklarowany protokół, sprawdzenie prawa zwracające wartość
logiczną oraz dowód sprawdzony przez jądro dają różne gwarancje.

- **`algebra`** — grupy, pierścienie, ciała, kraty, moduły.
- **`graph`** — kategoryjne, symplicjalne i spektralne struktury grafowe.
  `graph.dijkstra` oblicza minimalne wagi z jednego wierzchołka w grafie
  skierowanym o nieujemnych wagach krawędzi. Zwracana mapa `Map` przypisuje
  zero wierzchołkowi początkowemu, nawet jeśli nie ma go w grafie, i pomija
  pozostałe wierzchołki nieosiągalne. Krawędzie równoległe oraz krawędzie o
  wadze zero uczestniczą w tym samym obliczeniu ścieżek. Interpreter wykonuje
  algorytm na `AdjacencyList`. Na macOS kompilacja natywna zatrzymuje się
  podczas rozwiązywania iteratora zakresu całkowitoliczbowego w skanowaniu
  minimalnej odległości.
- **`category`** — kategorie, funktory, transformacje naturalne,
  sprzężenia, monady, granice, kogranice.
- **`topology`** — topologia ogólna, rozmaitości, homologia.
- **`analysis`** (oraz `analysis_axioms`) — analiza rzeczywista, funkcjonalna, teoria miary.
- **`logic`** — zdania jako typy, termy dowodowe, rozstrzygalność.
- **`hott`** — kubiczna HoTT: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, a także konkretne nośniki `PathInt` (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). Dostawca ilorazu `Q` używa relacji `R`
  implementującej `QuotientRelation<A>`. Dla uporządkowanej pary `(a, b)`
  wyrażenie `R.at(a, b)` daje typ jej świadectwa. Mając świadka tego typu,
  `Q.relate(a, b, witness)` zwraca ścieżkę od `Q.class(a)` do `Q.class(b)`.
- **`hott_theorems`** — udowodnione twierdzenia HoTT o transporcie, grupoidzie
  ścieżek, `ap` oraz konkretnych właściwościach `PathInt` (zob. niżej).
- **`cubical`** — operacje na odcinku, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — operady, operady `E_n`, ∞-operady.
- **`number_theory`** (oraz `number_theory_axioms`) — liczby naturalne Peano,
  liczby pierwsze, podzielność, arytmetyka modularna.
- **`coding`** — binarny kod Hamminga `[7, 4, 3]` oraz płaszczyzna Fano `PG(2, 2)`
  (zob. niżej).

### Twierdzenia homotopijnej teorii typów (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` dowodzi własności transportu, grupoidu ścieżek,
funktorialności oraz ścieżek całkowitoliczbowych nad prymitywami z
`core.math.hott` przy zerowej liczbie deklaracji `axiom`:

| Grupa | Taktyka dowodowa | Udowodnione twierdzenia |
| --- | --- | --- |
| Lematy o transporcie (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Struktura grupoidu typów (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Funktorialność `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Konkretne prawa `PathInt` i równości | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Kodowanie algebraiczne (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding` implementuje doskonały binarny kod Hamminga `[7, 4, 3]` nad
`F_2` w czystej arytmetyce bitowej wraz z jego warstwą wagi 3 — siedmioliniową
płaszczyzną Fano `PG(2, 2)`. Słowa są maskami bitowymi typu `Int`, gdzie
współrzędna `j ∈ 1..=7` odpowiada bitowi `j - 1`, a kolumna `j` macierzy
kontroli parzystości `H` to `binary(j)`, dzięki czemu syndrom jednobitowego
błędu na współrzędnej `j` jest równy `j`.

| Element | Sygnatura / Wartość | Semantyka |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Maski wierszy kontroli parzystości kodu Hamminga `[7, 4]` |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Bezpętlowe zliczanie zapalonych bitów SWAR (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Waga modulo 2 (`0` lub `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` dla słów kodowych albo współrzędna `1..=7` jedynego najbliższego błędu jednobitowego |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` wtedy i tylko wtedy, gdy `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Koryguje dowolny błąd jednobitowy (identyczność na słowach kodowych) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Koder systematyczny umieszczający `d0..d3` na współrzędnych `3, 5, 6, 7` oraz bity parzystości na `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Wyodrębnia 4-bitową porcję danych (`0..15`) ze słowa kodowego |
| `hamming_codewords` | `fn() -> List<Int>` | Wszystkie 16 słów kodowych w kolejności rosnącej |
| `fano_lines` | `fn() -> List<Int>` | Siedem prostych Fano płaszczyzny `PG(2, 2)` jako 7-bitowe maski słów kodowych o wadze 3 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Siedem prostych Fano jako 3-punktowe podzbiory `{p, (p + 1) % 7, (p + 3) % 7}` zbioru `{0..6}` |

Udowodnione twierdzenia (`proof by auto`) w `core.math.coding`:
`hamming7_perfect_tiling` (kule o promieniu 1 wokół 16 słów kodowych jednoznacznie
pokrywają wszystkie 128 słów 7-bitowych) oraz `hamming7_weight_census` (dokładny
rozkład wag `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // uszkodzenie współrzędnej 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Modele kategoryjne i dowody praw {#categorical-models-and-law-evidence}

`InfinityCategory` deklaruje swój typ obiektów `Object`, typ strzałek `Arrow`
oraz czyste operacje końców `source` i `target`. Dla `p: &F` przy
`F: InfPresheaf<C>` wyrażenie `p.sections(c)` jest typem sekcji tego
presnopu w obiekcie `c`. Restrykcja wzdłuż `f: C.Arrow` przyjmuje sekcję
typu `p.sections(C.target(f))` i zwraca sekcję typu `p.sections(C.source(f))`.
Sekcja z innego presnopu lub z innego końca wymaga dowodu, że oba typy są
zgodne.

Witryna (site) paruje kategorię z topologią na tej kategorii. Mając
`category: C` oraz `topology: J`, gdzie `J: GrothendieckTopology<C>`,
wywołanie `Site.new(category, topology)` konstruuje `Site<C, J>`. Jej metody
`category()` i `topology()` zapożyczają dostarczone wartości. Na przykład na
kategorii z jednym obiektem i jego strzałką identycznościową najgrubsza
topologia wymaga, aby sito zawierało identyczność. Topologia, w której każde
sito pokrywa, akceptuje również sito puste.

Model końcowy `point_simplicial_set()` implementuje `InfinityTopos` z jednym
obiektem i jedną strzałką, oba typu `()`. Jego prezentacja presnopowa używa
kategorii pustej. W każdym stopniu pojedyncza pusta rodzina składowych
odpowiada stałemu sympleksowi w wierzchołku zero. Wzięcie ściany lub
degeneracji odrzuca sympleks w innym wierzchołku. Na tym modelu
`is_presentable()` zwraca `true`, a `is_cocartesian_closed()` sprawdza dwa
złożenia ewaluacji i transpozycji na jedynej strzałce. Obie metody zwracają
`Bool`.
[Model punktu końcowego](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Model `SheafInfinityTopos<C>` deklaruje swoją `Topology`, typ snopifikacji dla
każdego presnopu oraz typ snopa reprezentowalnego dla zanurzenia Yonedy. Dla
`site: Site<C, X.Topology>` wywołanie `construct_sheaf_topos<C, X>(site)`
wywołuje `X.from_site(site)` i zwraca wybrany przez wywołującego model `X`.
[Deklaracje snopów i witryn](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Dla morfizmów geometrycznych `f: X → Y` i `g: Y → Z` wywołanie
`compose_geometric(f, g)` zwraca morfizm z `X` do `Z`. Wywołanie
`apply_direct_image(&simplex)` stosuje działania obrazu prostego `f`, a
następnie `g`. Wywołanie `apply_inverse_image(&simplex)` stosuje działania
obrazu przeciwobrazowego `g`, a następnie `f`. Dwie środkowe kategorie muszą
się zgadzać. `id_geometric<X>()` dostarcza działania identycznościowe
zachowujące wejściowy sympleks. Biblioteka przechowuje deklaracje sprzężenia
i lewej dokładności jako wartości logiczne. Ewaluacja odwzorowania sympleksów
sprawdza jego działanie na tym wejściu.
[Deklaracje morfizmów geometrycznych](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
udostępnia `Category<Obj, Mor>` z jawnymi nośnikami obiektów i morfizmów.
`Mor` jest typem płaskim: `source` i `target` są operacjami, a nie indeksami
ograniczającymi to, jakie obiekty łączy morfizm. `compose(f, g)` oznacza **g po f**.
Jej sygnatura nie wymusza `target(f) == source(g)`; ogólny model musi obsłużyć
ten warunek dziedziny jawnie.

Metody `left_identity`, `right_identity` i `associativity` zwracają `Bool`.
Są to zapytania diagnostyczne. Zgodność z protokołem oraz zwrócone `true`
nie dowodzą uniwersalnych praw kategorii ani nie dostarczają wartości
dowodowych jądra.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
udostępnia `TerminalCategory`, implementujący `Category<(), ()>`. Ma jeden
obiekt i jedną strzałkę, więc każda para strzałek jest składalna. Jego
operacje identyczności, składania, źródła i celu są wykonywalne; zapytania o
prawa porównują wyrażenia zbudowane z tych operacji. Sprawdzanie kodu
źródłowego, generyczny konsument kategorii oraz serializacja/wykonanie VBC
testują ten konkretny model. Nie jest on implementacją Set, Cat ani Top,
a moduł nie dostarcza żadnego uniwersalnego świadka dostępności ani konstrukcji
Grothendiecka.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
zachowuje nośniki w `AccessibleCategory<Obj, Mor, kappa>` oraz
`LambdaPresentable<Obj, Mor, C, lambda>`, gdzie `C` musi implementować
`Category<Obj, Mor>`. Metoda `underlying_object` obiektu prezentowalnego
zwraca `Obj`. Interfejsy te wyrażają wymagania wobec modelu; ich zapytania
logiczne nie są dowodami regularności, prezentowalności ani dostępności.
Deklaracje zapisane jako `axiom` pozostają jawnymi założeniami.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
przechowuje prezentacje skończone. Zbudowanie `FiniteCategory` lub dodanie
wpisu w tablicy nie certyfikuje jej praw. Jej interfejsy wyszukiwania
identyczności i złożeń zwracają pusty `Text` dla brakujących wpisów, więc
wywołujący nie mogą interpretować brakującego wpisu jako ustanowionej
identyczności lub złożenia.

Osobny
[natywny weryfikator kategorii skończonych](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
waliduje migawkę prezentacji skończonej. Wymaga identyczności dla każdego
obiektu i złożenia dla każdej składalnej pary, sprawdza końce oraz sprawdza
równania identyczności i łączności. Ponownie sprawdza również zapisane wpisy
w tablicy, w tym te, na które wpłynęła zamiana morfizmu. Ten weryfikator nie
jest wywoływany automatycznie przez API prezentacji w Verum, a sukces dla
przeliczonego modelu skończonego nie dowodzi twierdzenia o kategorii
nieskończonej.

### Podstawy ∞-toposów {#topos-foundations}

Moduł najwyższego poziomu `core.math` reeksportuje `OrthomodularLattice` z
`core.math.algebra`, `MeasurableSpace` z `core.math.analysis` oraz
`SymmetricMonoidalCategory` z `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, miara, komutator.
- **`giry`** — `ProbabilityMeasure`, monada Giry'ego, `LlmOracle`.
  Do dostarczania wyników w kolejności słownika służy
  `FunctorProposal.new(name, log_prob)`. Metoda wyroczni
  `softmax_probs(&proposals)` zwraca po jednym prawdopodobieństwie na
  propozycję w tej samej kolejności. W temperaturze 2 wyniki `2 * ln(3)`,
  zero oraz minus nieskończoność dają prawdopodobieństwa 0.75, 0.25 oraz
  zero. Minus nieskończoność maskuje propozycję. Pusta lista daje pustą listę.
  Niepusta lista musi zawierać skończony wynik. Metoda odrzuca NaN oraz
  plus nieskończoność, a wyrocznia wymaga dodatniej skończonej temperatury.
- **`epistemic`** — skończone grafy twierdzeń i pokrycie statusów.
  `Theory.is_covered_by(&witnesses)` przyjmuje listę map z identyfikatorów
  twierdzeń na `EpistemicStatus`. Każde twierdzenie docelowe musi wystąpić
  w co najmniej jednej mapie na swoim statusie lub wyższym. Różne mapy mogą
  świadczyć o różnych twierdzeniach. Pusty cel jest pokryty przez pustą
  rodzinę. Wycofane twierdzenie docelowe nadal wymaga świadka pod własnym
  identyfikatorem.
  [Deklaracje teorii i statusów](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — struktura kohezyjna: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — skończony splot Daya, jednostka Yonedy oraz
  `CognitiveExtension`.
- **`sdg`** — syntetyczna geometria różniczkowa: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`) oraz opakowania
  modalne `ImModality` / `RhModality`.

#### Wartości oczekiwane i entropia względna {#expectations-and-relative-entropy}

`MeasuredSpace` dostarcza `integrate_reference`, które całkuje skalarną
obserwablę względem miary referencyjnej. Należy wywołać `Shared.new(space)`
raz i przekazywać klony tego uchwytu gęstościom na tej samej mierze
referencyjnej. `ProbabilityMeasure.new(density, reference)` wymaga gęstości
typu `fn(Float) -> NonNegative`, gdzie `NonNegative` pochodzi z
`core.math.constants`. Konstruktor sprawdza, czy scałkowana masa różni się od
jedynki o co najwyżej `1e-12`. `measure.expect(&observable)` waży obserwablę
przez gęstość. Punkty o zerowej gęstości wnoszą zero, nawet gdy obserwabla
jest tam nieskończona.

Na przykład nadajmy punktom 0 i 1 wagi referencyjne 2 i 1. Gęstości
`p = (1/8, 3/4)` oraz `q = (1/4, 1/2)` dają wtedy prawdopodobieństwa
`(1/4, 3/4)` i `(1/2, 1/2)`. Średnia z `p` wynosi 0.75. Przy logarytmach
naturalnych `kl_divergence(&p, &q)` wynosi około 0.130812, a w drugą stronę
około 0.143841. Zbiór o dodatniej masie `p`, na którym `q` znika, daje dodatnią
nieskończoność. `RadonNikodym.new(q, p)` daje gęstość `p` względem `q`, tutaj
0.5 w punkcie 0 oraz 1.5 w punkcie 1. Konstruktor odrzuca dodatnią masę `p` na
zbiorze miary zero dla `q`. Jego pochodna przyjmuje wartość zero we wspólnych
punktach miary zero.

Miara Diraca wylicza obserwablę w swoim punkcie. Konstruuje się ją za pomocą
`giry_unit(reference, point)`, lub używa `measure.into_giry()` dla gęstości.
`giry_map(mu, f, target)` oblicza wartości oczekiwane przez złożenie
obserwabli z `f`. `giry_bind(mu, kernel)` całkuje warunkową wartość oczekiwaną
jądra względem `mu`. Jądro konstruuje się za pomocą
`MarkovKernel.new(source, target, conditional)`, używając tego samego
współdzielonego źródła co `mu`. Aby złożyć dwa jądra, należy współdzielić
pierwszy cel z drugim źródłem.

`core.math.quantum_logic.axiom_antitone(a, b)` oraz
`axiom_orthomodular_law(a, b)` przyjmują `OrthomodularLattice` z `PartialEq`.
Oba wyprowadzają porządek z `a.meet(b).eq(a)`. Gdy `a ≤ b`, pierwszy sprawdza
`b⊥ ≤ a⊥`, a drugi sprawdza `a ∨ (a⊥ ∧ b) = b`. Obie implikacje zachodzą,
gdy `a ≤ b` jest fałszywe. `Bool2` i `Pow2` w `core.math.examples` dostarczają
tę równość.

W `core.math.day_convolution` typ `Presheaf<C>` przechowuje uchwyt zbioru
sekcji, funkcje restrykcji i funktorialności dla kategorii bazowej
`C: Category<Int, Int>`. Wywołanie `day_conv(base, f, g)` paruje dwa presnopy
na tej kategorii. Pięć argumentów `convolve` to zapożyczony splot, zapożyczony
świadek implementujący `SmcFull<C>`, obiekt docelowy oraz dwie funkcje
wyliczające sekcje `f` i `g` w obiekcie. Dla każdej strzałki z `a ⊗ b` do
obiektu docelowego wynik zawiera po jednym `FactorizationTriple` na parę
sekcji. Jego publiczne pola to `obj_a`, `obj_b`, `mor`, `fa` oraz `gb`. Ta
lista jest swobodną prezentacją kokonca (coend). Obliczenie samego kokonca
wymaga ilorazowania przez przeindeksowanie wzdłuż morfizmów.
[Deklaracje splotu Daya](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` przyjmuje model implementujący
`CohesiveStructure<H>` i zbiera jego topos bazowy, cztery funktory, trzy
złożone modalności i trzech świadków sprzężenia w rekordzie
`CohesiveToposData<H>`. `differentially_cohesive_data<H, M>` przyjmuje model
`DifferentiallyCohesive<H>` i dołącza jego trzy modalności infinitezymalne
oraz dwa dalsze sprzężenia w `DifferentiallyCohesiveData<H>`. Oba wymagają
`H: InfinityTopos`. Model dostarcza funkcje synchroniczne na całkowitoliczbowych
uchwytach obiektów.

`composed_apply<H>(&modality, &handle)` stosuje funkcję wewnętrzną raz i
przekazuje jej wynik do funkcji zewnętrznej. Modalność zachowuje swój
zadeklarowany topos otaczający `H`. Gdy funkcja wewnętrzna dodaje cztery, a
funkcja zewnętrzna potraja wynik, złożona modalność kształtu odwzorowuje
uchwyt `5` na `27`.
[Deklaracje kohezji](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Konstruowanie przekształconych obiektów i dowodzenie praw kohezji dla ładunku
wymaga konkretnego modelu otaczającego oraz zweryfikowanych odwzorowań
porównawczych. Opakowania modalne w `sdg` udostępniają swoje wartości bazowe.
[Deklaracje SDG](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Skończone pokrycia Čecha {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
zwraca `Result<CechNerve, CechNerveError>`. Na poziomie `k` składowa składa się
z `k + 1` uporządkowanych pozycji w pokryciu. Indeks reprezentuje poziomy
od 0 do 5 i akceptuje maksymalnie `MAX_CECH_COMPONENTS` (1 000 000) składowych
łącznie we wszystkich żądanych poziomach. Sprawdza liczbę przed zaalokowaniem
własnej kopii pokrycia. Poszczególne krotki oblicza na żądanie.

`component_count(level)` zwraca liczbę krotek. `component(level, ordinal)`
zwraca uchwyty ich członków w porządku leksykograficznym pozycji.
`face(level, ordinal, position)` usuwa jedną pozycję, a
`degeneracy(level, ordinal, position)` ją powtarza. Operacje te zwracają
`Maybe`. Równe uchwyty na różnych pozycjach zachowują odrębne numery
porządkowe. Dla pokrycia `[1001, -12]` numer porządkowy 2 na poziomie 1
oznacza `[-12, 1001]`. Jego ściany mają numery porządkowe 0 i 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` sprawdza
proponowaną globalną sekcję całkowitoliczbową skończonego presnopu o
wartościach w zbiorach. Należy dostarczyć implementację `CechRestrictions`,
której `to_member` ogranicza kandydata do elementu pokrycia. Jej `from_first`
i `from_second` ograniczają dwie sekcje lokalne do tego samego uporządkowanego
przecięcia. Niepuste pokrycie wymaga poziomu 1. Sprawdzenie porównuje dokładnie
wszystkie sekcje lokalne oraz każde uporządkowane przecięcie. Niepowodzenie
wskazuje brakujące dane lub pierwszą niezgodność. Sukces weryfikuje tego
kandydata. Istnienie sekcji dla każdej pasującej rodziny, jednoznaczność oraz
wyższe zstępowanie (descent) wymagają dodatkowych dowodów matematycznych.

Wywołujący najpierw dostarczają odwzorowania restrykcji i obsługują `Result`
zwrócony przez `compute_cech_nerve` przed sprawdzeniem kandydata.
[Deklaracje skończonych pokryć Čecha](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Różne {#miscellaneous}

- **`complex`** — liczby zespolone (`Complex<T>`).
- **`category_finite`** — skończone prezentacje kategorii: obiekty, morfizmy,
  tablice identyczności i składania.
- **`bitvec`** — wektory bitowe o stałej szerokości dla zweryfikowanego sprzętu i kryptografii.
- **`observational`** — obserwacyjna teoria typów (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — opracowane implementacje referencyjne obejmujące warstwy
  algebry, teorii kategorii, zbiorów symplicjalnych oraz topologii.
- **`internal`** — `core.math.bytecode.FunctionBody` eksportuje liniowy VBC dla
  arytmetyki skalarnej, zliczania bitów i metadanych tensorów.
  `core.math.mlir.MLIRBuilder` eksportuje skalarny MLIR. `emit` wnioskuje typ
  wyniku, a `emit_typed` sprawdza żądany typ. Oba konstruktory sprawdzają
  typy operandów oraz własność przed dołączeniem instrukcji. `finish`
  eksportuje bajty lub tekst modułu bez wykonywania wygenerowanego kodu.

  W `core.math.internal` funkcja `ffi_symbol` wyszukuje dokładną parę biblioteki
  i symbolu w dostarczonych wpisach `FFIExport`. Brakujące lub zduplikowane
  dopasowania zwracają błąd. `ffi_call_raw` sprawdza arność przed wywołaniem
  zarejestrowanego adaptera. Adapter przyjmuje od zera do trzech argumentów
  `USize` i zwraca jeden `USize`. Wyszukiwanie nigdy nie ładuje biblioteki ani
  nie traktuje liczby całkowitej jako adresu funkcji.

  `copy_bytes` i `fill_bytes` walidują cały zakres przed zapisem. Dla
  nakładających się zakresów w jednym mutowalnym wycinku bajtów należy użyć
  `copy_bytes_within`. Funkcja `compare_bytes` porównuje bajty bez znaku,
  włącznie z zerami. Nieprawidłowe zakresy zwracają `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` zwraca `IntegerValue`. 48-bitowe liczby całkowite ze
  znakiem mieszczą się w jednym słowie VBC. Poza tym zakresem wartość jest
  właścicielem ładunku `I64`. `to_int()` odtwarza pierwotną liczbę. Indeks
  tablicy VM jest nieprawidłowy jako słowo wbudowane (inline word).

- **`simple` / `advanced`** — uproszczone API / szczegółowe API.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)`
  zapożycza zakres istniejącej listy `List<Byte>`. Zwraca
  `Maybe.Some(workspace)`, gdy zakres mieści się w zainicjalizowanej liście,
  a jego bajty zajmują kolejne adresy. Pusty zakres jest prawidłowy. Pozycje
  spoza zakresu oraz niepuste przedziały gniazd bajtowych rozmiaru słowa
  zwracają `Maybe.None`. Przestrzeń robocza używa dostarczonej pamięci
  adresowalnej na hoście.

  `workspace.alloc(size, alignment)` zwraca mutowalny wycinek o dokładnie
  `size` bajtach. Wyrównanie jest dodatnią potęgą dwójki mierzoną pod
  rzeczywistym adresem pamięci, włącznie z pozycją początkową podwycinka.
  Brak miejsca oraz nieprawidłowe wyrównanie zwracają `Maybe.None` i
  zachowują kursor. Żądanie zero-bajtowe może zużyć dopełnienie wyrównania.
  Pusta pamięć bez adresu bajtowego obsługuje wyrównanie jeden. `capacity()`
  zwraca pierwotną długość, `used()` uwzględnia dopełnienie, a `remaining()`
  zwraca nadal dostępne miejsce. Po ostatnim użyciu zwróconego wycinka
  `reset()` udostępnia ponownie cały bufor i zachowuje jego zawartość.

  Aby dokonywać kolejnych rezerwacji, należy przekazać przestrzeń roboczą do
  funkcji przyjmującej `&mut Workspace`. Drugie bezpośrednie `alloc` na
  lokalnej przestrzeni roboczej wyodrębnionej z `Maybe.Some` może zgłosić
  `E312` nawet po ostatnim użyciu pierwszego wycinka.
- **`tactics`** — biblioteka taktyk do automatyzacji dowodzenia.

---

## Pakiety podstawowe i ramowe {#foundational-and-framework-packages}

Obok warstw obliczeń naukowych oraz matematyki czystej `core.math` mieści
cztery podkatalogi oraz zestaw modułów najwyższego poziomu MSFS i Diakrisis
wspierających formalną metaklasyfikację, audyt granic dowodowych oraz
współdziałanie między frameworkami.

:::info{title="Rozróżnianie udowodnionych twierdzeń od aksjomatów @framework"}
Moduły tej gałęzi łączą dwa odrębne rodzaje deklaracji:

- **Udowodnione deklaracje `theorem`** są zamykane przez stos weryfikacji
  języka Verum (`proof by auto`, `proof by cubical` itd.) i nie wprowadzają
  żadnych nowych zewnętrznych założeń poza symbolami, do których się odwołują.
- **Deklaracje `axiom` opatrzone `@framework(<corpus>, "<citation>")`** są
  jawnymi postulatami granicy zaufania odwołującymi się do wyników z zewnętrznej
  literatury matematycznej. Każda przechodnia zależność od aksjomatu
  `@framework` jest rejestrowana w certyfikatach dowodowych i wyliczana przez
  `verum audit --framework-axioms`.
:::

### Podkatalogi w `core/math/` {#subdirectories-under-core-math}

| Podkatalog | Pierścień | Zawartość | Udowodnione twierdzenia a aksjomaty `@framework` |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols` w Ring 2) | Zewnętrzne pakiety cytowań: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (metaklasyfikator), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; zagnieżdżone podkatalogi `owl2_fs/` (W3C OWL 2 Direct Semantics w podziale na `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); oraz katalog czasu wykonania `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Niemal wyłącznie aksjomaty `@framework` połączone z czystymi funkcjami pomocniczymi rejestru czasu wykonania (`registry.vr`). |
| `foundations/` | Ring 5 | `self_recognition` — sparametryzowane świadkami lustro reguł jądra Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Wyłącznie aksjomaty `@framework(diakrisis, ...)` (bez udowodnionych deklaracji `theorem`). |
| `rich_s/` | Ring 2 | Nośniki rozsądnej bogatej metateorii `(R1)`–`(R5)` (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), członkowie kanoniczni (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, ∞-topos Luriego, kohezyjny, NCG, motywiczny) oraz kontrświadkowie niezależności (`non_examples`). | Wyłącznie aksjomaty `@framework(msfs, ...)`. |
| `s_definable/` | Ring 2 | Klasa `S_S` struktur S-definiowalnych (`class_s_s`: `SSMembership`, `RefinedSSMembership`), aksjomaty i nośnik lematu 3.4 (`axioms`, `lemma_3_4`: `FormallySDefinable`) oraz `theorems`. | Mieszane: `class_s_s` i `axioms` deklarują aksjomaty `@framework(msfs, ...)`; `lemma_3_4.vr` reeksportuje te aksjomaty i dowodzi `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` dowodzi `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global` oraz `msfs_refined_ss_depth_nonneg`. |

### Moduły najwyższego poziomu Diakrisis i MSFS {#top-level-diakrisis-and-msfs-modules}

| Moduł | Pierścień | Kluczowe typy i nośniki wykonywalne | Granica między udowodnionym `theorem` a `@framework` `axiom` |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, konstruktywni świadkowie (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Wyłącznie aksjomaty `@framework(msfs, ...)` (stwierdzenia 2.2 / 2.3 oraz obalenie `L_Abs = ∅`) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Wyłącznie aksjomaty `@framework(diakrisis, ...)` (wstępowanie uniwersów `κ_1 → κ_2`, refleksja Drake'a, niereprezentowalność, ścisłe ograniczenie 2 liczb nieosiągalnych) |
| `core.math.meta_cls` i `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Podział: `meta_cls.vr` deklaruje aksjomaty kroków `@framework(msfs, ...)`; `meta_cls_theorems.vr` dowodzi `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full` oraz `msfs_theorem_9_6_meta_classification_stabilization_full` jako `theorem` nad tymi świadkami |
| `core.math.syn_mod_axioms` i `core.math.syn_mod` | Ring 2 | Kategoryjne nośniki `Syn(F)` / `Mod(F)` i pomost dostępności | Podział: `syn_mod_axioms.vr` deklaruje aksjomaty `@framework(msfs, ...)`; `syn_mod.vr` dowodzi `msfs_definition_3_3_o2_via_accessibility` oraz `syn_mod_lemma_3_4_steps_2_3` jako `theorem` |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Wyłącznie aksjomaty `@framework(msfs, ...)` (definicja 4.4 i pomosty kroków AFN-T) |
| `core.math.dual_absolute_layer` i `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness` oraz protokoły kroków świadków | Podział: `dual_absolute_layer.vr` deklaruje aksjomaty `@framework(msfs, ...)`; `dual_absolute_layer_theorems.vr` dowodzi `msfs_theorem_10_4_ac_oc_morita_duality_full` jako `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | Udowodniony `theorem` (`diakrisis_refined_t_alpha_rank_nonneg`); zero deklaracji `axiom` |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | Udowodniony `theorem` (`open_question_status_dichotomy`); zero deklaracji `axiom` |

---

## Zobacz także {#see-also}

- **[simd](/pl/docs/stdlib/simd)** — wektory SIMD używane wewnętrznie przez `math.tensor`.
- **[intrinsics](/pl/docs/stdlib/intrinsics)** — surowe prymitywy CPU/GPU.
- **[theory_interop](/pl/docs/stdlib/theory-interop)** — rejestr teorii, tłumaczenie, audyt spójności oraz współrzędne MSFS wykorzystujące `math.infinity_topos`, `math.kan_extension` i `math.giry`.
- **[action](/pl/docs/stdlib/action)** — działania po stronie DC oraz katalog monad Kleisliego powiązany z `core.math`.
- **[architecture](/pl/docs/stdlib/architecture)** — podstawa `@arch_module` i adnotacje warstw MSFS.
- **[proof](/pl/docs/stdlib/proof)** — certyfikaty dowodowe weryfikujące zobowiązania modułu matematycznego.
- **[Weryfikacja → cubical i HoTT](/pl/docs/verification/cubical-hott)** — kubiczne typy ścieżek modelowane przez `math.hott` oraz `math.hott_theorems`.
- **[Weryfikacja → aksjomaty frameworków](/pl/docs/verification/framework-axioms)** — audyt postulatów `@framework` w `core.math.frameworks`.
