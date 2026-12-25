---
sidebar_position: 9
title: "random — losowość bezpieczna a deterministyczna"
description: "Dwa rodzaje losowości pod jedną nazwą, aby wybór podejmowany był raz i świadomie, już w linii mount."
status: partial
locale: "pl"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
slug: "/pl/docs/stdlib/random"
---

# `core.random` — losowość rozdzielona według gwarancji, jaką niesie {#core-random-randomness-split-by-the-guarantee-it-carries}

Występują tu dwa rodzaje losowości, a wybranie niewłaściwego z nich jest
cichą, całkowitą porażką: w teście i w debugerze wynik wygląda równie
losowo. Sąsiadują ze sobą pod jedną nazwą, aby wybór został podjęty raz
i świadomie — już w linii `mount`.

| moduł | gwarancja | zastosowanie |
|---|---|---|
| `core.random.secure` | nieprzewidywalna dla przeciwnika, który widział dowolną liczbę poprzednich wyników | każde losowanie niosące sekret: klucze, jednorazowe liczby (nonce), wektory inicjujące (IV), sole, tokeny sesji, zaślepianie wymiany kluczy (key-share blinding), tokeny resetu |
| `core.random.deterministic` | ziarno (seed) odtwarza dokładnie cały strumień | metody Monte Carlo, symulacje, testy własności (property tests), tasowanie, inicjalizacja tensorów |

## Zasada wyboru {#the-choice-rule}

Jeśli przeciwnik nie może przewidzieć wartości, użyj `secure`. Jeśli
przebieg musi być powtarzalny na podstawie ziarna, użyj `deterministic`.
Żadne zadanie nie potrzebuje obu naraz — losowanie, które musi być
nieprzewidywalne, nigdy nie może być odtwarzalne.

Szybkość nie jest powodem, by sięgać po `deterministic`: platformowy
CSPRNG kosztuje jedno wywołanie systemowe zamortyzowane na buforze,
a każdy prawdziwy protokół pobiera znacznie mniej losowości, niż haszuje.

Obserwacja zaledwie kilku wyników z `deterministic` (PCG, XorShift128+,
SplitMix64) ujawnia jego stan wewnętrzny, co czyni go bezużytecznym dla
czegokolwiek tajnego — i dokładnie dlatego tak użytecznym w powtarzalnych
symulacjach.

## `core.random.secure` {#core-random-secure}

`core.random.secure` pobiera losowość z generatora CSPRNG systemu
operacyjnego poprzez operacje losowe VBC czasu wykonania (`RandomU64`,
udostępnioną przez `@intrinsic("random_u64")`, oraz `RandomFloat`). Zarówno
interpretacja na Poziomie 0, jak i kompilacja AOT na Poziomie 1 obniżają
te losowania za pośrednictwem jednego, zweryfikowanego źródła CSPRNG
systemu operacyjnego:

- **Linux** → bezpośrednie wywołanie systemowe `getrandom(2)` ponawiające przy `EINTR` (bez libc).
- **macOS** → `getentropy(3)` poprzez `libSystem`.
- **Windows** → `BCryptGenRandom` (Poziom 0) / `ProcessPrng` (Poziom 1 AOT).
- **Pozostałe platformy docelowe** → przerwanie działania procesu (brak rezerwowego generatora PRNG opartego na zegarze lub działającego w przestrzeni użytkownika).

Losowania zmiennoprzecinkowe wydobywają jednorodną wartość `Float`
standardu IEEE 754 z przedziału `[0.0, 1.0)` z 53 najbardziej znaczących
bitów kryptograficznego słowa 64-bitowego (`(bits >> 11) * 2^-53`),
dzięki czemu każda reprezentowalna wartość dwójkowa w `[0.0, 1.0)` jest
równie prawdopodobna, a zaokrąglenie nigdy nie daje `1.0`. Skalowane do
zakresu losowania `RandomFloat` weryfikują liczbowe granice `Float`/`Int`
(odrzucając operandy nieliczbowe z błędem niezgodności typów) i zachowują
typowanie rejestrów zmiennoprzecinkowych zarówno w interpreterze, jak
i w generatorze kodu natywnego.

Niskopoziomowy kod środowiska uruchomieniowego i alokatora potrzebujący
zawodnego pobrania wycinka bajtów (np. przy inicjowaniu kluczy kodowania
wskaźników sterty w `core.mem.init_encoding_keys`) wywołuje
`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.
W systemie Linux wywołuje to bezpośrednio `getrandom(2)`; w systemie
Windows wywołuje `BCryptGenRandom`; w systemie macOS dzieli żądanie na
porcje przez `core.sys.darwin.libsystem.safe_getentropy(buf, len)`, które
wykonuje dyspozycję przez `@intrinsic("sys_getentropy", buf, len)`
zarówno na Poziomie 0, jak i na Poziomie 1 AOT (sprawdzając
`0 <= len <= 256` oraz niezerowy wskaźnik `buf` dla `len > 0`). Na
Poziomie 1 AOT funkcja `verum_sys_getentropy` wykorzystuje entropię
systemu operacyjnego określoną przez trójkę docelową (`getentropy` +
`__error` dla systemu Darwin, bezpośrednie wstawione wywołanie systemowe
`SYS_GETRANDOM` ponawiające przy `-EINTR` dla systemu Linux, `ProcessPrng`
dla systemu Windows oraz `-ENOSYS` na nieobsługiwanych platformach) bez
atrapy wypełniania zerami i bez libc poza udokumentowanymi interfejsami
ABI systemów operacyjnych.

Te systemowe generatory CSPRNG odnawiają ziarno ze źródeł entropii
sprzętowej (RDRAND na x86, `arch_get_random_*` na ARM, losowość PMU,
przerwania fizyczne) i spełniają wymagania generatora losowych bitów
`NIST SP 800-90B`.

### Kiedy potrzebujesz losowych bajtów {#when-you-need-random-bytes}

Przeważnie nie musisz tego robić ręcznie — wysokopoziomowe interfejsy API
obsługują to samodzielnie:

- `X25519.generate_secret_key()` — korzysta z CSPRNG.
- `ml_kem_keygen(variant)` — korzysta z CSPRNG.
- `ml_dsa_sign(...)` — korzysta z CSPRNG na potrzeby podpisywania zabezpieczonego (hedged signing).

Gdy potrzebujesz bezpośrednio surowych losowych bajtów (na przykład przy
generowaniu wartości nonce dla własnego protokołu), użyj funkcji
pomocniczych z `core.random.secure`:

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // wariant o stałym rozmiarze
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // wariant o dynamicznym rozmiarze w miejscu

let salt: List<Byte> = secure_random_bytes(16); // wariant wygodny alokujący nową listę
```

Wszystkie trzy to wolne funkcje w `core.random.secure`. Użyj
`List.from_elem(value, n)`, aby utworzyć listę o długości `n` — właśnie
tę długość wypełnia `fill_secure` (odczytuje `buf.len()`, więc lista
utworzona przez `with_capacity` o długości zero wróciłaby pusta).

Użyj `fill_secure_array<N>` dla klucza lub wartości nonce o stałym
rozmiarze, podając zadeklarowaną długość jako `N`. Użyj `fill_secure`,
aby wypełnić istniejącą listę, lub `secure_random_bytes(n)`, aby
zaalokować nową `List<Byte>` z `n` bezpiecznymi losowymi bajtami. Nieudane
pobranie entropii z systemu operacyjnego przerywa działanie procesu, zanim
którakolwiek z tych funkcji zdąży powrócić do wywołującego. Generatory
kluczy i wartości nonce publikują zatem swój wynik dopiero wtedy, gdy
powiodą się wszystkie wymagane losowania.

### Czego NIE używać {#what-not-to-use}

**Nie** używaj `core.random.deterministic` ani żadnego innego generatora
PRNG przestrzeni użytkownika do celów kryptograficznych. Są one
deterministyczne, odtwarzalne i zoptymalizowane pod kątem szybkości —
idealne do symulacji i testów, zabójcze dla kryptografii.

Praktyczna reguła: **jeśli wyjście kiedykolwiek ma zostać użyte jako
klucz, nonce, wektor IV, sól lub losowość podpisu**, musi pochodzić
z `core.random.secure` (lub `core.sys.common.random_bytes` dla
niskopoziomowych zawodnych pobrań entropii z systemu operacyjnego).

### Błąd nie jest cichy {#failure-is-not-silent}

Żądanie bezpiecznej losowości kończy się sukcesem albo zatrzymaniem
procesu. Świadomie nie przewidziano żadnego rezerwowego PRNG ani ścieżki
„najlepszego wysiłku” (best effort): wywołujący prosi o bezpieczną
losowość, ponieważ zależy od niej klucz, nonce, sól lub token sesji,
a przewidywalna odpowiedź jest gorsza niż brak odpowiedzi — zawodzi po
cichu, przechodzi każdy test i zostaje znaleziona przez atakującego, a nie
przez nas.

### Kodowanie binarne w kodzie bajtowym i sprawdzana arytmetyka bez znaku {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **Koperta binarna ze znacznikiem ucieczki `0xFF`.** Operacje
  `RandomU64` i `RandomFloat` są kodowane w kopercie rozszerzonych kodów
  operacji ze znacznikiem ucieczki `0xFF` i prefiksem długości, a dekoder
  odrzuca nadmiarowe bajty operandów wewnątrz koperty. Starsze,
  nieopakowane surowe kody operacji RNG pozostają dekodowalne wyłącznie
  na potrzeby migracji i są odrzucane przed wykonaniem do czasu
  ponownego zakodowania.
- **Sprawdzane dzielenie i reszta z dzielenia bez znaku.** Zarówno
  w interpreterze VBC, jak i w obniżaniu do natywnego kodu AOT dzielenie
  całkowite bez znaku oraz reszta z dzielenia (`UDivI` i `UModI`)
  weryfikują typy operandów dla liczb całkowitych wbudowanych (inline),
  opakowanych (boxed) liczb 64-bitowych oraz liczb 128-bitowych. Łączenie
  węższej 64-bitowej liczby całkowitej bez znaku z operandem 128-bitowym
  rozszerza wzorzec 64-bitowy zerami (zachowując bit 63 zamiast
  rozszerzania znaku), operandy niecałkowite zgłaszają błąd niezgodności
  typów, a zerowy dzielnik czysto zgłasza błąd dzielenia przez zero.

## `core.random.deterministic` {#core-random-deterministic}

Odtwarzalne generatory (PCG, XorShift128+, SplitMix64) oraz rozkłady
prawdopodobieństwa (jednostajny, normalny, wykładniczy), a także
narzędzia do tasowania i permutacji. Napisane w czystym Verum; klucz
`RandomKey` sprawia, że strumień jest funkcyjny i łatwy do
zrównoleglenia.

## Zobacz także {#see-also}

- [`core.subtle`](/pl/docs/stdlib/subtle) — porównywanie w czasie stałym oraz zerowanie pamięci
- [`core.hash`](/pl/docs/stdlib/hash) — skróty pogrupowane według gwarancji
