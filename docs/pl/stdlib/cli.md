---
sidebar_position: 30
title: "core.cli — deklaratywny framework CLI"
description: "Twórz narzędzia wiersza poleceń na sposób Verum: typowane protokoły argumentów (FromArg / ValueEnum), płynny budowniczy AppBuilder.new, parser oparty na kombinatorach, diagnostyka typu „czy chodziło o”, kody wyjścia zgodne z sysexits oraz deklaratywna składnia @command."
status: regression-only
slug: "/pl/docs/stdlib/cli"
locale: "pl"
canonicalId: "stdlib/cli"
canonicalSha256: "73af86bb4a117376"
---

# `core.cli` — deklaratywny framework CLI {#core-cli-declarative-cli-framework}

`core.cli` to pierwszorzędny zestaw narzędzi języka Verum do budowania programów
wiersza poleceń. Traktuje CLI jako powierzchnię typowaną — każda flaga,
argument i podpolecenie jest deklaratywną specyfikacją, którą środowisko
uruchomieniowe rozwiązuje do sparsowanej wartości wraz ze strukturalną
diagnostyką — pozostawiając doraźne parsowanie `args.next()` w stylu Rusta w
kącie testów kompilatora, gdzie jego miejsce.

> **Jednowierszowy punkt wejścia.** `mount core.cli.*;` importuje wszystko,
> czego potrzebuje skrypt: typy, budowniczego, środowisko uruchomieniowe, model
> błędów oraz renderowanie pomocy. Bez drugiego coga, bez tańca wokół makr
> proceduralnych.

## 1. Model mentalny {#1-the-mental-model}

Program CLI to drzewo poleceń. Każde polecenie zawiera:

- **Flagi** — opcje długie (`--verbose`) i / lub krótkie (`-v`),
  które mogą przyjmować wartości (`--output FILE`).
- **Argumenty pozycyjne** — wymagane lub opcjonalne, z opcjonalną
  **arnością** (pojedynczy, powtarzany, wszystkie pozostałe).
- **Podpolecenia** — polecenia podrzędne, do których parser schodzi rekurencyjnie.
- **Obsługę (handler)** — funkcję Verum, która otrzymuje sparsowany
  rekord argumentów oraz kontekst i zwraca `ExitCode`.

Wszystko inne (tekst pomocy, uzupełnienia powłoki, strony podręcznika `man`,
opis JSON-schema, tryb próbny dry-run) jest wyprowadzane z tej specyfikacji
przez środowisko uruchomieniowe.

### Odczyt argumentów w `main` {#read-arguments-in-main}

W interpreterze oraz natywnych plikach wykonywalnych systemu macOS funkcja
`fn main()` może odczytywać `core.base.env.args()`. Jej pierwszym elementem jest
nazwa programu.

Na obu tych platformach `fn main(args: List<Text>) -> Int` otrzymuje posiadaną
listę argumentów użytkownika w kolejności. Pierwszym argumentem użytkownika jest
`args[0]`. Brak argumentów daje pustą listę. Pusty łańcuch nadal liczy się
jako jeden argument. Zwrócona liczba całkowita ustawia kod wyjścia.

Natywny plik wykonywalny systemu macOS odrzuca niepoprawne UTF-8 przed
wywołaniem tego punktu wejścia. Natywne kompilacje dla systemu Windows odrzucają
tę sygnaturę, ponieważ kod startowy nie może dostarczyć listy argumentów. Dla
tego celu użyj `fn main()`.

### Weryfikacja drzewa poleceń {#verify-a-command-tree}

`core.cli.verify.verify(&command)` sprawdza korzeń i każde podpolecenie w
kolejności deklaracji. `VerificationReport.is_clean()` informuje, czy znaleziono
błąd. `to_text()` zawiera pełną ścieżkę polecenia, na przykład
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` odwiedza to samo
drzewo. `Property.RequiredReachable` sprawdza, czy każda wymagana flaga może
uczestniczyć w poprawnym wywołaniu.

Diagnostyka zduplikowanej długiej flagi zawiera ścieżkę polecenia oraz
powtórzoną nazwę flagi. W systemie macOS natywne wykonanie zagnieżdżonego
klienta weryfikacji może zatrzymać się przed zwróceniem raportu.

### Odpytywanie ograniczenia boolowskiego {#query-a-boolean-constraint}

`BoolFormula` jest właścicielem swoich operandów. Użyj `iff` dla równoważności
oraz `imply_` dla implikacji. Ewaluator zapożycza formułę, więc możesz zadać
wiele pytań o to samo drzewo. Przy częściowym przypisaniu `evaluate` zwraca
`EvalResult.Unknown`, gdy którakolwiek ze stron równoważności pozostaje
nieokreślona.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` zwraca przypisanie spełniające, jeśli takie istnieje.
`is_valid(&formula)` szuka kontrprzykładu i zwraca `true`, gdy każde
przypisanie spełnia ograniczenie.

## 2. Deklaratywne API — wyprowadzenie `@command` {#2-declarative-api-command-derive-phase-1}

:::caution{title="Składnia deklaratywna"}
Kompilator nie generuje parsera poleceń na podstawie `@command`.
Poniższy przykład ilustruje składnię. Funkcja obsługująca przyjmująca
niestandardowy rekord `Args` nie może służyć jako punkt wejścia programu.

Deklaracja w `core/cli/derive_example.vr` używa `=` dla argumentów atrybutów
oraz nazwanej funkcji obsługującej przyjmującej `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Kogo przywitać.
    @arg(positional, required) name: Text,

    /// Powtórz powitanie N razy.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Pomiń znak nowej linii na końcu.
    @flag(long: "no-newline")
    no_newline: Bool,
};

fn main(args: Args) -> ExitCode {
    for _ in 0 .. args.count {
        if args.no_newline {
            print(&f"hello, {args.name}");
        } else {
            print(&f"hello, {args.name}\n");
        }
    }
    ExitCode.Ok
}
```

Atrybut `@command` ilustruje projekt powierzchni deklaratywnej, który
odzwierciedla łańcuch `AppBuilder` tworzący `CommandSpec` oraz `App` dla
`core.cli.runtime`.

## 3. API budowniczego — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Gdy potrzebujesz pełnej kontroli — programowego generowania specyfikacji,
dynamicznej rejestracji podpoleceń, niestandardowej logiki uzupełnień — zbuduj
drzewo poleceń bezpośrednio za pomocą `AppBuilder`:

Budowniczy to `AppBuilder`, który przyjmuje razem nazwę ORAZ jednowierszowy
opis — nie ma osobnego kroku `.about(…)`. To, czy flaga przyjmuje wartość, czy
jest przełącznikiem, wybiera się przez jej KONSTRUKTOR (`FlagSpec.value` vs
`FlagSpec.switch`), a nie przez budowniczego `.takes_value()`, i każdy
konstruktor specyfikacji przyjmuje tekst pomocy jako drugi argument.

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec);
```

`AppBuilder.build()` zwraca **`CommandSpec`** — opis polecenia — a
`App.from_spec` zamienia go w uruchamialne `App`. `App` nie jest typem
generycznym: to `{ spec, registry, style }`, a funkcje obsługujące dołącza się
przez `.register(name, handler)`.

Budowniczymi pojedynczych argumentów są `ArgBuilder` i `FlagBuilder`; każdy
kończy się wywołaniem `.build()` i zwraca odpowiednią specyfikację. Użyj
bezpośrednio konstruktorów `ArgSpec` / `FlagSpec`, gdy nie potrzebujesz
dodatkowych kroków:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

`App` można wywołać na kilka sposobów:

```verum
// Standardowe: parsuje argv z `env`, wywołuje obsługę i kończy proces.
// `run_or_exit` zwraca `!` — nie powraca. Wewnętrznie odczytuje
// `env.args()`, wywołuje `try_run` i przekazuje `code.code()` do `env.exit`.
app.run_or_exit();

// Tryb testowy: parsuje przygotowany wektor argv i zwraca kod wyjścia
// zamiast kończyć proces. Używane w `@test` i testach typu golden-test.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Eksport JSON-schema: specyfikacja serializuje się do stabilnego schematu
// dla edytorów / powłok / silników uzupełnień. Jest to wolna funkcja na
// SPECYFIKACJI, a nie metoda na aplikacji —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Długa flaga przyjmująca wartość akceptuje zarówno `--mode value`, jak i
`--mode=value`. Tylko pierwszy znak równości oddziela nazwę od wartości. Na
przykład `--mode=λ=x` dostarcza `λ=x`, a `--mode=` dostarcza pustą wartość.
Parser poleceń i kombinator flag stosują tę samą regułę.

Kombinator parsera odczytuje współdzielony wycinek tokenów argv. Wywołaj
`parser.parse(tokens, at)` z pozycją 0 dla listy przekazanej do
`main(args: List<Text>)` albo pozycją 1, aby pominąć nazwę programu w
`env.args()`. Wynikiem jest `core.cli.parser.ParseStep<A>` o trzech wariantach.

| Wynik | Znaczenie |
| --- | --- |
| `Matched { value, next }` | Parser utworzył wartość. Kontynuuj od `next`, które może być równe długości wycinka. Wartość może zapożyczać z wejścia. |
| `Mismatch(error)` | Parser odrzucił wejście na pozycji początkowej. Inny parser może spróbować z tej pozycji. |
| `Failed(error)` | Parser zgłasza zatwierdzony błąd, taki jak pasująca długa flaga bez swojej wartości. |

Na przykład `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
zbiera kolejne wartości `--mode` i zatrzymuje się na pierwszym innym tokenie.
Każde udane powtórzenie musi posunąć pozycję w obrębie wycinka. Niepoprawna
pozycja lub dopasowanie, które nie czyni postępu, zwraca `Failed`.

Użyj `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`,
aby odczytać co najwyżej jedno wystąpienie. Gdy flaga jest nieobecna, wynik
zawiera `Maybe.None` oraz pierwotną pozycję. Obecna flaga z brakującą wartością
zgłasza swój błąd przez oba kombinatory.

## 4. Model błędów {#4-the-error-model}

`App.try_run` zwraca `ParseError`, gdy parsowanie argumentów zakończy się
niepowodzeniem. Użyj `message()`, aby zapożyczyć podsumowanie, oraz
`diagnostics()`, aby zapożyczyć uporządkowany wycinek wskazówek. Każda
wskazówka potrafi wyrenderować się za pomocą `to_text()`. Rodzaj błędu określa
kod wyjścia poprzez `exit_code()`. Na przykład nieznana flaga odwzorowuje się
na `ExitCode.Usage`, którego kod numeryczny wynosi 2.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(error.message());
    for hint in error.diagnostics() {
        print(hint.to_text());
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

## 5. Moduły warstwowe {#5-layered-modules}

Gdy chcesz zaimportować tylko to, czego potrzebujesz, framework udostępnia
każdy komponent jako podmoduł `core.cli`:

| Moduł | Przeznaczenie |
|---|---|
| `core.cli.spec` | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types` | protokoły `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error` | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser` | parser argv oparty na kombinatorach (`Parser<A>`, `parse_argv`) |
| `core.cli.help` | adaptacyjny renderer pomocy (używa `core.term.style`) |
| `core.cli.builder` | płynny łańcuch `AppBuilder.new(…)` |
| `core.cli.runtime` | środowisko `App` + dyspozytor `HandlerContext` |
| `core.cli.derive` | obsługa metadanych wyprowadzenia `@command` |
| `core.cli.completion` | generowanie skryptów uzupełnień powłoki (bash, zsh, fish, powershell) |
| `core.cli.manpage` | renderer formatu `man(1)` |
| `core.cli.config` | rozwiązywanie plików konfiguracyjnych w stylu XDG |
| `core.cli.frontmatter` | parser bloków metadanych podzbioru TOML `//! ---` dla bibliotecznych CLI |
| `core.cli.permissions` | gruboziarniste sprawdzenia uprawnień poleceń `Permission` / `PermissionPolicy` |
| `core.cli.repl` | interaktywny host REPL |
| `core.cli.plugin` | jawny model `PluginManifest` / `PluginRegistry` |
| `core.cli.json_schema` | eksport JSON-schema dowolnego `CommandSpec` |
| `core.cli.refinement` | walidatory argumentów o typach uściślających (`Int { self > 0 }`, itp.) |
| `core.cli.testing` | parser trybu `@test`, fuzzing oraz funkcje pomocnicze do migawek |

## 6. Dyscyplina kodów wyjścia {#6-exit-code-discipline}

Programy CLI w Verum stosują rodzinę BSD `sysexits.h`. `ExitCode` zawiera
kanoniczny wykaz:

| Wariant | Kod | Kiedy |
|---|---:|---|
| `Ok` | 0 | powodzenie |
| `GenericError` | 1 | błąd ogólny |
| `Usage` | 2 | błędne argv / błąd parsowania |
| `DataErr` | 65 | niepoprawne dane wejściowe |
| `NoInput` | 66 | plik wejściowy nieczytelny |
| `NoUser` | 67 | adresat nieznany |
| `NoHost` | 68 | host nieznany |
| `Unavailable` | 69 | usługa niedostępna |
| `Software` | 70 | wewnętrzny błąd oprogramowania |
| `OsErr` | 71 | błąd na poziomie systemu operacyjnego |
| `CantCreate` | 73 | nie można utworzyć wyjścia |
| `IoErr` | 74 | ogólny błąd wejścia/wyjścia |
| `TempFail` | 75 | błąd tymczasowy (spróbuj ponownie) |
| `NoPerm` | 77 | brak uprawnień |
| `ConfigErr` | 78 | błąd konfiguracji |
| `SigInt` | 130 | przerwano (Ctrl-C) |
| `SigTerm` | 143 | zakończono |
| `Custom(Int)` | *n* | dowolny kod niewymieniony w powyższym wykazie |

`ExitCode` konwertuje wyłącznie w jednym kierunku: `code(&self) -> Int` daje
liczbę POSIX (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). Nie istnieje
`from_raw`; aby zakończyć działanie z numerem niewymienionym w typie wyliczeniowym,
wywołaj bezpośrednio `env.exit(n)`.

## 7. Integracja uprawnień {#7-permissions-integration}

`core.cli.permissions` definiuje gruboziarniste uprawnienia `Permission`
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), kontener
`PermissionPolicy` (`unrestricted()`, `empty()`, `grant(...)`, `allows(...)`)
oraz funkcję `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` zwraca `Result.Err(ParseError)` wskazujący pierwsze brakujące
uprawnienie; aplikacje mapujące odmowy bezpośrednio na kod wyjścia procesu
używają `ExitCode.NoPerm` (`77`). Aby poznać wymuszane przez CLI flagi
`--allow=<scope>[=<targets>]` i `--deny-all` izolacji piaskownicy skryptów, zobacz
[Uprawnienia trybu skryptowego](../getting-started/script-mode.md).

## 8. Testowanie {#8-testing}

`core.cli.testing` udostępnia działające w ramach procesu funkcje pomocnicze do
parsowania argv, fuzzingu i testów migawkowych (`try_parse`, `argv_of`,
`fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`):

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Greet")
        .arg(ArgSpec.required("name", "Who to greet"))
        .flag(FlagBuilder.value("count", "Repeat count").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

Użyj `snapshot_help(&spec, &expected)` lub `snapshot_text(&actual, &expected, &label)`,
aby porównać wyrenderowaną pomoc, uzupełnienia lub stronę podręcznika `man` z
oczekiwanym łańcuchem.

## 9. Wykrywanie wtyczek {#9-plugin-discovery}

Biblioteka standardowa udostępnia jawny rejestr wtyczek dla aplikacji, które
same składają swoją powierzchnię poleceń.

`core.cli.plugin` modeluje wtyczki zamiast ich wyszukiwać:
`PluginManifest.new(name, version)` oraz `PluginRegistry`, do którego wtyczki się
instaluje (`install`), pyta o ich liczbę (`count`) i dołącza do `CommandSpec`
(`attach_to`). Wyliczanie tego, co faktycznie znajduje się w `PATH`, nie jest
jego częścią — nie ma funkcji `discover()`, a rejestr wypełnia wywołujący.

## 10. Zobacz także {#10-see-also}

- [Tryb skryptowy](../getting-started/script-mode.md) — przyjazny dla shebang
  tryb jednoplikowy języka Verum, który pod spodem używa `core.cli`.
- [`core.term`](./term.md) — stylowanie terminala, podstawa renderowania w
  `core.cli.help`.
- [Książka kucharska: budowanie narzędzia CLI](../cookbook/cli-tool.md) —
  kompletny przykład praktyczny.
