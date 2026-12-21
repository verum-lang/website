---
sidebar_position: 33
title: script
description: "Eingebettetes Scripting — ein Host-Verum-Programm kompiliert und führt Verum-Skripte zur Laufzeit im selben Prozess auf demselben VBC-Interpreter (Verum Bytecode) aus."
status: partial
status_detail: "Interpreter-Regressionstests decken erfasste und generische Host-Callbacks, Host-Identität sowie die Lebensdauer von Engine-Handles ab. Session, Outcome und World behalten Legacy-Pfade mit rohen Handles bei; dies begründet weder vollständiges Sandboxing noch native Parität."
locale: "de"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/de/docs/stdlib/script"
---

# `core.script` — Verum als eigene Skriptsprache {#core-script-verum-as-its-own-scripting-language}

Ein Host-Verum-Programm kann Verum-**Skripte** zur Laufzeit im selben Prozess
auf demselben VBC-Interpreter (Verum Bytecode) kompilieren und ausführen, auf dem
auch der Host selbst läuft.

`Engine` kompiliert Quelltext über den installierten Compiler-Hook des Hosts und
führt ihn in einem Interpreter aus. Ohne diesen Hook meldet die
Quelltextauswertung `CompilerUnavailable`; das Ausführen eines bereits
kompilierten Moduls ist eine separate Operation. Eine native Einbettung erfordert
eine eigene Compiler-/Laufzeitintegration.

In nativem Code meldet die Low-Level-Engine `core.intrinsics.runtime.scripting`
diesen Fehler direkt. `script_engine_eval` erzeugt ein Outcome, bei dem
`script_outcome_is_ok` falsch ist und `script_engine_last_error_kind` auf der
Engine `4` (`ErrorKind.Unavailable`) zurückgibt. Jedes fehlgeschlagene Outcome
bleibt auch nach dem Freigeben der Engine lesbar. Geben Sie jedes Outcome mit
`script_outcome_free` und jede Engine mit `script_engine_free` frei. Die
Übergabe eines abgelaufenen Handles oder eines falschen Handle-Typs löst einen
Laufzeitfehler aus.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("Skript fehlgeschlagen"),
    }
}
```

## Öffentliche API-Oberfläche {#public-api-surface}

`core.script` re-exportiert sechs zentrale Typen aus `core.script.engine`:

| Typ | Aufgabe |
|---|---|
| `Engine` | Affine Host-Schnittstelle zum Kompilieren und Ausführen (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Affines Einmal-Kompilierungs-Handle über ein oder mehrere gelinkte Skripte mit gemeinsamem Heap (`Session.call(fn_name)`). |
| `World` | Affine persistente Auswertungsumgebung, deren gemeinsame Tabelle und deren Heap über Aufrufe von `World.eval(source)` hinweg erhalten bleiben (`World.new`, `World.eval`). |
| `ScriptValue` | Gemarshalter Wert an der Host-/Skript-Grenze: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Auswertungsergebnis: `Ok(ScriptValue)` oder `Err(Text)`. |
| `ErrorKind` | Strukturierte Fehlerkategorie, zurückgegeben von `Engine.last_error_kind()`: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

Erstellen Sie eine ressourcenbegrenzte Engine mit
`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` (die Übergabe
von `0` lässt ein einzelnes Limit unbegrenzt). Übergeben Sie Host-Werte vor
`eval` oder `call` mit `set_int`, `set_text`, `set_bool`, `set_float`,
`set_list` und `set_map` an ein Skript, und lesen Sie die erfasste Skriptausgabe
über `engine.stdout()` aus.

## Host-Callbacks {#host-callbacks}

`Engine.register(name, callback)` akzeptiert `fn(Int) -> Int`. Ein Callback
behält seine erfasste Umgebung sowie die lexikalischen generischen Argumente,
die sein Rumpf benötigt, einschließlich verschachtelter Closures. Die
Registrierung bewahrt den aufrufbaren Wert; sie wandelt eine Closure nicht in
einen bloßen Funktionsbezeichner um.

Ein Callback ist an seinen ursprünglichen Host-Interpreter und sein Modul
gebunden. Ein fremder Host, ein abgelaufener Host oder ein Host-Reset macht
diese Berechtigung ungültig. Callback-Fehler werden durch die Skriptauswertung
zurückpropagiert. Engine-Operationen verwenden vom Interpreter verwaltete
Handles und ein exklusives Ausführungs-Lease: veraltete Handles und
wiedereintretende Zugriffe auf eine aktive Engine werden abgewiesen.

## Die drei affinen Handles {#the-three-affine-handles}

`Engine`, `Session` und `World` sind als `affine` deklariert. `Engine` ist die
Schnittstelle zum Kompilieren und Ausführen. `Session`, bezogen über `load`,
`link` oder `link2`, bewahrt kompilierte Skripte und gemeinsamen Zustand über
Aufrufe von `Session.call` hinweg ohne erneute Kompilierung. `World` stellt eine
persistente gemeinsame Auswertungsumgebung über vollständige
`World.eval`-Skriptaufrufe hinweg bereit.

Diese Deklarationen begründen für sich genommen keine Laufzeitsicherheit für
Handles. Das geprüfte Handle-Register deckt `Engine` ab; die Schnittstellen
`Session`, `World` und Outcome nutzen Pfade mit rohen Handles, die eine
separate Lebensdauervalidierung erfordern.

## Wertgrenzen und Validierungsumfang {#value-boundaries-and-validation-scope}

Host-Callbacks laufen gegen ihren ursprünglichen Host-Zustand. Die
Skriptauswertung nutzt ihren eigenen Interpreter-Zustand; ein gemeinsames
Ausführungsmodell bedeutet nicht, dass jeder Wert ohne Konvertierung über
Heaps hinweg übertragen werden kann.

`Engine.call_args` unterstützt in sich geschlossene skalare Argumente.
Argumente der Typen `Text`, `List` und `Map` erfordern eine Rekonstruktion auf
der Skriptseite (oder die Übergabe über die globalen Host-Setter `set_text`,
`set_list` und `set_map`). Werte, die über ein gemeinsames `World` sichtbar
sind, nutzen eine eigene Schnittstelle und begründen keine Unterstützung für
zusammengesetzte Positionsargumente in `call_args`.

Die Durchsetzung von Capabilities hängt ebenfalls vom Einstiegspunkt ab. Der
Outcome-Ausführungspfad der Engine installiert ihre Capability-Richtlinie
(`ScriptCaps`); kompilierte Sessions und verschachtelte Worlds erben diese
Berechtigung nicht einheitlich. Die Wiederverwendung des Interpreters reicht
allein nicht aus, um eine Sandbox-Isolation zu gewährleisten. Siehe
[Grenzen der Durchsetzung im Skriptmodus](/de/docs/getting-started/script-mode#enforcement-limits).

Die Interpreter-Regressionstests für Callbacks und Handles befinden sich in
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Sie decken den `Engine`-Wrapper, erfasste und verschachtelte generische
Callbacks, ungültige Host-Eigentümerschaft, Callback-Fehler und veraltete
Handles ab. Sie begründen weder vollständige Modulkonformität noch die
Isolation nicht vertrauenswürdiger Skripte oder Parität mit nativer Einbettung.

## Eigenständige Skripte und Shell-Hilfsfunktionen {#standalone-scripts-and-shell-helpers}

`core.script` bettet die Skriptausführung in ein laufendes Host-Verum-Programm
ein. Für eigenständige Kommandozeilenskripte — `.vr`-Dateien ohne Boilerplate,
gestartet über einen `#!/usr/bin/env verum`-Shebang oder einen
`// /// script`-TOML-Frontmatter-Block und ausgeführt wahlweise im
Stufe-0-Interpreter oder per Stufe-1-AOT mit inhaltsadressiertem
`ScriptCache`-Caching (`~/.verum/script-cache/` und
`~/.verum/script-aot-cache/`) — siehe
[Skriptmodus](/de/docs/getting-started/script-mode).

Für Prozessargumente, Exit-Hilfsfunktionen und
Frontmatter-Berechtigungs-Bootstrapping in Shell-Skripten (`args`, `arg`,
`args_count`, `exit`, `exit_success`, `exit_failure`, `die`, `bootstrap`,
`bootstrap_from_file`, `script_main`) verwenden Sie `core.shell.script` —
dokumentiert unter [core.shell](/de/docs/stdlib/shell).
