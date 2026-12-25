---
sidebar_position: 33
title: script
description: "Wbudowane wykonywanie skryptów — program macierzysty Verum kompiluje i uruchamia skrypty Verum w czasie wykonania, w tym samym procesie, na tym samym interpreterze VBC."
status: partial
status_detail: "Testy regresyjne interpretera obejmują wywołania zwrotne hosta z przechwyconym kontekstem i typami generycznymi, tożsamość hosta oraz czas życia uchwytu Engine. Session, Outcome i World zachowują starsze ścieżki oparte na surowych uchwytach; nie stanowi to jednak dowodu pełnej izolacji piaskownicy ani parytetu z kompilacją natywną."
locale: "pl"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/pl/docs/stdlib/script"
---

# `core.script` — Verum jako własny język skryptowy {#core-script-verum-as-its-own-scripting-language}

Program macierzysty Verum może kompilować i uruchamiać **skrypty** Verum w czasie
wykonania, w ramach tego samego procesu, na tym samym interpreterze VBC (kod bajtowy Verum),
na którym działa sam program macierzysty.

`Engine` kompiluje kod źródłowy za pośrednictwem zainstalowanego w hoście zaczepu
kompilatora i uruchamia go w interpreterze. Bez tego zaczepu ewaluacja kodu
źródłowego zgłasza `CompilerUnavailable`; uruchomienie uprzednio skompilowanego
modułu jest osobną operacją. Osadzanie w kodzie natywnym wymaga własnej integracji
kompilatora i środowiska uruchomieniowego.

W kodzie natywnym niskopoziomowy silnik `core.intrinsics.runtime.scripting`
zgłasza to niepowodzenie bezpośrednio. `script_engine_eval` zwraca wynik, dla którego
`script_outcome_is_ok` ma wartość fałsz, a `script_engine_last_error_kind` na
silniku zwraca `4` (`ErrorKind.Unavailable`). Każdy nieudany wynik pozostaje czytelny
po zwolnieniu silnika. Zwolnij każdy wynik za pomocą `script_outcome_free`, a każdy
silnik za pomocą `script_engine_free`. Przekazanie wygasłego uchwytu lub uchwytu
niewłaściwego rodzaju wywołuje błąd wykonania.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## Publiczna powierzchnia API {#public-api-surface}

`core.script` reeksportuje sześć głównych typów z `core.script.engine`:

| Typ | Rola |
|---|---|
| `Engine` | Afiniczna powierzchnia hosta typu kompiluj-i-uruchom (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Afiniczny uchwyt kompilacji jednokrotnej nad jednym lub wieloma połączonymi skryptami współdzielącymi stertę (`Session.call(fn_name)`). |
| `World` | Afiniczne trwałe środowisko ewaluacji, którego wspólna tabela i sterta są przenoszone między wywołaniami `World.eval(source)` (`World.new`, `World.eval`). |
| `ScriptValue` | Przekonwertowana wartość graniczna host/skrypt: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Wynik ewaluacji: `Ok(ScriptValue)` lub `Err(Text)`. |
| `ErrorKind` | Strukturalna kategoria błędu zwracana przez `Engine.last_error_kind()`: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

Utwórz silnik o ograniczonych zasobach za pomocą
`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` (przekazanie `0`
pozostawia dany limit nieograniczony). Przekaż wartości hosta do skryptu przed
`eval` lub `call` za pomocą `set_int`, `set_text`, `set_bool`, `set_float`,
`set_list` i `set_map`, a przechwycone wyjście skryptu sprawdź poprzez
`engine.stdout()`.

## Wywołania zwrotne hosta {#host-callbacks}

`Engine.register(name, callback)` akceptuje `fn(Int) -> Int`. Wywołanie zwrotne
zachowuje swoje przechwycone środowisko oraz leksykalne argumenty generyczne wymagane
przez jego ciało, w tym zagnieżdżone domknięcia. Rejestracja zachowuje wartość
wywoływalną (callable); nie zamienia domknięcia w goły identyfikator funkcji.

Wywołanie zwrotne jest powiązane ze swoim macierzystym interpreterem hosta oraz
modułem. Obcy host, wygasły host lub reset hosta unieważnia to uprawnienie. Błędy
wywołania zwrotnego propagują się z powrotem przez ewaluację skryptu. Operacje na
silniku wykorzystują uchwyty będące własnością interpretera oraz wyłączną dzierżawę
wykonania (exclusive execution lease): nieaktualne uchwyty i współbieżny dostęp
rekurencyjny do aktywnego silnika są odrzucane.

## Trzy uchwyty afiniczne {#the-three-affine-handles}

`Engine`, `Session` i `World` są zadeklarowane jako `affine`. `Engine` to
powierzchnia kompilacji i uruchamiania. `Session`, uzyskiwane przez `load`, `link`
lub `link2`, zachowuje skompilowane skrypty oraz współdzielony stan między
wywołaniami `Session.call` bez ponownej kompilacji. `World` zapewnia trwałe,
współdzielone środowisko ewaluacji między wywołaniami całych skryptów `World.eval`.

Deklaracje te same w sobie nie ustanawiają bezpieczeństwa uchwytów w czasie
wykonania. Rejestr sprawdzanych uchwytów obejmuje typ `Engine`; interfejsy
`Session`, `World` oraz wyników (`Outcome`) używają ścieżek surowych uchwytów,
które wymagają osobnej walidacji czasu życia.

## Granice wartości i zakres walidacji {#value-boundaries-and-validation-scope}

Wywołania zwrotne hosta działają na stanie swojego macierzystego hosta. Ewaluacja
skryptu wykorzystuje własny stan interpretera; współdzielony model wykonania nie
oznacza, że każda wartość może przekraczać granice stert bez konwersji.

`Engine.call_args` obsługuje samowystarczalne argumenty skalarne. Argumenty typów
`Text`, `List` i `Map` wymagają rekonstrukcji po stronie skryptu (lub przekazania
przez globalne settery hosta `set_text`, `set_list` i `set_map`). Wartości widoczne
poprzez wspólny `World` korzystają z odrębnego interfejsu i nie stanowią dowodu na
wsparcie złożonych argumentów pozycyjnych w `call_args`.

Egzekwowanie uprawnień (capabilities) również zależy od punktu wejścia. Ścieżka
wykonania wyniku w silniku instaluje własną politykę uprawnień (`ScriptCaps`);
skompilowane sesje oraz zagnieżdżone światy (`World`) nie dziedziczą tego uprawnienia
jednorodnie. Ponowne użycie interpretera nie wystarcza do zapewnienia izolacji w
piaskownicy. Zobacz
[ograniczenia egzekwowania skryptów](/pl/docs/getting-started/script-mode#enforcement-limits).

Testy regresyjne wywołań zwrotnych i uchwytów interpretera znajdują się w
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Obejmują one nakładkę `Engine`, wywołania zwrotne z przechwyconym kontekstem i
zagnieżdżonymi typami generycznymi, nieprawidłową własność hosta, błędy wywołań
zwrotnych oraz nieaktualne uchwyty. Nie potwierdzają one pełnej zgodności modułu,
izolacji niezaufanych skryptów ani parytetu z osadzaniem natywnym.

## Samodzielne skrypty i funkcje pomocnicze powłoki {#standalone-scripts-and-shell-helpers}

`core.script` osadza wykonywanie skryptów wewnątrz działającego programu
macierzystego Verum. Informacje o samodzielnych skryptach wiersza poleceń —
bezszablonowych plikach `.vr` uruchamianych za pomocą shebang `#!/usr/bin/env verum`
lub nagłówka TOML `// /// script`, wykonywanych w interpreterze Poziomu 0 albo
natywnie (AOT) na Poziomie 1 z pamięcią podręczną adresowaną treścią `ScriptCache`
(`~/.verum/script-cache/` i `~/.verum/script-aot-cache/`) — znajdziesz w
[Trybie skryptowym](/pl/docs/getting-started/script-mode).

Do obsługi argumentów procesu, funkcji kończących proces oraz inicjalizacji
uprawnień z nagłówka w skryptach powłoki (`args`, `arg`, `args_count`, `exit`,
`exit_success`, `exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`,
`script_main`) służy `core.shell.script` — opisany w
[core.shell](/pl/docs/stdlib/shell).
