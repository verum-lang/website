---
sidebar_position: 9
title: "random — losowość bezpieczna a deterministyczna"
description: "Kryptograficznie bezpieczna entropia systemu operacyjnego (core.random.secure) oddzielona ścieżką mount od odtwarzalnych funkcjonalnych i stanowych generatorów PRNG oraz rozkładów prawdopodobieństwa (core.random.deterministic)."
status: partial
status_detail: "Funkcje pomocnicze CSPRNG systemu operacyjnego (core.random.secure) oraz deterministyczne generatory PRNG, rozkłady, permutacje i tasowanie (core.random.deterministic) są pokryte w interpreterze w core-tests/random/{secure,deterministic} oraz core-tests/math/random; międzyplatformowy parytet natywnego AOT pozostaje śledzony."
locale: "pl"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/pl/docs/stdlib/random"
---

# `core.random` — losowość kryptograficzna i deterministyczna {#core-random-cryptographic-and-deterministic-randomness}

`core.random` znajduje się w **Pierścieniu 1.5 (byte-primitive)** i celowo
rozdziela losowość na dwa podmoduły **bez re-eksportów w korzeniu**, zmuszając
każdego wywołującego do zadeklarowania gwarancji bezpieczeństwa już w linii
`mount`:

## Wybór modułu losowości {#choosing-a-randomness-module}

| Moduł | Gwarancja | Możliwość ziarna / odtwarzalność | Tryb awarii | Zastosowanie |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Nieprzewidywalna dla przeciwnika obserwującego dowolną liczbę wcześniejszych wyników (CSPRNG systemu OS). | Nie | Fail-closed: proces kończy działanie, jeśli entropia systemu zawiedzie (nigdy nie przełącza się na PRNG). | Klucze, wartości nonce, wektory IV, sole, tokeny sesji, zaślepianie udziałów kluczy, tokeny resetu hasła. |
| `core.random.deterministic` | Dokładne odtworzenie strumienia z jawnego ziarna `UInt64`; funkcjonalne dzielone klucze dla zadań równoległych. | Tak | Czyste obliczenia (asercje dla niepoprawnych parametrów rozkładu). | Symulacje Monte Carlo, testy własnościowe, gry, tasowanie, powtarzalne próbkowanie numeryczne. |

:::warning{title="Zasada wyboru"}
Jeśli przeciwnik nie może przewidzieć wyniku, użyj `core.random.secure`. Jeśli przebieg musi być odtwarzalny na podstawie ziarna, użyj `core.random.deterministic`. Zaobserwowanie zaledwie garstki wyników z `XorShift128` lub `PCG` ujawnia ich stan wewnętrzny — nigdy nie używaj `core.random.deterministic` do kluczy, wartości nonce, soli ani tokenów.
:::

## Szybki start {#quick-start}

Losuj nieprzewidywalne liczby całkowite z CSPRNG systemu operacyjnego przez `core.random.secure` oraz twórz odtwarzalne strumienie z ziarnem lub niezależne podstrumienie PCG przez `core.random.deterministic`:

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — CSPRNG systemu operacyjnego {#core-random-secure-operating-system-csprng}

`core.random.secure` wypełnia bufory bajtów bezpośrednio z platformowego CSPRNG
poprzez `@intrinsic("random_u64")` (oraz operacje VBC czasu wykonania
`RandomU64` / `RandomFloat`):

- **Linux:** bezpośrednie wywołanie systemowe `getrandom(2)` ponawiające przy `EINTR` (bez libc).
- **macOS:** `getentropy(3)` poprzez `libSystem`.
- **Windows:** `BCryptGenRandom` (interpreter) / `ProcessPrng` (natywny AOT).
- **Nieobsługiwane cele:** natychmiastowe przerwanie procesu (brak zastępstwa ziarnem z zegara ani w przestrzeni użytkownika).

Niskopoziomowy kod uruchomieniowy wymagający zawodnego pobrania wycinka bajtów
używa `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Dokumentacja bezpiecznego API {#secure-api-reference}

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Nadpisuje wszystkie `buf.len()` bajtów w miejscu świeżymi bajtami CSPRNG systemu OS. Listy o długości zero są operacją pustą (użyj `List.from_elem(0_u8, n)`, nie samego `List.with_capacity(n)`). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Nadpisuje zaalokowaną na stosie tablicę bajtów o stałym rozmiarze `buf.len()` bajtami CSPRNG. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Nadpisuje dowolny mutowalny wycinek bajtów (lub podwycinek) w miejscu świeżymi bajtami CSPRNG systemu OS. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Alokuje i zwraca świeżą listę `List<Byte>` zawierającą `n` bajtów CSPRNG (zwraca pustą listę `List`, gdy `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Losuje pojedynczą kryptograficznie bezpieczną liczbę całkowitą bez znaku z CSPRNG systemu OS. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Losuje kryptograficznie bezpieczną, nieobciążoną liczbę całkowitą jednostajnie w `[0, bound)` metodą próbkowania z odrzuceniem (zwraca `0_u64`, jeśli `bound <= 1_u64`). |

Wysokopoziomowe interfejsy kryptograficzne (`X25519.generate_secret_key()`,
`ml_kem_keygen`, `ml_dsa_sign`) pobierają losowość z CSPRNG wewnętrznie; wywołuj
`core.random.secure` bezpośrednio przy konstruowaniu własnych wartości nonce,
soli lub tokenów:

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Gwarancje środowiska uruchomieniowego, entropii sprzętowej i kodowania sieciowego {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **Systemowe CSPRNG wspierane sprzętowo:** platformowe CSPRNG ponownie zasiewają się ze źródeł entropii sprzętowej (RDRAND na x86, instrukcje entropii ARM oraz pule przerwań systemu OS) i spełniają wymagania NIST SP 800-90B.
- **Jednostajne losowanie liczb zmiennoprzecinkowych IEEE 754:** losowania `RandomFloat` czasu wykonania obliczają `(bits >> 11) * 2^-53` z 53 bitów kryptograficznych, dzięki czemu każda reprezentowalna wartość diadyczna w `[0.0, 1.0)` jest jednostajna, a zaokrąglenie nigdy nie daje `1.0`. Losowania skalowane do zakresu walidują granice liczbowe zarówno w interpreterze, jak i w obniżaniu natywnym AOT.
- **Kontrakt fail-closed:** jeśli nie można uzyskać entropii systemu OS, środowisko uruchomieniowe kończy działanie zamiast zwracać częściowe lub słabe bajty.
- **Koperta sieciowa VBC poprzedzona `0xFF`:** `RandomU64` i `RandomFloat` kodują się wewnątrz koperty rozszerzonego kodu operacji z prefiksem długości i znakiem ucieczki `0xFF`, odrzucając nadmiarowe bajty operandów oraz przestarzałe kody bez ucieczki przed wykonaniem.

## `core.random.deterministic` — Odtwarzalne generatory PRNG i rozkłady {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` jest napisane w czystym Verum i obsługuje dwa style:

1. **Funkcjonalne klucze dzielone (`RandomKey`)** — 128-bitowe klucze w stylu JAX, które dzielą się na niezależne podklucze do deterministycznego próbkowania równoległego bez współdzielonego stanu mutowalnego.
2. **Imperatywne generatory stanowe (`XorShift128`, `PCG`, `Rng`)** — mutowalne generatory dla pętli sekwencyjnych.

*(Wewnętrznie `RandomKey` i `XorShift128` używają prywatnej funkcji mieszającej SplitMix64 do rozwijania ziarna i dzielenia kluczy; SplitMix64 jest wewnętrzną funkcją pomocniczą i nie stanowi typu publicznego.)*

### Generatory i klucze {#generators-and-keys}

#### `RandomKey` (funkcjonalny klucz 128-bitowy) {#randomkey-functional-128-bit-key}

| Metoda | Sygnatura | Opis |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Rozwija 64-bitowe ziarno w 128-bitowy `RandomKey`. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Dzieli na dwa niezależne podklucze. Zawsze dziel przed próbkowaniem; nigdy nie przekazuj tego samego klucza do dwóch losowań. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Tworzy `n` niezależnych podkluczy (dla równoległych wątków roboczych lub próbek wektorowych). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Deterministycznie wplata indeks kroku lub identyfikator wątku roboczego w nowy podklucz. |

#### `XorShift128` (stanowy XorShift128+, okres $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Metoda | Sygnatura | Opis |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Inicjalizuje stan z 64-bitowego ziarna. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Następne 64-bitowe słowo bez znaku. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Jednostajna wartość `Float` w `[0.0, 1.0)` (53 bity). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | Jednostajna wartość `Float32` w `[0.0, 1.0)` (24 bity). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Nieobciążona liczba całkowita z próbkowaniem przez odrzucanie w `[0, bound)` (zwraca `0`, jeśli `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | Jednostajny `Bool` z najwyższego bitu. |

#### `PCG` (PCG-XSH-RR 32/64 z niezależnymi strumieniami) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Metoda | Sygnatura | Opis |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Inicjalizuje strumień PCG (`inc = (stream << 1) \| 1`). Różne identyfikatory `stream` dają statystycznie niezależne sekwencje nawet dla tego samego `seed`. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Następne 32-bitowe wyjście z permutacją. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 64-bitowe słowo złożone z dwóch losowań `next_u32()`. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Jednostajna wartość `Float` w `[0.0, 1.0)`. |

#### `Rng` (imperatywne opakowanie nad `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` opakowuje `RandomKey` i automatycznie dzieli go przy każdym losowaniu:

- Konstruktory: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Metody próbkowania: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Rozkłady prawdopodobieństwa {#probability-distributions}

Wszystkie 17 funkcjonalnych próbników rozkładów konsumuje `RandomKey`:

| Funkcja | Sygnatura | Rozkład i uwagi |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Ciągły jednostajny na `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Ciągły jednostajny na `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Dyskretny jednostajny na `[0, bound)` przez próbkowanie z odrzucaniem. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Dyskretny jednostajny na `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Standardowy normalny $\mathcal{N}(0, 1)$ przez transformację Boxa-Mullera. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Normalny $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Normalny z próbkowaniem przez odrzucanie na `[low, high]`; przycina ostatnie losowanie po `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Wykładniczy z intensywnością $\lambda$ (średnia $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Pojedyncza próba zwracająca `true` z prawdopodobieństwem `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` niezależnych prób Bernoulliego. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Liczba porażek przed pierwszym sukcesem; wymaga asercją `0.0 < p && p <= 1.0` (zwraca `0`, gdy `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poissona($\lambda$); algorytm Knutha dla $\lambda < 30$, odrzucanie normalne dla $\lambda \ge 30$; wymaga asercją `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$) metodą Ahrensa-Dietera ($\alpha < 1$) oraz Marsaglii-Tsanga ($\alpha \ge 1$); wymaga asercją `shape > 0.0 && rate > 0.0`. Nazwana `gamma_sample` dla uniknięcia kolizji z `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Beta($\alpha, \beta$) na `[0, 1]` z dwóch niezależnych próbek gamma. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ przez `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | Rozkład $t$-Studenta o $\nu$ stopniach swobody. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Cauchy'ego($x_0, \gamma$) przez odwrotną dystrybuantę. |

### Tasowanie, permutacje i próbkowanie {#shuffling-permutations-and-sampling}

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Jednostajna permutacja Fishera-Yatesa dla `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Tasowanie Fishera-Yatesa w miejscu. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Pojedynczy jednostajnie wybrany element z `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` niezależnych próbek ze zwracaniem. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` różnych próbek przez `permutation`; wymaga asercją `n <= v.len()`. |

### Powtarzalny przykład Monte Carlo {#reproducible-monte-carlo-example}

Użycie `RandomKey.fold_in` daje każdej próbie niezależny podklucz niezależnie
od kolejności wykonania lub równoległości:

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // identyczne bitowo między uruchomieniami

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Nigdy nie używaj ponownie RandomKey"}
Wartości `RandomKey` są deterministycznymi ziarnami, a nie mutowalnymi kursorami. Przekazanie tego samego klucza do dwóch losowań (`uniform_01(key)` oraz `uniform_01(key)`) daje identyczne liczby; zawsze wyprowadzaj świeże podklucze za pomocą `split()`, `split_n(n)` lub `fold_in(tag)`.
:::

### Imperatywne wielostrumieniowe `PCG` i tasowanie `Rng` {#imperative-multi-stream-pcg-and-rng-shuffling}

Pisząc pętle sekwencyjne lub niezależne strumienie robocze, używaj `PCG`
z różnymi identyfikatorami `stream` lub `Rng` do automatycznego zarządzania
dzieleniem kluczy:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Dwa niezależne strumienie PCG z tego samego ziarna.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Stanowy Rng automatycznie dzieli swój wewnętrzny RandomKey przy każdym losowaniu.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — obejmuje `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` oraz nieobciążone `secure_range` w interpreterze. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) oraz [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — obejmuje `RandomKey`, `XorShift128`, wielostrumieniowe `PCG`, `Rng`, wszystkie próbniki rozkładów, permutacje, tasowanie oraz próbkowanie w interpreterze. |

## Zobacz także {#see-also}

- [`core.id`](/pl/docs/stdlib/id) — generatory identyfikatorów UUID, ULID, NanoID i Snowflake.
- [`core.subtle`](/pl/docs/stdlib/subtle) — porównywanie w czasie stałym oraz zerowanie sekretów.
- [`core.hash`](/pl/docs/stdlib/hash) — skróty kryptograficzne i niekryptograficzne.
- [`core.math`](/pl/docs/stdlib/math) — funkcje elementarne, stałe oraz próbkowanie tensorów.
