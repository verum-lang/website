---
sidebar_position: 33
title: script
description: "Scripting incorporato — un programma host Verum compila ed esegue script Verum a runtime, in-process, sullo stesso interprete VBC."
status: partial
status_detail: "I test di regressione dell'interprete coprono callback host catturate e generiche, identità dell'host e durata dell'handle Engine. Session, Outcome e World mantengono percorsi legacy con handle grezzi; ciò non stabilisce una sandboxing completa né la parità nativa."
locale: "it"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/it/docs/stdlib/script"
---

# `core.script` — Verum come proprio linguaggio di scripting {#core-script-verum-as-its-own-scripting-language}

Un programma host Verum può compilare ed eseguire **script** Verum a runtime,
in-process, sullo stesso interprete VBC su cui gira l'host stesso.

`Engine` compila il sorgente tramite l'hook del compilatore installato nell'host e lo esegue
in un interprete. Senza quell'hook, la valutazione del sorgente segnala
`CompilerUnavailable`; l'esecuzione di un modulo già compilato è un'operazione
separata. L'incorporamento nativo richiede una propria integrazione compilatore/runtime.

Nel codice nativo, il motore di basso livello `core.intrinsics.runtime.scripting`
segnala direttamente questo fallimento. `script_engine_eval` produce un esito per
il quale `script_outcome_is_ok` è falso e `script_engine_last_error_kind`
sul motore restituisce `4` (`ErrorKind.Unavailable`). Ogni esito fallito
rimane leggibile dopo che il motore è stato liberato. Rilascia ogni esito con
`script_outcome_free` e ogni motore con `script_engine_free`. Passare un
handle scaduto o del tipo sbagliato genera un errore a runtime.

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

## Superficie dell'API pubblica {#public-api-surface}

`core.script` riesporta sei tipi principali da `core.script.engine`:

| Tipo | Ruolo |
|---|---|
| `Engine` | Superficie host affine di compilazione ed esecuzione (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Handle affine di compilazione singola su uno o più script collegati che condividono un heap (`Session.call(fn_name)`). |
| `World` | Ambiente di valutazione affine persistente la cui tabella condivisa e il cui heap permangono tra chiamate `World.eval(source)` (`World.new`, `World.eval`). |
| `ScriptValue` | Valore sottoposto a marshaling al confine host/script: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Esito della valutazione: `Ok(ScriptValue)` oppure `Err(Text)`. |
| `ErrorKind` | Categoria di fallimento strutturata restituita da `Engine.last_error_kind()`: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

Crea un motore con risorse limitate tramite
`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` (passare `0`
lascia illimitato il singolo limite). Passa valori dell'host a uno script prima di
`eval` o `call` con `set_int`, `set_text`, `set_bool`, `set_float`,
`set_list` e `set_map`, e ispeziona l'output catturato dello script tramite
`engine.stdout()`.

## Callback dell'host {#host-callbacks}

`Engine.register(name, callback)` accetta `fn(Int) -> Int`. Una callback conserva
il proprio ambiente catturato e gli argomenti generici lessicali richiesti dal suo
corpo, incluse le closure annidate. La registrazione preserva il valore chiamabile;
non trasforma una closure in un nudo identificatore di funzione.

Una callback è legata all'interprete e al modulo host di origine. Un host
estraneo, un host scaduto o un ripristino dell'host invalida tale autorità. Gli errori delle callback
si propagano attraverso la valutazione dello script. Le operazioni del motore usano
handle di proprietà dell'interprete e un lease di esecuzione esclusivo: gli handle obsoleti
e gli accessi rientranti a un motore attivo vengono rifiutati.

## I tre handle affini {#the-three-affine-handles}

`Engine`, `Session` e `World` sono dichiarati `affine`. `Engine` è la
superficie di compilazione ed esecuzione. `Session`, ottenuta tramite `load`, `link` o
`link2`, mantiene gli script compilati e lo stato condiviso tra invocazioni `Session.call`
senza ricompilare. `World` fornisce un ambiente di valutazione condiviso
persistente attraverso chiamate `World.eval` sull'intero script.

Queste dichiarazioni non garantiscono da sole la sicurezza degli handle a runtime.
Il registro controllato degli handle copre `Engine`; le interfacce `Session`, `World` e
outcome utilizzano percorsi con handle grezzi che richiedono una validazione separata della durata.

## Confini dei valori e ambito di validazione {#value-boundaries-and-validation-scope}

Le callback dell'host vengono eseguite rispetto al proprio stato host di origine. La valutazione dello script
usa il proprio stato dell'interprete; un modello di esecuzione condiviso non implica
che ogni valore possa attraversare gli heap senza conversione.

`Engine.call_args` supporta argomenti scalari autosufficienti. Gli argomenti `Text`, `List`
e `Map` richiedono una ricostruzione lato script (oppure il passaggio tramite
i setter globali dell'host `set_text`, `set_list` e `set_map`). I valori visibili
attraverso un `World` condiviso usano un'interfaccia distinta e non stabiliscono il supporto
per argomenti posizionali compositi in `call_args`.

Anche l'applicazione delle capability dipende dal punto di ingresso. Il percorso di esecuzione outcome
del motore installa la propria policy di capability (`ScriptCaps`); le sessioni compilate
e i world annidati non ereditano uniformemente tale autorità. Riutilizzare
l'interprete non è sufficiente per stabilire l'isolamento sandbox. Vedi
[limiti di applicazione in modalità script](/it/docs/getting-started/script-mode#enforcement-limits).

I test di regressione dell'interprete per callback e handle si trovano in
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Coprono il wrapper `Engine`, le callback catturate e generiche annidate, la proprietà host non valida,
i fallimenti delle callback e gli handle obsoleti. Non stabiliscono la piena
conformità del modulo, l'isolamento di script non attendibili o la parità con l'incorporamento
nativo.

## Script autonomi e helper di shell {#standalone-scripts-and-shell-helpers}

`core.script` incorpora l'esecuzione di script all'interno di un programma host Verum in esecuzione.
Per gli script autonomi da riga di comando — file `.vr` senza boilerplate avviati
con uno shebang `#!/usr/bin/env verum` o frontmatter TOML `// /// script`,
eseguiti nell'interprete di Livello 0 o nell'AOT di Livello 1 con caching indirizzata per contenuto
`ScriptCache` (`~/.verum/script-cache/` e `~/.verum/script-aot-cache/`)
— vedi [Modalità script](/it/docs/getting-started/script-mode).

Per gli argomenti di processo, gli helper di uscita e il bootstrap dei permessi dal frontmatter
negli script di shell (`args`, `arg`, `args_count`, `exit`, `exit_success`,
`exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main`), usa
`core.shell.script` — documentato in [core.shell](/it/docs/stdlib/shell).
