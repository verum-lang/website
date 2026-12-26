---
sidebar_position: 4
title: Hello, World
description: "Twój pierwszy program w Verum — kanoniczne print, typ uściślający oraz SMT w akcji."
locale: "pl"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/pl/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

To pięciominutowe ćwiczenie. Po jego zakończeniu będziesz mieć za sobą:

- Utworzenie projektu.
- Uruchomienie programu w Verum.
- Zobaczenie w działaniu typów uściślających oraz solvera SMT.
- Zrozumienie struktury typowego pliku Verum.

**Wymaganie wstępne:** [Instalacja](/pl/docs/getting-started/installation) —
polecenie `verum --version` musi działać poprawnie.

## Utwórz projekt {#create-a-project}

Polecenie `verum new` pyta, którego profilu języka użyć — Verum posiada trzy
(`application`, `systems`, `research`), dobierające różne domyślne ustawienia
weryfikacji oraz bezpieczeństwa. Przekaż flagę `--profile`, aby odpowiedzieć od razu:

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

Wygenerowany szkielet zawiera:

- **`verum.toml`** — manifest pakietu (akceptowany również jako
  `Verum.toml`). Nazwa coga, wersja, zależności, domyślne ustawienia
  weryfikacji, profile budowania oraz ustawienia czasu wykonania.
- **`src/main.vr`** — punkt wejścia (dla aplikacji binarnych) lub
  `src/lib.vr` (dla bibliotek).
- **`tests/`**, **`benches/`**, **`examples/`** — standardowe poddrzewa
  automatycznie rozpoznawane przez system budowania.

Wybierz profil odpowiedni dla projektu:

| Profil | Ustawienia domyślne |
|--------|---------------------|
| `application` | brak bloków `unsafe`, typy uściślające + sprawdzenia w czasie wykonania, bezpieczny domyślnie (zalecany) |
| `systems` | dozwolone bloki `unsafe` oraz `&unsafe T`, ręczne zarządzanie pamięcią, włączone FFI |
| `research` | typy zależne + dowody formalne + weryfikacja SMT |

Pełny schemat manifestu opisano w rozdziale [Struktura projektu](/pl/docs/getting-started/project-structure).

## Domyślny program {#the-default-program}

Plik `src/main.vr` (wygenerowany przez profil `application`):

```verum
// hello — aplikacja Verum
// Profil: application (domyślnie bezpieczny, brak @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Typy semantyczne: List (nie Vec), Text (nie String), Maybe (nie Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Warto zwrócić uwagę na dwie kwestie:

1. **`print` jest funkcją**, a nie makrem. Bez `!`, bez `println!`.
   Standardowe wyjście należy do niewielkiego zestawu operacji wbudowanych,
   które nie wymagają jawnego kontekstu — pełną listę zawiera
   [reference/builtins](/pl/docs/reference/builtins).
2. **Zależności kontekstowe są jawne.** Gdy funkcja potrzebuje bazy
   danych, loggera, zegara lub czegokolwiek wykraczającego poza operacje
   wbudowane, deklarujesz to: `fn handle(...) using [Database, Logger, Clock]`.
   Żadnych zmiennych globalnych, żadnego `@Autowired`. Pełne reguły
   propagacji opisuje rozdział [system kontekstów](/pl/docs/language/context-system).

## Zbuduj i uruchom {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

Flaga `--interp` (skrót od `--tier interpret`) kompiluje kod do kodu bajtowego
VBC i wykonuje go natychmiast bez konsolidacji natywnego pliku
wykonywalnego. Chociaż `verum new` wymienia `verum build` oraz `verum run` jako
kolejne kroki, rozpoczęcie od `--interp` pomija początkową kompilację LLVM
AOT, gdy zależy Ci wyłącznie na szybkiej informacji zwrotnej. CLI podaje
również czas wykonania, który zależy od maszyny i programu.

Bez jawnie podanego trybu wykonanie projektu wynika z pola `[codegen].tier`
w manifeście; jego wartość domyślna to `"aot"`. Użyj `verum run --aot`,
aby skompilować i uruchomić natywny plik binarny, lub zbuduj go do
późniejszego uruchomienia:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Profil release włącza optymalizacje i domyślnie wyłącza asercje debugowe.
Aby usunąć symbole z pliku wykonywalnego, zażądaj tego jawnie:

```bash
verum build --release --strip
```

Rozmiar pliku binarnego oraz czas wykonania zależą od programu, architektury
docelowej i konfiguracji budowania. Mierz obciążenia, które zamierzasz wdrażać.

## Zabawa z łańcuchem formatującym {#play-with-a-format-string}

Łańcuchy formatujące korzystają ze składni `f"..."`:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Wyjście:

```
Hello, Verum v1!
```

Interpolacja wewnątrz `f"..."` uruchamia kontrolę typów dla każdego wyrażenia;
zarówno `{name}`, jak i `{version}` mają wywnioskowane typy i są konwertowane
za pomocą swoich implementacji `Display`. Pełną gramatykę literałów
formatujących, w tym specyfikatory formatu w stylu `{value:04}`, opisano w
[language/tagged-literals](/pl/docs/language/tagged-literals).

## Dodanie typu uściślającego {#adding-a-refinement-type}

Typy uściślające dołączają predykat do typu. Każda wartość musi go spełniać —
co jest sprawdzane w czasie kompilacji.

Zaktualizuj `src/main.vr`:

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` jest typem `Text` ograniczonym predykatem uściślającym, a parametr
`name` jest ograniczony warunkiem `self.len() <= 50`. Ograniczenie parametru
wejściowego sprawia, że kontrakt zwracanej wartości daje się udowodnić: przy
dowolnym nieograniczonym typie `Text` wyrażenie `"Hello, " + name + "!"`
mogłoby przekroczyć 100 bajtów i żaden solver nie mógłby udowodnić `Greeting`.
Gdy `name.len() <= 50`, każda zwracana wartość ma długość od 8 do 58, więc
warunek `!self.is_empty() && self.len() < 100` zawsze zachodzi.

Tam, gdzie uściślenie mieści się w rozstrzygalnym fragmencie solvera, backend
SMT zamyka zobowiązanie statycznie i **nie emituje żadnego sprawdzenia w czasie
wykonania**. W profilu `application` każde sprawdzenie, którego solver nie
potrafi rozstrzygnąć statycznie, przechodzi w asercję w czasie wykonania.

## Odrzucenie niemożliwego uściślenia przez kompilator {#seeing-the-compiler-reject-an-impossible-refinement}

Użyj `verum verify`, aby rozstrzygnąć zobowiązania uściśleń za pomocą backendu
SMT. Wypróbuj uściślenie, które kompilator potrafi jednoznacznie obalić:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // BŁĄD KOMPILACJI: 0 nie spełnia {self > 0}
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

Polecenie `verum build` w profilu `application` przełącza się na sprawdzenia
w czasie wykonania dla uściśleń, których kontroler statyczny nie potrafi
rozstrzygnąć. Osobny punkt wejścia `verum verify` uruchamia dedykowany potok
SMT — kierowany przez `verum_smt::SmtBackendSwitcher`, który wybiera adapter albo
portfel strategii na podstawie mieszanki teorii w predykacie. Uściślenia
udowodnione przez solver są usuwane w czasie wykonania; uściślenia, których nie
potrafi rozstrzygnąć, spadają w profilu `application` do asercji w czasie
wykonania.

Dla uściśleń na nieograniczonych danych wejściowych (np. górne ograniczenie
długości łańcucha formatującego utworzonego z dowolnego parametru `Text`)
możliwości SMT zależą od tego, czy predykat mieści się w rozstrzygalnym
fragmencie wybranego solvera. Pełną macierz decyzji przedstawiono w
[verification/gradual-verification](/pl/docs/verification/gradual-verification).

## Dodanie testu {#adding-a-test}

Polecenie `verum new` wygenerowało już plik `tests/main_test.vr` z dwoma
testami startowymi (`test_example`, `test_semantic_types`) — uruchamiają się
one razem z tymi, które teraz dodasz, więc nie zdziw się, widząc cztery testy
zamiast dwóch. Utwórz plik `tests/greet_test.vr`. Plik testowy nie potrzebuje
instrukcji `mount` dla coga, do którego należy; funkcja `greet` jest widoczna
w zakresie, ponieważ test jest częścią tego samego coga:

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

Uruchom testy:

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` buduje i uruchamia każdy test jako natywny plik binarny — stąd
`tier=aot` w nagłówku — więc pierwsze uruchomienie wiąże się z kosztem
kompilacji AOT dla każdego testu. Czasy trwania zostały tu pominięte, ponieważ
dominuje w nich ta kompilacja oraz parametry Twojej maszyny.

:::note{title="Dlaczego `let result: Text` w drugim teście"}

`greet` zwraca typ `Greeting`, czyli uściślenie typu `Text`. Wywołanie
`.contains` na takiej wartości przechodzi przez dyspozycję metod AOT, która
obecnie traci typ bazowy i przerywa działanie — `verum test` działa domyślnie
w trybie `tier=aot`, więc test nie powiódłby się tam, mimo że przechodziłby
w interpreterze. Powiązanie przez typ bazowy pozwala tego uniknąć. Metody
`.len()` oraz `.is_empty()` na tej samej wartości działają bez problemu,
dlatego pierwszy test nie wymaga adnotacji.

:::

Atrybut `@test` oznacza funkcję jako test. Testy działają domyślnie równolegle;
filtrowanie i opcje testów opisano w [tooling/cli](/pl/docs/tooling/cli).

## Co właśnie zrobiłeś {#what-you-just-did}

Udało Ci się:

- Utworzyć projekt za pomocą `verum new`.
- Wywołać wbudowaną funkcję kompilatora `print` (która nie wymaga klauzuli
  `using [...]`) i zobaczyć, jak zależności czasu wykonania, takie jak
  `FileSystem`, `Logger` czy własny kontekst `IO`, są deklarowane jawnie przez
  `using [...]`, gdy funkcja ich potrzebuje.
- Napisać funkcję sprawdzaną pod kątem typu uściślającego z ograniczonym
  parametrem wejściowym, dzięki czemu jej niezmiennik zwracany daje się udowodnić.
- Zobaczyć, jak `verum verify` odrzuca niespełnialne uściślenie błędem czasu
  kompilacji.
- Napisać i uruchomić testy.

Taki jest pełny rytm codziennej pracy w Verum. Każdy program:

1. Utrzymuje wbudowane operacje takie jak `print` zwięzłymi, a jednocześnie
   jawnie deklaruje zewnętrzne zależności czasu wykonania przez konteksty
   `using [...]` (oddzielnie od wnioskowanych w czasie kompilacji własności
   obliczeniowych, takich jak `IO` czy `Pure`).
2. Dołącza niezmienniki do typów (uściślenia) oraz do funkcji
   (`requires` / `ensures`).
3. Pozwala kompilatorowi zweryfikować to, co potrafi udowodnić kontroler
   statyczny; SMT rozstrzyga resztę.
4. Przechodzi do asercji w czasie wykonania tylko tam, gdzie dowody nie zostały
   jeszcze napisane.

## Następne kroki {#next}

- **[Model mentalny i kamień z Rosetty](/pl/docs/getting-started/mental-model)** —
  porównawcza mapa składni z Rust, TypeScript, Go i C++ oraz pięć kluczowych
  zmian paradygmatu.
- **[Przewodnik po języku](/pl/docs/getting-started/tour)** — reszta języka
  w dziesięć minut.
- **[Struktura projektu](/pl/docs/getting-started/project-structure)** —
  `verum.toml`, moduły, pakiety cog, układ przestrzeni roboczej.
- **[Samouczek narzędzia CLI z typami](/pl/docs/tutorials/cli-tool)** — zbuduj
  niewielki, prawdziwy program od zera (30 min).
- **[Zasady inżynierskie](/pl/docs/foundations/principles)** — dziesięć
  zasad inżynierskich kształtujących każdą decyzję w Verum.
