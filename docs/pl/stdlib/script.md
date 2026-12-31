---
sidebar_position: 33
title: script
description: "Wbudowane wykonywanie skryptów — program macierzysty Verum kompiluje i uruchamia skrypty Verum w czasie wykonania, w tym samym procesie, na tym samym interpreterze VBC, z typowanym marshalingiem wartości, wywołaniami zwrotnymi hosta, sesjami kompilowanymi jednokrotnie i współdzielonymi światami."
status: partial
status_detail: "Testy zgodności interpretera w core-tests/script/engine obejmują Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval oraz klasyfikację ErrorKind, obok testów regresyjnych dla wywołań zwrotnych hosta z przechwyconym kontekstem i typami generycznymi, tożsamości hosta oraz czasu życia uchwytu Engine; pełna izolacja piaskownicy i parytet natywnego AOT pozostają śledzone osobno."
locale: "pl"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/pl/docs/stdlib/script"
---

# `core.script` — Verum jako własny język skryptowy {#core-script-verum-as-its-own-scripting-language}

**Warstwa:** Pierścień 4 (`language-services`) · **Montowanie:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` pozwala programowi macierzystemu w Verum dynamicznie kompilować
i wykonywać skrypty Verum w czasie wykonania, wewnątrz tego samego procesu, na tym
samym interpreterze VBC, na którym działa sam program macierzysty — bez dodatkowego
środowiska maszyny wirtualnej. Skalary (`Nil`, `Bool`, `Int`, `Float`), `Text`,
`List` oraz `Map` są serializowane (marshaling) rekurencyjnie na dowolną głębokość
zagnieżdżenia ponad granicą host/skrypt.

Wybierz `core.script`, gdy osadzasz dostarczane przez użytkowników wtyczki,
silniki reguł albo skrypty gier i przepływów pracy wewnątrz procesu hosta Verum.
Samodzielne skrypty `.vr` uruchamiane z wiersza poleceń opisano w sekcjach
[Tryb skryptowy](/pl/docs/getting-started/script-mode) oraz [`core.shell.script`](/pl/docs/stdlib/shell#script).

## Wybór API skryptowego {#choosing-a-scripting-api}

| Potrzeba | Użyj | Główna powierzchnia |
| --- | --- | --- |
| Jednorazowa dynamiczna ewaluacja ze zmiennymi globalnymi i wywołaniami zwrotnymi hosta | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Ewaluacja z ograniczeniem zasobów (limity pamięci, paliwa i czasu zegarowego) | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Jednokrotna kompilacja (jedno- lub wielomodułowa) i wielokrotne wywoływanie na jednej współdzielonej stercie | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| Stanowy REPL lub notatnik zachowujący współdzielone zmienne globalne i stertę pomiędzy uruchomieniami całych skryptów | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Samodzielne skrypty CLI `.vr` uruchamiane bezpośrednio z powłoki (bez osadzania w hoście) | [Tryb skryptowy](/pl/docs/getting-started/script-mode), [`core.shell.script`](/pl/docs/stdlib/shell#script) | Środowisko uruchomieniowe shebang/frontmatter, `args`, `arg`, `bootstrap`, `script_main` |

## Szybki start {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## Publiczna powierzchnia API (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` reeksportuje sześć głównych typów z `core.script.engine`:

| Typ | Rola |
| --- | --- |
| `Engine` | Powierzchnia hosta `affine` typu kompiluj-i-uruchom (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; zwalniana przy `Drop`) |
| `Session` | Uchwyt `affine` jednokrotnej kompilacji nad jednym lub kilkoma połączonymi skryptami współdzielącymi jedną stertę (`call(fn_name)`; zwalniany przy `Drop`) |
| `World` | Trwałe środowisko ewaluacji `affine`, którego współdzielona tabela i sterta przechowują stan pomiędzy kolejnymi ewaluacjami całych skryptów (`new`, `eval(source)`; zwalniane przy `Drop`) |
| `ScriptValue` | Przekazywana przez granicę wartość: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Wynik ewaluacji: `Ok(ScriptValue)` lub `Err(Text)` |
| `ErrorKind` | Kategoria błędu zwracana przez `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` a `Session` i `World` {#engine-vs-session-vs-world}

| Uchwyt | Model kompilacji | Czas życia stanu i sterty | Zmienne globalne / wywołania zwrotne hosta | Najlepsze do |
|---|---|---|---|---|
| `Engine` | Kompiluje przy każdym `eval` / `call` / `call_args` | Świeża sterta na wywołanie; limity ustawiane przez `Engine.sandboxed(...)` | Obsługuje zmienne globalne `set_*` oraz wywołania zwrotne `register` | Jednorazowej ewaluacji reguł, niezaufanych fragmentów kodu i tworzenia uchwytów `Session` |
| `Session` | Kompilacja jednokrotna przez `Engine.load` / `link` / `link2`, wielokrotne wywołania przez `call(fn_name)` | Współdzielona sterta pomiędzy wszystkimi wywołaniami `call` w sesji | Dziedziczy zmienne globalne i wywołania zwrotne silnika z momentu utworzenia | Wtyczek w gorących pętlach, skryptów wielomodułowych oraz powtarzanych wywołań zwrotnych |
| `World` | Kompiluje każde `eval(source)` dynamicznie względem istniejącego świata | Trwała sterta i współdzielona tabela przenoszone pomiędzy ewaluacjami całych skryptów | Samowystarczalny trwały stan ewaluacji | Interaktywnych REPL-i, stanowych notatników oraz przyrostowych obszarów roboczych skryptów |

### Metody `Engine`, `Session` i `World` {#engine-session-and-world-methods}

| Odbiornik | Metoda | Sygnatura | Zachowanie |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Tworzy silnik z domyślnymi (permisywnymi) limitami |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Tworzy silnik z limitami zasobów (`0` pozostawia dany limit nieograniczony) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Ustawia zmienną globalną hosta `Int` dostępną przez `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Ustawia zmienną globalną hosta `Text` dostępną przez `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Ustawia zmienną globalną hosta `Bool` dostępną przez `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Ustawia zmienną globalną hosta `Float` dostępną przez `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Przekazuje zmienną globalną `List` dostępną przez `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Przekazuje zmienną globalną `Map` dostępną przez `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Rejestruje wywołanie zwrotne hosta wywoływalne przez `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Kompiluje i uruchamia `main` w `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Kompiluje `source` i wywołuje nazwany punkt wejścia `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Kompiluje `source` i wywołuje `fn_name` z pozycyjnymi argumentami skalarnymi |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Kompiluje jeden skrypt raz do wielokrotnie używalnego obiektu `Session` |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Łączy dwa skrypty w jedną sesję `Session` ze współdzieloną stertą |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Łączy listę skryptów w jedną sesję `Session` ze współdzieloną stertą |
| `Engine` | `stdout` | `fn(&self) -> Text` | Przechwycone standardowe wyjście z ostatniego wywołania `eval` lub `call` silnika |
| `Engine` | `last_error` | `fn(&self) -> Text` | Diagnostyka kompilacji/linkowania z ostatniego nieudanego `link` / `link2` |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Ustrukturyzowana kategoria ostatniego błędu silnika |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Wywołuje `fn_name` bez ponownej kompilacji, współdzieląc stan między wywołaniami |
| `World` | `new` | `fn() -> World` | Tworzy pusty trwały świat ewaluacji |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Kompiluje i uruchamia `main` względem trwałej sterty i współdzielonej tabeli świata |

## Przykłady praktyczne {#worked-examples}

### Wykonywanie w piaskownicy i ustrukturyzowana inspekcja błędów {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Ogranicz pamięć do 4 MiB, paliwo do 50_000 instrukcji, czas zegara ściennego do 250 ms.
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### Przekazywanie typowanych zmiennych globalnych hosta i przechwytywanie `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### Rejestrowanie wywołań zwrotnych hosta (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` przyjmuje `fn(Int) -> Int`. Zarejestrowane
domknięcia zachowują swoje przechwycone środowisko oraz leksykalne argumenty
generyczne (w tym domknięcia zagnieżdżone); rejestracja zachowuje wartość
wywoływalną, zamiast spłaszczać ją do gołego identyfikatora funkcji.

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

Wywołanie zwrotne jest powiązane z macierzystym interpreterem i modułem hosta.
Obcy host, wygasły host lub zresetowanie hosta unieważnia to uprawnienie, a błędy
wywołania zwrotnego propagują się z powrotem przez ewaluację skryptu. Operacje na
silniku korzystają ze sprawdzanych uchwytów należących do interpretera z wyłączną
dzierżawą wykonania: nieaktualne uchwyty oraz dostęp wielobieżny do aktywnego
silnika są odrzucane.

### Wywoływanie nazwanych funkcji (`call` i `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Przekazywanie danych przez zmienne globalne hosta + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Przekazywanie pozycyjnych argumentów skalarnych przez call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Sesje kompilowane jednokrotnie i wieloskryptowe (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` i `call_args` kompilują kod źródłowy przy każdym
wywołaniu. Użyj `load`, `link2` lub `link`, aby skompilować raz do obiektu
`Session`, którego funkcje współdzielą jedną stertę pomiędzy wywołaniami
`Session.call`. Jeśli linkowanie zawiedzie, sprawdź `engine.last_error()` i
`engine.last_error_kind()`, aby odczytać diagnostykę kompilacji/linkowania.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Pojedynczy skrypt skompilowany raz:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Dwa skrypty połączone w jedną współdzieloną sesję:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Dowolna lista skryptów wtyczek:
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### Trwałe środowiska wielokrotnej ewaluacji (`World.new` i `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` zachowuje współdzieloną tabelę klucz/wartość oraz stertę pomiędzy
oddzielnymi wywołaniami `World.eval`. Jeden skrypt zapisuje wartości przez
`script_set_int` / `script_set_text` (lub `script_set_bool`, `script_set_float`,
`script_set_list`, `script_set_map`), a kolejne skrypty odczytują je z powrotem
przez `script_global_*`:

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## Funkcje wewnętrzne hosta po stronie skryptu (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Skrypty działające wewnątrz `Engine` lub `World` komunikują się z hostem albo
współdzielonym światem za pomocą funkcji wewnętrznych po stronie skryptu
zadeklarowanych w `core.intrinsics.runtime.scripting`:

| Funkcja wewnętrzna | Sygnatura | Zachowanie |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Dynamiczny znacznik rodzaju zmiennej globalnej hosta/świata (`0` Nil/brak, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` inne) |
| `script_global_int` | `fn(name: Text) -> Int` | Odczytuje zmienną globalną `Int` (`0`, jeśli brak lub zły rodzaj) |
| `script_global_text` | `fn(name: Text) -> Text` | Odczytuje zmienną globalną `Text` (`""`, jeśli brak) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Odczytuje zmienną globalną `Bool` (`false`, jeśli brak lub zły rodzaj) |
| `script_global_float` | `fn(name: Text) -> Float` | Odczytuje zmienną globalną `Float` (`0.0`, jeśli brak lub zły rodzaj) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Odtwarza listę `List<T>` hosta/świata na stercie skryptu |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Odtwarza mapę `Map<K, V>` hosta/świata na stercie skryptu |
| `script_set_int` | `fn(name: Text, value: Int)` | Zapisuje `Int` do tabeli współdzielonych zmiennych globalnych |
| `script_set_text` | `fn(name: Text, value: Text)` | Zapisuje `Text` do tabeli współdzielonych zmiennych globalnych |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Zapisuje `Bool` do tabeli współdzielonych zmiennych globalnych |
| `script_set_float` | `fn(name: Text, value: Float)` | Zapisuje `Float` do tabeli współdzielonych zmiennych globalnych |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Udostępnia `List<T>` w tabeli współdzielonych zmiennych globalnych |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Udostępnia `Map<K, V>` w tabeli współdzielonych zmiennych globalnych |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Wywołuje zarejestrowane przez hosta wywołanie zwrotne `fn(Int) -> Int` (`0`, jeśli niezarejestrowane) |

## Zaczep kompilatora, zachowanie natywne i granice wartości {#compiler-hook-native-behavior-and-value-boundaries}

### Wymaganie zaczepu kompilatora {#compiler-hook-requirement}

`Engine` kompiluje napisy źródłowe za pośrednictwem zainstalowanego w hoście
zaczepu kompilatora (obecnego w Verum CLI, REPL oraz każdym hoście linkującym
`verum_compiler`) i wykonuje je w interpreterze VBC. Bez tego zaczepu ewaluacja
kodu źródłowego kończy się błędem `ErrorKind.Unavailable`.

W okrojonych plikach wykonywalnych natywnych korzystających bezpośrednio z
niskopoziomowej powierzchni `core.intrinsics.runtime.scripting` funkcja
`script_engine_eval` zwraca wynik, dla którego `script_outcome_is_ok` ma wartość
`false`, a `script_engine_last_error_kind` zwraca `4` (`ErrorKind.Unavailable`).
Nieudane wyniki pozostają czytelne po zwolnieniu silnika; zwalniaj każdy wynik
za pomocą `script_outcome_free`, a każdy silnik za pomocą `script_engine_free`.
Przekazanie wygasłego uchwytu lub uchwytu niewłaściwego rodzaju wywołuje błąd
czasu wykonania.

### Uchwyty afiniczne i zakres walidacji {#affine-handles-and-validation-scope}

`Engine`, `Session` i `World` są zadeklarowane jako `affine`, dzięki czemu
każdy z nich jest wyłącznym właścicielem swojego natywnego uchwytu i zwalnia go
deterministycznie przy `Drop`. Rejestr sprawdzanych uchwytów obejmuje obecnie
`Engine`; `Session`, `World` oraz surowe uchwyty wyników zachowują ścieżki
oparte na surowych wskaźnikach wymagające zdyscyplinowanego zarządzania czasem życia.

### Marshaling wartości i ograniczenia uprawnień {#value-marshaling-and-capability-limits}

- Wywołania zwrotne hosta działają na stanie macierzystego interpretera hosta,
  natomiast ewaluacja skryptu działa na własnym stanie interpretera; wartości
  przekraczające granicę są serializowane zamiast współdzielenia surowych
  wskaźników między niepowiązanymi interpreterami.
- `Engine.call_args` obsługuje samodzielne argumenty skalarne. Wartości
  `Text`, `List` i `Map` przekazuj przez `set_text`, `set_list` oraz `set_map`
  (i odczytuj po stronie skryptu przez `script_global_*`).
- Egzekwowanie uprawnień zależy od punktu wejścia: ścieżka wykonania wyniku w
  silniku instaluje swoją politykę uprawnień (`ScriptCaps`), podczas gdy
  skompilowane sesje oraz zagnieżdżone światy nie dziedziczą tych uprawnień w
  sposób jednolity. Samo ponowne użycie interpretera nie zapewnia izolacji
  piaskownicy dla niezaufanego kodu — zobacz
  [ograniczenia egzekwowania dla skryptów](/pl/docs/getting-started/script-mode#enforcement-limits).
- Testy regresyjne interpretera w [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)
  obejmują opakowanie `Engine`, przechwycone i zagnieżdżone wywołania zwrotne
  generyczne, sprawdzanie tożsamości hosta, błędy wywołań zwrotnych oraz
  nieaktualne uchwyty. Nie ustanawiają one pełnej zgodności modułu, izolacji
  niezaufanych skryptów ani parytetu natywnego.

## Zobacz także {#see-also}

- [Tryb skryptowy](/pl/docs/getting-started/script-mode) — samodzielne skrypty `.vr` z shebangiem, metadanymi `// /// script` i pamięcią podręczną adresowaną zawartością.
- [`core.shell.script`](/pl/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap` oraz `script_main` dla skryptów powłoki wiersza poleceń.
- [`core.cog`](/pl/docs/stdlib/cog) — inspekcja archiwów `.vbca` i manifesty pakietów cog.
