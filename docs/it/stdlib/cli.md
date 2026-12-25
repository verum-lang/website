---
sidebar_position: 30
title: "core.cli — framework CLI dichiarativo"
description: "Costruisci strumenti a riga di comando alla maniera di Verum: protocolli per argomenti tipizzati (FromArg / ValueEnum), builder fluido AppBuilder.new, parser basato su combinatori, diagnostica did-you-mean, codici di uscita allineati a sysexits e sintassi dichiarativa @command."
status: regression-only
slug: "/it/docs/stdlib/cli"
locale: "it"
canonicalId: "stdlib/cli"
canonicalSha256: "73af86bb4a117376"
---

# `core.cli` — framework CLI dichiarativo {#core-cli-declarative-cli-framework}

`core.cli` è il toolkit di prima classe di Verum per costruire strumenti a
riga di comando. Tratta la CLI come una superficie tipizzata — ogni flag,
argomento e sottocomando è una specifica dichiarativa che il runtime risolve
in un valore analizzato con diagnostica strutturata — lasciando il parsing
ad hoc in stile Rust basato su `args.next()` nell'angolo dei test del
compilatore cui appartiene.

> **Punto d'ingresso in una riga.** `mount core.cli.*;` importa tutto ciò
> di cui uno script ha bisogno: tipi, builder, runtime, modello di errori,
> renderizzatore della guida. Nessun secondo cog, nessuna danza di macro procedurali.

## 1. Il modello mentale {#1-the-mental-model}

Un programma CLI è un albero di comandi. Ciascun comando trasporta:

- **Flag** — opzioni lunghe (`--verbose`) e / o corte (`-v`)
  che possono accettare valori (`--output FILE`).
- **Argomenti posizionali** — obbligatori o facoltativi, con una
  **arietà** opzionale (singolo, ripetuto, tutti i rimanenti).
- **Sottocomandi** — comandi figli in cui il parser scende ricorsivamente.
- **Un handler** — una funzione Verum che riceve il record degli
  argomenti analizzati e un contesto, e restituisce un `ExitCode`.

Tutto il resto (testo di aiuto, completamenti, pagine man, descrizione in
schema JSON, modalità dry-run) viene derivato dal runtime a partire da
questa specifica.

### Leggere gli argomenti in `main` {#read-arguments-in-main}

Nell'interprete e negli eseguibili nativi macOS, `fn main()` può leggere
`core.base.env.args()`. Il suo primo elemento è il nome del programma.

Su entrambi, `fn main(args: List<Text>) -> Int` riceve una lista posseduta
degli argomenti utente in ordine. Il primo argomento utente è `args[0]`. Non
passare alcun argomento produce una lista vuota. Una stringa vuota conta comunque
come un argomento. L'intero restituito imposta il codice di uscita.

Un eseguibile nativo macOS rifiuta sequenze UTF-8 non valide prima di chiamare
questo punto di ingresso. Le build native Windows rifiutano questa firma perché
il codice di avvio non può fornire la lista degli argomenti. Usa `fn main()` per
tale target.

### Verificare un albero di comandi {#verify-a-command-tree}

`core.cli.verify.verify(&command)` controlla la radice e ciascun sottocomando
nell'ordine di dichiarazione. `VerificationReport.is_clean()` indica se ha
trovato un errore. `to_text()` include il percorso completo del comando, ad esempio
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` visita lo stesso
albero. `Property.RequiredReachable` verifica se ciascun flag obbligatorio può
partecipare a un'invocazione valida.

La diagnostica per un flag lungo duplicato include il percorso del comando e il
nome del flag ripetuto. Su macOS, l'esecuzione nativa di un client di verifica
annidato può arrestarsi prima di restituire un report.

### Interrogare un vincolo booleano {#query-a-boolean-constraint}

Una `BoolFormula` possiede i propri operandi. Usa `iff` per l'equivalenza e
`imply_` per l'implicazione. Il valutatore prende in prestito una formula, così
puoi porre più domande sullo stesso albero. Sotto un assegnamento parziale,
`evaluate` restituisce `EvalResult.Unknown` quando uno dei due lati di
un'equivalenza rimane indeterminato.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` restituisce un assegnamento soddisfacente quando ne esiste
uno. `is_valid(&formula)` cerca un controesempio e restituisce true quando ogni
assegnamento soddisfa il vincolo.

## 2. API dichiarativa — `@command` derive {#2-declarative-api-command-derive-phase-1}

:::caution{title="Sintassi dichiarativa"}
Il compilatore non genera un parser di comandi a partire da `@command`.
L'esempio seguente illustra la sintassi. Un handler che accetta un record
`Args` personalizzato non può fungere da punto di ingresso del programma.

La dichiarazione in `core/cli/derive_example.vr` usa `=` per gli argomenti
degli attributi e un handler nominato che accetta `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Chi salutare.
    @arg(positional, required) name: Text,

    /// Ripeti il saluto N volte.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Ometti il ritorno a capo finale.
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

L'attributo `@command` illustra il design della superficie dichiarativa, che
rispecchia una catena `AppBuilder` che produce una `CommandSpec` e un'app `App`
per `core.cli.runtime`.

## 3. API builder — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Quando hai bisogno del pieno controllo — generazione programmatica della specifica,
registrazione dinamica di sottocomandi, logica di completamento personalizzata —
costruisci l'albero dei comandi direttamente con `AppBuilder`:

Il builder è `AppBuilder`, e accetta insieme il nome E la descrizione su una riga —
non esiste alcun passaggio `.about(…)`. La natura a valore o interruttore di un
flag è scelta dal suo COSTRUTTORE (`FlagSpec.value` vs `FlagSpec.switch`), non da
un builder `.takes_value()`, e ogni costruttore di specifica accetta il testo di
aiuto come secondo argomento.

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

`AppBuilder.build()` restituisce una **`CommandSpec`** — la descrizione del
comando — e `App.from_spec` la trasforma nell'`App` eseguibile.
`App` non è generico: è `{ spec, registry, style }`, e gli handler vengono
collegati tramite `.register(name, handler)`.

I builder per singoli argomenti sono `ArgBuilder` e `FlagBuilder`; ciascuno termina
in `.build()` e restituisce la specifica corrispondente. Usa direttamente i
costruttori `ArgSpec` / `FlagSpec` quando non servono passaggi aggiuntivi:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

Un'`App` può essere invocata in diversi modi:

```verum
// Standard: analizza argv da `env`, effettua il dispatch ed esce dal processo.
// `run_or_exit` restituisce `!` — non ritorna. Internamente
// legge `env.args()`, chiama `try_run` e passa `code.code()` a
// `env.exit`.
app.run_or_exit();

// Modalità test: analizza un vettore argv sintetico e restituisce il codice
// di uscita anziché terminare. Usato in `@test` e negli harness golden-test.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Esportazione schema JSON: una specifica si serializza in uno schema stabile per
// editor / shell / motori di completamento. È una funzione autonoma sulla
// SPEC, non un metodo sull'app —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Un flag lungo che accetta un valore riconosce sia `--mode value` sia `--mode=value`.
Solo il primo segno di uguale separa il nome dal valore. Per esempio,
`--mode=λ=x` fornisce `λ=x`, e `--mode=` fornisce un valore vuoto.
Il parser dei comandi e il combinatore di flag applicano la stessa regola.

Un combinatore di parser legge una slice condivisa di token argv. Chiama
`parser.parse(tokens, at)` con posizione 0 per la lista passata a
`main(args: List<Text>)` o posizione 1 per saltare il nome del programma in
`env.args()`. Il risultato è un `core.cli.parser.ParseStep<A>` con tre varianti.

| Risultato | Significato |
| --- | --- |
| `Matched { value, next }` | Il parser ha prodotto un valore. Continua a `next`, che può essere uguale alla lunghezza della slice. Un valore può prendere in prestito dall'input. |
| `Mismatch(error)` | Il parser ha declinato l'input alla posizione iniziale. Un altro parser può tentare quella posizione. |
| `Failed(error)` | Il parser segnala un errore impegnato, ad esempio un flag lungo corrispondente privo del proprio valore. |

Per esempio, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
raccoglie valori consecutivi di `--mode` e si ferma al primo token diverso.
Ogni ripetizione riuscita deve avanzare entro la slice. Una posizione non valida
o una corrispondenza che non compie progressi produce `Failed`.

Usa `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
per leggere al più un'occorrenza. Quando il flag è assente, il risultato
contiene `Maybe.None` e la posizione originale. Un flag presente privo di valore
segnala il proprio errore attraverso entrambi i combinatori.

## 4. Il modello degli errori {#4-the-error-model}

`App.try_run` restituisce un `ParseError` quando l'analisi degli argomenti fallisce.
Usa `message()` per prendere in prestito il riepilogo e `diagnostics()` per
prendere in prestito la slice ordinata di suggerimenti. Ciascun suggerimento sa
renderizzarsi con `to_text()`. Il tipo di errore determina lo stato di uscita
attraverso `exit_code()`. Per esempio, un flag sconosciuto mappa su
`ExitCode.Usage`, il cui codice numerico è 2.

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

## 5. Moduli a livelli {#5-layered-modules}

Quando vuoi importare soltanto ciò che ti serve, il framework espone
ciascun componente come sottomodulo di `core.cli`:

| Modulo | Scopo |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | protocolli `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | parser di argv basato su combinatori (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | renderizzatore di guida adattivo (usa `core.term.style`) |
| `core.cli.builder`      | catena fluida `AppBuilder.new(…)` |
| `core.cli.runtime`      | runtime `App` + dispatcher `HandlerContext` |
| `core.cli.derive`       | supporto ai metadati di `@command` derive |
| `core.cli.completion`   | generazione di script di completamento per shell (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | renderizzatore in formato `man(1)` |
| `core.cli.config`       | risoluzione di file di configurazione in stile XDG |
| `core.cli.frontmatter`  | parser di blocchi di metadati sottoinsieme TOML `//! ---` per CLI di libreria |
| `core.cli.permissions`  | controlli di comando a grana grossa `Permission` / `PermissionPolicy` |
| `core.cli.repl`         | host REPL interattivo |
| `core.cli.plugin`       | modello esplicito `PluginManifest` / `PluginRegistry` |
| `core.cli.json_schema`  | esportazione in schema JSON di qualsiasi `CommandSpec` |
| `core.cli.refinement`   | validatori di argomenti con tipi di raffinamento (`Int { self > 0 }`, ecc.) |
| `core.cli.testing`      | helper per parser in modalità `@test`, fuzz e snapshot |

## 6. Disciplina dei codici di uscita {#6-exit-code-discipline}

Le CLI di Verum seguono la famiglia BSD `sysexits.h`. `ExitCode` trasporta
l'elenco canonico:

| Variante | Codice | Quando |
|---|---:|---|
| `Ok` | 0 | successo |
| `GenericError` | 1 | errore generico |
| `Usage` | 2 | argv errato / errore di parsing |
| `DataErr` | 65 | dati di input non validi |
| `NoInput` | 66 | file di input illeggibile |
| `NoUser` | 67 | destinatario sconosciuto |
| `NoHost` | 68 | host sconosciuto |
| `Unavailable` | 69 | servizio non disponibile |
| `Software` | 70 | errore interno del software |
| `OsErr` | 71 | errore a livello di sistema operativo |
| `CantCreate` | 73 | impossibile creare l'output |
| `IoErr` | 74 | errore di I/O generico |
| `TempFail` | 75 | errore temporaneo (riprovare) |
| `NoPerm` | 77 | permesso negato |
| `ConfigErr` | 78 | errore di configurazione |
| `SigInt` | 130 | interrotto (Ctrl-C) |
| `SigTerm` | 143 | terminato |
| `Custom(Int)` | *n* | qualsiasi codice non nominato nell'elenco sopra |

`ExitCode` converte in una sola direzione: `code(&self) -> Int` restituisce
il numero POSIX (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). Non esiste
`from_raw`; per uscire con un numero non nominato dall'enumerazione, chiama
direttamente `env.exit(n)`.

## 7. Integrazione dei permessi {#7-permissions-integration}

`core.cli.permissions` definisce capacità `Permission` a grana grossa
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), un
contenitore `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(...)`,
`allows(...)`) e `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` restituisce `Result.Err(ParseError)` indicando il primo permesso
mancante; le applicazioni che mappano i dinieghi direttamente su un codice di
uscita del processo usano `ExitCode.NoPerm` (`77`). Per il sandboxing degli script
imposto dalla CLI tramite `--allow=<scope>[=<targets>]` e `--deny-all`, vedi
[Permessi in modalità script](../getting-started/script-mode.md).

## 8. Test {#8-testing}

`core.cli.testing` fornisce helper in-process per parsing di argv, fuzzing e
snapshot (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`,
`SimResult`):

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

Usa `snapshot_help(&spec, &expected)` o `snapshot_text(&actual, &expected, &label)`
per confrontare l'output renderizzato di guida, completamento o pagina man rispetto a
una stringa attesa.

## 9. Rilevamento dei plugin {#9-plugin-discovery}

La libreria standard fornisce un registro esplicito dei plugin per le applicazioni
che assemblano la propria superficie di comandi.

`core.cli.plugin` modella i plugin anziché cercarli:
`PluginManifest.new(name, version)`, e un `PluginRegistry` in cui esegui
`install`, interroghi `count` ed esegui `attach_to` su una `CommandSpec`.
Enumerare ciò che si trova effettivamente su `PATH` non ne fa parte — non esiste
alcun `discover()`, e il registro viene popolato dal chiamante.

## 10. Vedi anche {#10-see-also}

- [Modalità script](../getting-started/script-mode.md) — la modalità a file singolo
  compatibile con shebang di Verum che utilizza `core.cli` sotto il cofano.
- [`core.term`](./term.md) — stile del terminale, la base per il rendering di
  `core.cli.help`.
- [Cookbook: costruire uno strumento CLI](../cookbook/cli-tool.md) — un esempio
  completo svolto.
