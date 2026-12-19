---
sidebar_position: 33
title: script
description: "Eingebettetes Scripting — ein Host-Verum-Programm kompiliert und führt Verum-Skripte zur Laufzeit im selben Prozess auf demselben VBC-Interpreter (Verum Bytecode) aus."
status: partial
status_detail: "Interpreter-Regressionstests decken erfasste und generische Host-Callbacks, Host-Identität sowie die Lebensdauer von Engine-Handles ab. Session, Outcome und World behalten Legacy-Pfade mit rohen Handles bei; dies begründet weder vollständiges Sandboxing noch native Parität."
locale: "de"
canonicalId: "stdlib/script"
canonicalSha256: "0f2aada33186dd21"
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

In nativem Code kann die Low-Level-Engine `core.intrinsics.runtime.scripting`
diesen Fehler melden. `script_engine_eval` erzeugt ein Outcome, bei dem
`script_outcome_is_ok` falsch ist und `script_engine_last_error_kind` auf der
Engine 4 zurückgibt. Jedes fehlgeschlagene Outcome bleibt auch nach dem Freigeben
der Engine lesbar. Geben Sie jedes Outcome mit `script_outcome_free` und jede
Engine mit `script_engine_free` frei. Die Übergabe eines abgelaufenen Handles
oder eines falschen Handle-Typs löst einen Laufzeitfehler aus.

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

`Engine`, `Session` und `World` sind als affin deklariert. `Engine` ist die
Schnittstelle zum Kompilieren und Ausführen. `Session`, das über `load`,
`link` oder `link2` bezogen wird, bewahrt ein kompiliertes Skript und dessen
Zustand über Aufrufe hinweg. `World` stellt eine gemeinsame Umgebung bereit.

Diese Deklarationen begründen für sich genommen noch keine Laufzeitsicherheit
für Handles. Das geprüfte Handle-Register deckt derzeit `Engine` ab; die
Schnittstellen `Session`, `World` und Outcome enthalten noch Pfade mit rohen
Handles, die eine separate Lebensdauervalidierung erfordern.

## Wertgrenzen und Validierungsumfang {#value-boundaries-and-validation-scope}

Host-Callbacks laufen gegen ihren ursprünglichen Host-Zustand. Die
Skriptauswertung nutzt ihren eigenen Interpreter-Zustand; ein gemeinsames
Ausführungsmodell bedeutet nicht, dass jeder Wert ohne Konvertierung über
Heaps hinweg übertragen werden kann.

`Engine.call_args` unterstützt derzeit in sich geschlossene skalare Argumente.
Argumente der Typen `Text`, `List` und `Map` erfordern eine Rekonstruktion auf
der Skriptseite. Werte, die über ein gemeinsames `World` sichtbar sind, bilden
eine eigene Schnittstelle und begründen keine Unterstützung für diese
Aufrufargumente.

Die Durchsetzung von Capabilities hängt ebenfalls vom Einstiegspunkt ab. Der
Outcome-Ausführungspfad der Engine installiert ihre Capability-Richtlinie;
kompilierte Sessions und verschachtelte Worlds erben diese Berechtigung noch
nicht einheitlich. Die Wiederverwendung des Interpreters reicht allein nicht
aus, um eine Sandbox-Isolation zu gewährleisten. Siehe
[Grenzen der Durchsetzung im Skriptmodus](/de/docs/getting-started/script-mode#enforcement-limits).

Die Interpreter-Regressionstests für Callbacks und Handles befinden sich in
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Sie umfassen den eigentlichen `Engine`-Wrapper, erfasste und verschachtelte
generische Callbacks, ungültige Host-Eigentümerschaft, Callback-Fehler und
veraltete Handles. Sie begründen weder vollständige Modulkonformität noch die
Isolation nicht vertrauenswürdiger Skripte oder Parität mit nativer Einbettung.
