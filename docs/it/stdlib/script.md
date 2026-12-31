---
sidebar_position: 33
title: script
description: Scripting incorporato — un programma host Verum compila ed esegue script Verum a runtime, in-process, sullo stesso interprete VBC, con marshaling tipizzato dei valori, callback host, sessioni compilate una sola volta e mondi condivisi.
status: partial
status_detail: "I test di conformità dell'interprete in core-tests/script/engine coprono Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval e la classificazione di ErrorKind, insieme alle regressioni per callback host catturate e generiche, identità dell'host e durata dell'handle Engine; il sandboxing completo e la parità AOT nativa restano tracciati separatamente."
locale: "it"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/it/docs/stdlib/script"
---

# `core.script` — Verum come proprio linguaggio di scripting {#core-script-verum-as-its-own-scripting-language}

**Livello:** Anello 4 (`language-services`) · **Mount:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` consente a un programma host Verum di compilare ed eseguire
dinamicamente script Verum a runtime, in-process, sullo stesso interprete VBC
su cui gira l'host — senza alcuna VM secondaria. Gli scalari (`Nil`, `Bool`,
`Int`, `Float`), `Text`, `List` e `Map` vengono sottoposti a marshaling
ricorsivo fino a profondità di annidamento arbitrarie attraverso il confine
host/script.

Scegli `core.script` quando integri plugin forniti dall'utente, motori di
regole o script di gioco/workflow all'interno di un processo host Verum. Per
script `.vr` autonomi da riga di comando eseguiti direttamente dalla shell, si
vedano [Modalità script](/it/docs/getting-started/script-mode) e
[`core.shell.script`](/it/docs/stdlib/shell#script).

## Scegliere un'API di scripting {#choosing-a-scripting-api}

| Esigenza | Usa | Superficie principale |
| --- | --- | --- |
| Valutazione dinamica one-shot con variabili globali e callback host | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Valutazione vincolata alle risorse con limiti di memoria, carburante e tempo reale | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Compilare una sola volta (modulo singolo o multi-modulo) e invocare ripetutamente su un unico heap condiviso | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| REPL o notebook stateful che mantiene variabili globali condivise e heap tra esecuzioni di interi script | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Script CLI `.vr` autonomi eseguiti direttamente dalla shell (senza incorporamento nell'host) | [Modalità script](/it/docs/getting-started/script-mode), [`core.shell.script`](/it/docs/stdlib/shell#script) | Runner shebang/frontmatter, `args`, `arg`, `bootstrap`, `script_main` |

## Avvio rapido {#quick-start}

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

## Superficie dell'API pubblica (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` riesporta sei tipi principali da `core.script.engine`:

| Tipo | Ruolo |
| --- | --- |
| `Engine` | Superficie host `affine` compila-ed-esegui (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; liberato su `Drop`) |
| `Session` | Handle `affine` compilato una sola volta su uno o più script collegati che condividono un unico heap (`call(fn_name)`; liberato su `Drop`) |
| `World` | Ambiente di valutazione persistente `affine` la cui tabella condivisa e il cui heap permangono tra valutazioni di interi script (`new`, `eval(source)`; liberato su `Drop`) |
| `ScriptValue` | Valore sottoposto a marshaling al confine: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Esito della valutazione: `Ok(ScriptValue)` oppure `Err(Text)` |
| `ErrorKind` | Categoria di fallimento restituita da `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine`, `Session` e `World` a confronto {#engine-vs-session-vs-world}

| Handle | Modello di compilazione | Durata dello stato e dell'heap | Globali / callback host | Ideale per |
|---|---|---|---|---|
| `Engine` | Compila a ogni `eval` / `call` / `call_args` | Nuovo heap per ogni chiamata; limiti impostati tramite `Engine.sandboxed(...)` | Supporta variabili globali `set_*` e callback `register` | Valutazione di regole one-shot, snippet non fidati e creazione di handle `Session` |
| `Session` | Compila una sola volta tramite `Engine.load` / `link` / `link2`, invoca molte volte con `call(fn_name)` | Heap condiviso tra tutte le invocazioni `call` nella sessione | Eredita variabili globali e callback del motore al momento della creazione | Plugin in hot-loop, script multi-modulo e invocazioni ripetute di callback |
| `World` | Compila dinamicamente ogni `eval(source)` rispetto a un mondo esistente | Heap persistente e tabella condivisa mantenuti tra valutazioni di interi script | Stato di valutazione persistente autonomo | REPL interattivi, notebook con stato e workspace di script incrementali |

### Metodi di `Engine`, `Session` e `World` {#engine-session-and-world-methods}

| Ricevitore | Metodo | Firma | Comportamento |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Crea un motore con limiti predefiniti (permissivi) |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Crea un motore con limiti alle risorse (`0` lascia illimitato il singolo limite) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Imposta un valore globale host `Int` leggibile tramite `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Imposta un valore globale host `Text` leggibile tramite `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Imposta un valore globale host `Bool` leggibile tramite `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Imposta un valore globale host `Float` leggibile tramite `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Sottopone a marshaling un valore globale `List` leggibile tramite `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Sottopone a marshaling un valore globale `Map` leggibile tramite `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Registra una callback host invocabile tramite `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compila ed esegue `main` in `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Compila `source` e invoca il punto di ingresso denominato `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Compila `source` e invoca `fn_name` con argomenti scalari posizionali |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Compila uno script una sola volta in una `Session` riutilizzabile |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Collega due script in una singola `Session` a heap condiviso |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Collega una lista di script in una singola `Session` a heap condiviso |
| `Engine` | `stdout` | `fn(&self) -> Text` | Standard output catturato dalla più recente `eval` o `call` del motore |
| `Engine` | `last_error` | `fn(&self) -> Text` | Diagnostica di compilazione/collegamento dal più recente `link` / `link2` fallito |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Categoria strutturata del più recente fallimento del motore |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Invoca `fn_name` senza ricompilare, condividendo lo stato tra le chiamate |
| `World` | `new` | `fn() -> World` | Crea un mondo di valutazione persistente vuoto |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compila ed esegue `main` rispetto all'heap persistente e alla tabella condivisa del mondo |

## Esempi svolti {#worked-examples}

### Esecuzione in sandbox e ispezione strutturata degli errori {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Limita la memoria a 4 MiB, il carburante a 50_000 istruzioni e il tempo reale a 250 ms.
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

### Passaggio di variabili globali host tipizzate e cattura di `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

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

### Registrazione di callback host (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` accetta `fn(Int) -> Int`. Le closure
registrate conservano il proprio ambiente catturato e gli argomenti generici
lessicali (comprese le closure annidate); la registrazione preserva il valore
chiamabile anziché appiattirlo in un nudo identificatore di funzione.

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

Una callback è legata al proprio interprete host e modulo di origine. Un host
estraneo, un host scaduto o un reset dell'host invalida tale autorità, e i
fallimenti della callback si propagano indietro attraverso la valutazione dello
script. Le operazioni del motore usano handle verificati di proprietà
dell'interprete con un lease di esecuzione esclusivo: gli handle obsoleti e
l'accesso rientrante a un motore attivo vengono rifiutati.

### Chiamata di funzioni denominate (`call` e `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Passa dati tramite variabili globali host + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Passa argomenti scalari posizionali tramite call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Sessioni compilate una sola volta e multi-script (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` e `call_args` compilano il sorgente a ogni chiamata. Usa
`load`, `link2` o `link` per compilare una sola volta in una `Session` le cui
funzioni condividono un unico heap attraverso le invocazioni di `Session.call`.
Se il collegamento fallisce, ispeziona `engine.last_error()` ed
`engine.last_error_kind()` per la diagnostica di compilazione/collegamento.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Singolo script compilato una sola volta:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Due script collegati in una singola sessione condivisa:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Lista arbitraria di script plugin:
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

### Ambienti persistenti multi-valutazione (`World.new` e `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` preserva una tabella chiave/valore condivisa e un heap attraverso
chiamate `World.eval` separate. Uno script scrive valori tramite `script_set_int`
/ `script_set_text` (oppure `script_set_bool`, `script_set_float`,
`script_set_list`, `script_set_map`), e gli script successivi li rileggono
tramite `script_global_*`:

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

## Intrinsic host lato script (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Gli script eseguiti all'interno di un `Engine` o di un `World` comunicano con
l'host o il mondo condiviso tramite gli intrinsic lato script dichiarati in
`core.intrinsics.runtime.scripting`:

| Intrinsic | Firma | Comportamento |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Tag di tipo dinamico di una variabile globale host/condivisa (`0` Nil/assente, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` altro) |
| `script_global_int` | `fn(name: Text) -> Int` | Legge una variabile globale `Int` (`0` se assente o di tipo errato) |
| `script_global_text` | `fn(name: Text) -> Text` | Legge una variabile globale `Text` (`""` se assente) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Legge una variabile globale `Bool` (`false` se assente o di tipo errato) |
| `script_global_float` | `fn(name: Text) -> Float` | Legge una variabile globale `Float` (`0.0` se assente o di tipo errato) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Ricostruisce una `List<T>` dell'host/mondo sull'heap dello script |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Ricostruisce una `Map<K, V>` dell'host/mondo sull'heap dello script |
| `script_set_int` | `fn(name: Text, value: Int)` | Scrive un `Int` nella tabella globale condivisa |
| `script_set_text` | `fn(name: Text, value: Text)` | Scrive un `Text` nella tabella globale condivisa |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Scrive un `Bool` nella tabella globale condivisa |
| `script_set_float` | `fn(name: Text, value: Float)` | Scrive un `Float` nella tabella globale condivisa |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Condivide una `List<T>` nella tabella globale condivisa |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Condivide una `Map<K, V>` nella tabella globale condivisa |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Invoca una callback `fn(Int) -> Int` registrata dall'host (`0` se non registrata) |

## Hook del compilatore, comportamento nativo e confini dei valori {#compiler-hook-native-behavior-and-value-boundaries}

### Requisito dell'hook del compilatore {#compiler-hook-requirement}

`Engine` compila le stringhe sorgente tramite l'hook del compilatore installato
nell'host (presente nella CLI di Verum, nel REPL e in qualsiasi host che
colleghi `verum_compiler`) e le esegue nell'interprete VBC. Senza tale hook, la
valutazione del sorgente fallisce con `ErrorKind.Unavailable`.

Negli eseguibili nativi ridotti che usano direttamente la superficie di basso
livello `core.intrinsics.runtime.scripting`, `script_engine_eval` restituisce
un esito per il quale `script_outcome_is_ok` è `false` e
`script_engine_last_error_kind` restituisce `4` (`ErrorKind.Unavailable`). Gli
esiti falliti restano leggibili dopo che il motore è stato liberato; rilascia
ciascun esito con `script_outcome_free` e ciascun motore con
`script_engine_free`. Passare un handle scaduto o il tipo di handle errato
genera un errore a runtime.

### Handle affini e ambito di validazione {#affine-handles-and-validation-scope}

`Engine`, `Session` e `World` sono dichiarati `affine` in modo che ciascuno
possieda univocamente il proprio handle nativo e lo liberi deterministicamente su
`Drop`. Il registro degli handle verificati copre attualmente `Engine`;
`Session`, `World` e gli handle grezzi degli esiti mantengono percorsi con
puntatori grezzi che richiedono una gestione disciplinata del ciclo di vita.

### Marshaling dei valori e limiti delle capability {#value-marshaling-and-capability-limits}

- Le callback host vengono eseguite sullo stato dell'interprete host di origine,
  mentre la valutazione dello script viene eseguita nel proprio stato di
  interprete; i valori che attraversano il confine vengono sottoposti a
  marshaling anziché condividere puntatori grezzi tra interpreti non correlati.
- `Engine.call_args` supporta argomenti scalari autonomi. Passa valori `Text`,
  `List` e `Map` tramite `set_text`, `set_list` e `set_map` (e leggili lato
  script con `script_global_*`).
- L'applicazione delle capability dipende dal punto di ingresso: il percorso di
  esecuzione degli esiti del motore installa la propria politica di capability
  (`ScriptCaps`), mentre le sessioni compilate e i mondi annidati non
  ereditano uniformemente tale autorità. Riutilizzare l'interprete non
  stabilisce di per sé l'isolamento sandbox per codice non fidato — si veda
  [limiti di applicazione dello script](/it/docs/getting-started/script-mode#enforcement-limits).
- I test di regressione dell'interprete in
  [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)
  coprono il wrapper `Engine`, callback generiche catturate e annidate,
  controlli di identità dell'host, fallimenti delle callback e handle obsoleti.
  Non stabiliscono la conformità completa del modulo, l'isolamento di script
  non fidati né la parità nativa.

## Vedi anche {#see-also}

- [Modalità script](/it/docs/getting-started/script-mode) — script `.vr` autonomi con shebang, frontmatter `// /// script` e caching indirizzato per contenuto.
- [`core.shell.script`](/it/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap` e `script_main` per script di shell da riga di comando.
- [`core.cog`](/it/docs/stdlib/cog) — ispezione degli archivi `.vbca` e manifest dei cog.
