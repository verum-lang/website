---
sidebar_position: 33
title: script
description: "Eingebettetes Scripting — ein Host-Verum-Programm kompiliert und führt Verum-Skripte zur Laufzeit im selben Prozess auf demselben VBC-Interpreter (Verum Bytecode) mit typisiertem Wert-Marshaling, Host-Callbacks, Einmal-Kompilierungs-Sessions und geteilten Welten aus."
status: partial
status_detail: "Interpreter-Konformitätstests in core-tests/script/engine decken Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval und die ErrorKind-Klassifikation ab, ergänzt durch Regressionstests für erfasste und generische Host-Callbacks, Host-Identität sowie die Lebensdauer von Engine-Handles; vollständiges Sandboxing und native AOT-Parität werden weiterhin separat verfolgt."
locale: "de"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/de/docs/stdlib/script"
---

# `core.script` — Verum als eigene Skriptsprache {#core-script-verum-as-its-own-scripting-language}

**Schicht:** Ring 4 (`language-services`) · **Mount:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

Mit `core.script` kann ein Host-Verum-Programm Verum-Skripte zur Laufzeit
dynamisch im selben Prozess auf demselben VBC-Interpreter (Verum Bytecode)
kompilieren und ausführen, auf dem auch der Host läuft — ohne sekundäre
VM-Laufzeit. Skalare (`Nil`, `Bool`, `Int`, `Float`), `Text`, `List` und `Map`
werden über die Host-/Skriptgrenze hinweg rekursiv bis zu beliebiger
Verschachtelungstiefe gemarshalt.

Wählen Sie `core.script`, wenn Sie benutzerbereitgestellte Plugins,
Regel-Engines oder Spiel-/Workflow-Skripte in einen Verum-Hostprozess
einbetten möchten. Für eigenständige Kommandozeilen-`.vr`-Skripte direkt aus
der Shell siehe [Skript-Modus](/de/docs/getting-started/script-mode) und
[`core.shell.script`](/de/docs/stdlib/shell#script).

## Eine Scripting-API wählen {#choosing-a-scripting-api}

| Bedarf | Verwenden | Primäre Oberfläche |
| --- | --- | --- |
| Einmalige dynamische Auswertung mit Host-Globals und Callbacks | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Ressourcenbegrenzte Auswertung mit Speicher-, Fuel- und Echtzeit-Obergrenzen | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Einmal kompilieren (Einzel- oder Multi-Modul) und wiederholt auf einem gemeinsamen Heap aufrufen | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| Zustandsbehaftete REPL oder Notebook mit geteilten Globals und gemeinsamem Heap über ganze Skriptläufe hinweg | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Eigenständige CLI-`.vr`-Skripte direkt aus der Shell (ohne Host-Einbettung) | [Skript-Modus](/de/docs/getting-started/script-mode), [`core.shell.script`](/de/docs/stdlib/shell#script) | Shebang-/Frontmatter-Runner, `args`, `arg`, `bootstrap`, `script_main` |

## Schnellstart {#quick-start}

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

## Öffentliche API-Oberfläche (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` re-exportiert sechs primäre Typen aus `core.script.engine`:

| Typ | Rolle |
| --- | --- |
| `Engine` | `affine` Kompilier-und-Ausführungs-Hostoberfläche (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; bei `Drop` freigegeben) |
| `Session` | `affine` Einmal-Kompilierungs-Handle über ein oder mehrere verknüpfte Skripte mit gemeinsamem Heap (`call(fn_name)`; bei `Drop` freigegeben) |
| `World` | `affine` persistente Auswertungsumgebung, deren geteilte Tabelle und Heap über ganze Skriptauswertungen hinweg bestehen bleiben (`new`, `eval(source)`; bei `Drop` freigegeben) |
| `ScriptValue` | Gemarshalter Grenzwert: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Auswertungsergebnis: `Ok(ScriptValue)` oder `Err(Text)` |
| `ErrorKind` | Fehlerkategorie von `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` vs. `Session` vs. `World` {#engine-vs-session-vs-world}

| Handle | Kompilierungsmodell | Zustands- & Heap-Lebensdauer | Host-Globals / Callbacks | Ideal für |
|---|---|---|---|---|
| `Engine` | Kompiliert bei jedem `eval` / `call` / `call_args` | Frischer Heap pro Aufruf; Limits über `Engine.sandboxed(...)` | Unterstützt `set_*`-Globals und `register`-Callbacks | Einmalige Regelauswertung, nicht vertrauenswürdige Snippets und das Erstellen von `Session`-Handles |
| `Session` | Einmal kompilieren über `Engine.load` / `link` / `link2`, oft aufrufen mit `call(fn_name)` | Geteilter Heap über alle `call`-Aufrufe in der Session | Erbt Engine-Globals & Callbacks vom Erstellungszeitpunkt | Hot-Loop-Plugins, Multi-Modul-Skripte und wiederholte Callback-Aufrufe |
| `World` | Kompiliert jedes `eval(source)` dynamisch gegen eine bestehende Welt | Persistenter Heap und geteilte Tabelle über ganze Skriptauswertungen hinweg | Eigenständiger persistenter Auswertungszustand | Interaktive REPLs, zustandsbehaftete Notebooks und inkrementelle Skript-Workspaces |

### Methoden von `Engine`, `Session` und `World` {#engine-session-and-world-methods}

| Empfänger | Methode | Signatur | Verhalten |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Erstellt eine Engine mit Standardlimits (permissiv) |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Erstellt eine ressourcenbegrenzte Engine (`0` lässt ein einzelnes Limit unbegrenzt) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Setzt ein `Int`-Host-Global, lesbar über `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Setzt ein `Text`-Host-Global, lesbar über `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Setzt ein `Bool`-Host-Global, lesbar über `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Setzt ein `Float`-Host-Global, lesbar über `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Marshalt ein `List`-Global, lesbar über `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Marshalt ein `Map`-Global, lesbar über `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Registriert einen Host-Callback, aufrufbar über `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Kompiliert und führt `main` in `source` aus |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Kompiliert `source` und ruft den benannten Einstiegspunkt `fn_name` auf |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Kompiliert `source` und ruft `fn_name` mit positionellen skalaren Argumenten auf |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Kompiliert ein Skript einmalig in eine wiederverwendbare `Session` |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Verknüpft zwei Skripte in eine einzelne `Session` mit gemeinsamem Heap |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Verknüpft eine Liste von Skripten in eine einzelne `Session` mit gemeinsamem Heap |
| `Engine` | `stdout` | `fn(&self) -> Text` | Erfasste Standardausgabe des letzten `eval` oder `call` der Engine |
| `Engine` | `last_error` | `fn(&self) -> Text` | Kompilier-/Link-Diagnose des letzten fehlgeschlagenen `link` / `link2` |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Strukturierte Kategorie des letzten Fehlers der Engine |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Ruft `fn_name` ohne Neukompilierung auf und teilt Zustand über Aufrufe hinweg |
| `World` | `new` | `fn() -> World` | Erstellt eine leere persistente Auswertungswelt |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Kompiliert und führt `main` gegen den persistenten Heap und die geteilte Tabelle der Welt aus |

## Ausgearbeitete Beispiele {#worked-examples}

### Isolierte Ausführung und strukturierte Fehlerprüfung {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Speicher auf 4 MiB, Fuel auf 50_000 Instruktionen, Echtzeit auf 250 ms begrenzen.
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

### Typisierte Host-Globals übergeben und `stdout()` erfassen {#passing-typed-host-globals-and-capturing-stdout}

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

### Host-Callbacks registrieren (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` akzeptiert `fn(Int) -> Int`. Registrierte
Closures behalten ihre erfasste Umgebung sowie lexikalische generische Argumente
(einschließlich verschachtelter Closures); die Registrierung bewahrt den
aufrufbaren Wert, statt ihn auf einen bloßen Funktionsbezeichner zu reduzieren.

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

Ein Callback ist an seinen ursprünglichen Host-Interpreter und sein Modul
gebunden. Ein fremder Host, ein abgelaufener Host oder ein Host-Reset macht
diese Berechtigung ungültig, und Callback-Fehler werden über die
Skriptauswertung zurückpropagiert. Engine-Operationen verwenden geprüfte
interpreter-eigene Handles mit exklusiver Ausführungsleihe: veraltete Handles
und wiedereintretender Zugriff auf eine aktive Engine werden abgewiesen.

### Benannte Funktionen aufrufen (`call` und `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Daten über Host-Globals + call() übergeben.
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Positionelle skalare Argumente über call_args() übergeben.
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Einmal-Kompilierung und Multi-Skript-Sessions (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` und `call_args` kompilieren den Quelltext bei jedem
Aufruf neu. Verwenden Sie `load`, `link2` oder `link`, um einmalig in eine
`Session` zu kompilieren, deren Funktionen sich über `Session.call`-Aufrufe
hinweg einen gemeinsamen Heap teilen. Schlägt das Linken fehl, inspizieren Sie
`engine.last_error()` und `engine.last_error_kind()` für die Kompilier-/Link-Diagnose.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Einzelnes Skript einmalig kompilieren:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Zwei Skripte in eine gemeinsame Session linken:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Beliebige Liste von Plugin-Skripten:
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

### Persistente Multi-Eval-Umgebungen (`World.new` und `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` bewahrt eine geteilte Schlüssel-Wert-Tabelle sowie einen Heap über
getrennte `World.eval`-Aufrufe hinweg. Ein Skript schreibt Werte über
`script_set_int` / `script_set_text` (oder `script_set_bool`, `script_set_float`,
`script_set_list`, `script_set_map`), und nachfolgende Skripte lesen sie über
`script_global_*` zurück:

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

## Skriptseitige Host-Intrinsics (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Skripte, die innerhalb einer `Engine` oder `World` laufen, kommunizieren mit
dem Host oder der geteilten Welt über die in `core.intrinsics.runtime.scripting`
deklarierten skriptseitigen Intrinsics:

| Intrinsic | Signatur | Verhalten |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Dynamischer Art-Tag eines Host-/geteilten Globals (`0` Nil/fehlend, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` Sonstiges) |
| `script_global_int` | `fn(name: Text) -> Int` | Liest ein `Int`-Global (`0`, falls fehlend oder falscher Typ) |
| `script_global_text` | `fn(name: Text) -> Text` | Liest ein `Text`-Global (`""`, falls fehlend) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Liest ein `Bool`-Global (`false`, falls fehlend oder falscher Typ) |
| `script_global_float` | `fn(name: Text) -> Float` | Liest ein `Float`-Global (`0.0`, falls fehlend oder falscher Typ) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Rekonstruiert eine Host-/Welt-`List<T>` auf dem Skript-Heap |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Rekonstruiert eine Host-/Welt-`Map<K, V>` auf dem Skript-Heap |
| `script_set_int` | `fn(name: Text, value: Int)` | Schreibt ein `Int` in die geteilte Global-Tabelle |
| `script_set_text` | `fn(name: Text, value: Text)` | Schreibt einen `Text` in die geteilte Global-Tabelle |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Schreibt ein `Bool` in die geteilte Global-Tabelle |
| `script_set_float` | `fn(name: Text, value: Float)` | Schreibt ein `Float` in die geteilte Global-Tabelle |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Teilt eine `List<T>` über die geteilte Global-Tabelle |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Teilt eine `Map<K, V>` über die geteilte Global-Tabelle |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Ruft einen host-registrierten `fn(Int) -> Int`-Callback auf (`0`, falls nicht registriert) |

## Compiler-Hook, natives Verhalten und Wertgrenzen {#compiler-hook-native-behavior-and-value-boundaries}

### Anforderung an den Compiler-Hook {#compiler-hook-requirement}

`Engine` kompiliert Quelltext-Strings über den installierten Compiler-Hook des
Hosts (vorhanden in der Verum-CLI, im REPL und in jedem Host, der
`verum_compiler` linkt) und führt sie im VBC-Interpreter aus. Ohne diesen Hook
schlägt die Quelltextauswertung mit `ErrorKind.Unavailable` fehl.

In gestrippten nativen ausführbaren Dateien, die direkt die Low-Level-Oberfläche
`core.intrinsics.runtime.scripting` verwenden, liefert `script_engine_eval` ein
Outcome, bei dem `script_outcome_is_ok` `false` ist und
`script_engine_last_error_kind` `4` (`ErrorKind.Unavailable`) zurückgibt.
Fehlgeschlagene Outcomes bleiben nach dem Freigeben der Engine lesbar; geben
Sie jedes Outcome mit `script_outcome_free` und jede Engine mit
`script_engine_free` frei. Die Übergabe eines abgelaufenen Handles oder einer
falschen Handle-Art löst einen Laufzeitfehler aus.

### Affine Handles und Validierungsumfang {#affine-handles-and-validation-scope}

`Engine`, `Session` und `World` sind als `affine` deklariert, sodass jedes
Handle sein natives Handle eindeutig besitzt und beim `Drop` deterministisch
freigibt. Die geprüfte Handle-Registry deckt derzeit `Engine` ab; `Session`,
`World` und rohe Outcome-Handles behalten Rohzeigerpfade bei, die eine
disziplinierte Lebensdauerhandhabung erfordern.

### Wert-Marshaling und Fähigkeitsgrenzen {#value-marshaling-and-capability-limits}

- Host-Callbacks laufen gegen den Zustand ihres ursprünglichen Host-Interpreters,
  während die Skriptauswertung in ihrem eigenen Interpreterzustand läuft; Werte,
  die die Grenze überschreiten, werden gemarshalt, statt rohe Zeiger zwischen
  unabhängigen Interpretern zu teilen.
- `Engine.call_args` unterstützt in sich geschlossene skalare Argumente. Übergeben
  Sie `Text`-, `List`- und `Map`-Werte über `set_text`, `set_list` und
  `set_map` (und lesen Sie sie auf Skriptseite mit `script_global_*`).
- Die Durchsetzung von Capabilities hängt vom Einstiegspunkt ab: Der
  Outcome-Ausführungspfad der Engine installiert seine Fähigkeitsrichtlinie
  (`ScriptCaps`), wohingegen kompilierte Sessions und verschachtelte Welten
  diese Autorität nicht einheitlich erben. Die Wiederverwendung des Interpreters
  allein begründet noch keine Sandbox-Isolation für nicht vertrauenswürdigen
  Code — siehe [Durchsetzungsgrenzen von Skripten](/de/docs/getting-started/script-mode#enforcement-limits).
- Interpreter-Regressionstests in
  [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)
  decken den `Engine`-Wrapper, erfasste und verschachtelte generische Callbacks,
  Host-Identitätsprüfungen, Callback-Fehler sowie veraltete Handles ab. Sie
  belegen weder vollständige Modulkonformität noch Isolation nicht
  vertrauenswürdiger Skripte oder native Parität.

## Siehe auch {#see-also}

- [Skript-Modus](/de/docs/getting-started/script-mode) — eigenständige `.vr`-Skripte mit Shebangs, `// /// script`-Frontmatter und inhaltsadressiertem Caching.
- [`core.shell.script`](/de/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap` und `script_main` für Kommandozeilen-Shell-Skripte.
- [`core.cog`](/de/docs/stdlib/cog) — Inspektion von `.vbca`-Archiven und Cog-Manifesten.
