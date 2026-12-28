---
sidebar_position: 19
title: FFI
description: "Dokumentacja Verum: FFI."
locale: "pl"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/pl/docs/language/ffi"
---

# Interfejs funkcji obcych (FFI) {#foreign-function-interface}

Verum mówi w języku C. Każda granica FFI używa ABI języka C — nie C++, nie
rustowego `extern "Rust"`, nie powiązania wyższego poziomu ukrywającego
marshalling. To **uczciwość semantyczna** zastosowana do interoperacyjności:
granica jest kontraktem na poziomie systemu, a Verum nie udaje, że jest
inaczej.

## Szybki start {#quick-start}

Zdefiniuj zgodny z C ABI rekord `@repr(C)` (`CMetrics`) o polach FFI stałej
szerokości (`Int64`, `Float64`), gotowy do przekroczenia granicy `extern "C"`:

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## Bloki `extern "C"` {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Deklaruje funkcje C dostępne dla Verum. Te deklaracje nie generują
kodu — opisują sygnaturę symbolu obcego.

:::caution{title="Typ Text nie jest łańcuchem znaków języka C"}

Wywołanie wariadyczne działa — `snprintf(buf, 32, fmt, 42)` zwraca 2 i
zapisuje `42` na obu poziomach — ale powyższy argument formatu ma typ C
`const char *`, a `Text.as_ptr()` go nie dostarcza. `Text` jest
poprzedzony długością i nie ma terminatora, więc wywoływana funkcja czyta
poza jego koniec, aż znajdzie bajt zerowy gdzieś na stercie.

Niepowodzenie zależy od sąsiedniej pamięci na stercie, przez co łatwo je
przeoczyć. Łańcuchy o identycznej długości mogą zachowywać się różnie
w zależności od tego, jaki bajt akurat znajduje się za nimi w pamięci:

```
"%ld"      udaje się, jeśli następuje po nim 0   "%d"       udaje się, jeśli następuje po nim 0
"%ld-x"    udaje się, jeśli następuje po nim 0   "abcde"    udaje się, jeśli następuje po nim 0
"%ld-%ld"  czyta poza końcem w sąsiednie bajty
```

Zbuduj łańcuch C samodzielnie z jawnym bajtem `0` albo przekaż wycinek bajtów
wraz z jego długością tam, gdzie wywoływana funkcja taki przyjmuje.

:::

:::note{title="Szerokości argumentów w ogonie wariadycznym"}

Argumenty w ogonie nie mają zadeklarowanych typów, więc wędrują we własnych
szerokościach Verum: `Int` jako 64-bitowy, `Float` jako 64-bitowy. Odpowiada
to temu, co czytają `%ld`, `%lld`, `%f` oraz `%p`. Nie odpowiada to **jednak**
`%d`, które czyta 32 bity — a obcięcie jest ciche:

```
%d   z 4294967338   wypisuje 42
%ld  z 4294967338   wypisuje 4294967338
```

Użyj specyfikatora 64-bitowego lub samodzielnie zawęź wartość przed wywołaniem.

:::

## Konwencja wywołań {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Konwencje wywołań: `C`, `stdcall`, `fastcall`, `sysv64`, `system`,
`interrupt` oraz `naked` (do interoperacyjności z asemblerem).

## Udostępnianie kodu Verum językowi C {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

Funkcja `@extern("C") public fn` jest emitowana z łącznością C (C linkage).
Jej nazwa musi być poprawnym identyfikatorem C.

## Kontrakty graniczne {#boundary-contracts}

Każda granica FFI musi deklarować kontrakt graniczny — nie tylko typy,
ale i gwarancje:

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

Składniki kontraktu:

- **`requires`** — warunki wstępne, które musi zagwarantować wywołujący.
- **`ensures`** — warunki końcowe, które obiecuje biblioteka.
- **`memory_effects`** — co wywołanie czyta, zapisuje, alokuje i zwalnia.
  Opcje:
  - `Pure` — brak skutków ubocznych w pamięci (odczytów, zapisów, alokacji ani zwalniania).
  - `Reads(path, ...)` — czyta z podanego obszaru (lub obszarów) pamięci (działający parser akceptuje ścieżki rozdzielone przecinkami; `grammar/verum.ebnf` wymienia postać bazową z pojedynczą ścieżką).
  - `Writes(path, ...)` — zapisuje do podanego obszaru (lub obszarów) pamięci.
  - `Allocates` — alokuje nową pamięć na stercie (wywołujący przejmuje własność).
  - `Deallocates(path)` — zwalnia pamięć pod `path`.
  - Łączone przez `+`: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — wartość logiczna (Boolean). Czy wywołanie jest bezpieczne
  przy równoległym uruchamianiu bez zewnętrznej synchronizacji.
- **`errors_via`** — sposób raportowania błędów:
  - `None` — niezawodne.
  - `Errno` — lokalne dla wątku `errno`.
  - `ReturnCode(pattern)` — wartość wartownicza zwracana przez funkcję. Działający parser akceptuje również wyrażenia porównania takie jak `ReturnCode(result < 0)` („ujemne wartości zwracane są błędami”) obok form wzorców z `grammar/verum.ebnf`.
  - `ReturnValue(expr)` — wywołanie zwraca wyróżnioną wartość; jeśli jest
    równa `expr`, zasygnalizowano błąd. Opcjonalny przyrostek `with Errno`
    oznacza, że kod błędu przenosi zmienna errno:
    `ReturnValue(0) with Errno` (lub sprawdzenie `result.is_null()` dla zwracanych wskaźników).
  - `Exception` — obca granica odwijania stosu/wyjątków w gramatyce protokołu
    błędów FFI (samo `extern "C++"` nie jest obsługiwane; opakuj biblioteki
    C++ w warstwę pośrednią `extern "C"`).
- **`@ownership(...)`** — deklaruje pojedynczy tryb własności dla granicy:
  - `transfer_to = "caller"` — wywołanie zwraca posiadany na własność zasób;
    wywołujący musi go zwolnić.
  - `transfer_from = "caller"` — wywołanie przejmuje własność argumentu;
    wywołujący nie może go już używać.
  - `borrow` — brak zmiany własności; wywołujący zachowuje własność.
  - `shared` — obie strony zachowują widok zliczany referencjami.

Te kontrakty stają się zobowiązaniami SMT w każdym miejscu wywołania.

## Surowe wskaźniki {#raw-pointers}

```verum
*const T            // niemutowalny surowy wskaźnik
*mut T              // mutowalny surowy wskaźnik
*volatile T         // odczyt ulotny (volatile)
*volatile mut T     // zapis ulotny (volatile)
```

- Dereferencja jest operacją `unsafe`.
- Surowy wskaźnik może mieć wartość null — utwórz go za pomocą `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` i sprawdzaj przez `ptr.is_null()` (Verum nie ma słowa kluczowego `null`).
- Brak ochrony CBGR — są to czyste adresy.
- **Mutowalne parametry wyjściowe na aliasach wskaźnikowych**: wzięcie
  `&mut handle as *mut Handle` na mutowalnej zmiennej lokalnej lub parametrze,
  którego typem jest alias surowego wskaźnika (taki jak `type Handle is *mut Byte;`
  lub `PthreadT`), adresuje gniazdo stosu tego wiązania zamiast przechowywanej
  wartości wskaźnika. Funkcje C wypełniające parametr wyjściowy (`*mut Handle`)
  zapisują nowy uchwyt bezpośrednio z powrotem do wiązania wywołującego zarówno na
  Poziomie 0, jak i w AOT Poziomu 1, podczas gdy pożyczki niemutowalne (`&ptr`)
  nadal wymuszają dostęp wyłącznie do odczytu.

## Układ pamięci {#layout}

Typy przekraczające granicę FFI muszą mieć stabilny układ pamięci. Użyj
`@repr(C)`:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // UTF-8 zakończony bajtem zerowym
    padding: [UInt8; 4],
};
```

Osadzone pola tablic o stałym rozmiarze `[T; N]` wewnątrz rekordów `@repr(C)` oraz
rekordów wskazywanych przez `extern` niosą dokładny rozmiar C ABI, wyrównanie
oraz składowanie elementów zarówno w kompilacji źródłowej, jak i w serializowanym
formacie przesyłowym VBC, w tym dla tablic rekordów i tablic zagnieżdżonych.
Rozwiązywanie układu rozwija zadeklarowane aliasy typów (takie jak
`type CcBytes is [Byte; 20];`), przezroczyste jednopolowe typy opakowujące
(`type Handle is (*mut Byte);`), wyliczenia jednostkowe niosące jawną reprezentację
całkowitą (`@repr(UInt8)`, `@repr(Int32)` i inne reprezentacje całkowite o stałej
szerokości), zagnieżdżone moduły inline oraz jednofunkcyjne deklaracje
`@ffi("...") extern fn` obok bloków `extern "C"` i `ffi`.

Interpreter dokonuje marshallingu między zadeklarowanym układem C a żywym
składowaniem elementów Verum w obu kierunkach; osadzona tablica o stałym rozmiarze
jest układana bezpośrednio wewnątrz rekordu zamiast zastępowania jej wskaźnikiem.

Walidacja układu kończy się błędem kompilacji (fail-closed), zamiast po cichu
tworzyć pola o rozmiarze wskaźnika:

- Rozmiary tablic muszą rozwiązywać się do dodatnich stałych mieszczących się w
  limicie rozmiaru układu, a zagnieżdżenie agregatów oraz rozwijanie aliasów mają
  ograniczoną głębokość (maksymalnie 8 poziomów).
- Nieobsługiwane pola niebędące typami C — `Tuple`, nieskalibrowany `Slice`, `Text`,
  typy generyczne, nierozwiązane ścieżki typów, typy sumaryczne bez jawnego
  całkowitego `@repr(...)`, cykliczne lub zbyt głębokie aliasy typów oraz
  rekurencyjne rekordy przekazywane przez wartość — są błędami czasu kompilacji.
- Tablic o stałym rozmiarze `[T; N]` (bezpośrednio ani poprzez alias typu) nie
  można przekazywać ani zwracać przez wartość w sygnaturach funkcji obcych.
  Zamiast tego przekaż wskaźnik lub referencję: `&[T; N]`, `&mut [T; N]`,
  `&unsafe [T; N]`, `*const [T; N]` i `*mut [T; N]` pozostają poprawnymi
  parametrami wskaźnikowymi.

Na 64-bitowych platformach ARM i x86 wywołujący AOT może pożyczyć lokalnie
skonstruowany płaski rekord `@repr(C)` złożony z pól logicznych i całkowitych
do funkcji obcej o stałej sygnaturze. Kompilator rozmieszcza każde pole pod
zadeklarowanym przesunięciem C. Dla parametru mutowalnego kopiuje pola z powrotem
po wywołaniu. Na przykład darwinowskie `kevent` zgłasza cztery dostępne bajty dla
potoku zawierającego cztery bajty. Jego filtr ze znakiem oraz pełna wartość
użytkownika o rozmiarze wskaźnika docierają do wywołującego.

Natywny backend AOT musi być w stanie zidentyfikować alokację rekordu oraz
dopasować zadeklarowane nazwy i typy jego pól. Natywne obniżanie (lowering)
kończy się błędem (fail-closed) — zamiast przekazywać surowe nagłówki obiektów
Verum — w przypadku zwracania agregatów przez wartość, parametrów agregatowych
przez wartość wymagających adaptacji pól, nieadaptowanych wywołań wariadycznych
lub pośrednich z agregatami, rekordów o nieznanym składowaniu oraz układów z
tablicami osadzonymi lub zagnieżdżonymi rekordami wymagającymi konwersji.

`@repr(transparent)` dla nowych typów opakowujących (newtype):

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## Współpraca z łańcuchami znaków {#string-interop}

Łańcuchy znaków C mają typ `*const Byte` (zakończone bajtem zerowym). Verum nie ma
`from_c_str`: wskaźnik nie jest wycinkiem, więc podajesz długość i
dekodujesz go jawnie.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` zwraca `Result<Text, Utf8Error>` — walidacja jest
wartością, którą obsługujesz, a nie czymś, co dzieje się niewidocznie podczas
konwersji. `Text.from_utf8_lossy` podstawia zamiast tego znaki zastępcze.
Surowe sekwencje bajtów niezakończone zerem używają typu `&unsafe [Byte]`.

## Wywołania zwrotne {#callbacks}

Przekaż nazwaną funkcję Verum do parametru o typie funkcyjnym w deklaracji `extern "C"`. Kompilator natywny używa typów parametrów i wyniku, aby wygenerować punkt wejścia C. Poniższy komparator otrzymuje dwa wskaźniki do żywych bajtów i zwraca ujemną, zerową lub dodatnią wartość `Int32`.

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

Wywołanie zwrotne może przyjmować surowe wskaźniki i obsługiwane wartości skalarne. Jego argumenty i wartość zwracana muszą odpowiadać zadeklarowanej sygnaturze C. Natywny punkt wejścia ma czas życia całego programu. Wywołujący musi utrzymać wszelkie dane osiągane przez wskaźnik przy życiu na czas każdego wywołania. Przechwycony stan, konteksty czasu wykonania, funkcje asynchroniczne, sygnatury rzucające wyjątki oraz agregaty przekazywane przez wartość wymagają innego interfejsu.

## Integracja z systemem budowania {#build-system-integration}

`Verum.toml` (pisownia małymi literami `verum.toml` jest akceptowana jako starsza postać rezerwowa):

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

Lub użyj skryptu budowania dla bardziej złożonych konfiguracji. Zobacz **[System budowania](/pl/docs/tooling/build-system)**.

## Czego Verum nie robi {#what-verum-does-not-do}

- **Brak bindgen**: Verum nie generuje automatycznie powiązań FFI z nagłówków
  C. Tworzenie powiązania z biblioteką C jest świadomym aktem pisania kontraktu.
- **Brak `extern "C++"`**: C++ wraz z jego menażerią ABI pozostaje poza zakresem.
  Opakuj C++ w warstwę pośrednią C.
- **Brak automatycznego marshallingu**: `Text` nie staje się po cichu `char*`.
  Samodzielnie piszesz konwersję.

## Praktyczny przykład — minimalne powiązanie z `libsodium` {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// Bufory bajtów FFI MUSZĄ przekraczać granice C jako spakowane tablice `[Byte; N]`
// (lub podwycinki `&[Byte]` / `&mut [Byte]` wsparte spakowaną pamięcią bajtów),
// nigdy przez `List<Byte>.as_mut_ptr()`, ponieważ `List<Byte>` przechowuje 8-bajtowe
// sloty w kodowaniu NaN-boxing zamiast ciągłych bajtów `uint8_t`.
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

Każdy blok `unsafe` ma wąsko ograniczony zakres, kontrakt graniczny precyzyjnie
określa, co biblioteka czyta i zapisuje, a SMT dowodzi `requires` w każdym
miejscu wywołania. Zobacz **[Książka kucharska → FFI](/pl/docs/cookbook/ffi)**, aby
przejść pełny przykład wraz z tłumaczeniem błędów.

## Zobacz także {#see-also}

- **[Książka kucharska → FFI](/pl/docs/cookbook/ffi)** — kompletny przewodnik
  z tłumaczeniem błędów przez granicę.
- **[Język → atrybuty](/pl/docs/language/attributes)** — `@extern`,
  `@repr`.
- **[Biblioteka standardowa → sys](/pl/docs/stdlib/sys)** — warstwa rozruchowa jądra
  V-LLSI, korzystająca z tego samego mechanizmu FFI.
- **[Architektura → generowanie kodu](/pl/docs/architecture/codegen)** — jak
  backend LLVM emituje trampoliny FFI.
