---
sidebar_position: 4
title: Hello, World
description: "Il tuo primo programma Verum: la stampa canonica, un tipo di raffinamento e l'SMT in azione."
locale: "it"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/it/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

Questo è un esercizio di cinque minuti. Alla fine avrai:

- Creato un progetto.
- Eseguito un programma Verum.
- Visto in azione i tipi di raffinamento e il risolutore SMT.
- Compreso la struttura di un tipico file Verum.

**Prerequisito:** [Installazione](/it/docs/getting-started/installation) —
è necessario che `verum --version` funzioni.

## Crea un progetto {#create-a-project}

`verum new` chiede quale profilo linguistico usare — Verum ne ha tre
(`application`, `systems`, `research`) che selezionano diverse impostazioni
predefinite di verifica e sicurezza. Passa `--profile` per rispondere subito:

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

Lo scaffolding ti fornisce:

- **`verum.toml`** — il manifest del pacchetto (accettato anche come
  `Verum.toml`). Nome del cog, versione, dipendenze, valori predefiniti di
  verifica, profili di compilazione, impostazioni di runtime.
- **`src/main.vr`** — il punto di ingresso (per i binari) oppure
  `src/lib.vr` (per le librerie).
- **`tests/`**, **`benches/`**, **`examples/`** — sottodirectory standard
  rilevate automaticamente dal sistema di compilazione.

Scegli il profilo adatto al progetto:

| Profilo        | Valori predefiniti                                    |
|----------------|-------------------------------------------------------|
| `application`  | nessun blocco `unsafe`, raffinamenti + controlli a runtime, sicuro per impostazione predefinita (consigliato) |
| `systems`      | blocchi `unsafe` e `&unsafe T` consentiti, controllo manuale della memoria, FFI abilitato |
| `research`     | tipi dipendenti + prove formali + verifica SMT        |

Consulta [Struttura del progetto](/it/docs/getting-started/project-structure) per
lo schema completo del manifest.

## Il programma predefinito {#the-default-program}

`src/main.vr` (come generato dal profilo `application`):

```verum
// hello — Applicazione Verum
// Profilo: application (sicuro per impostazione predefinita, nessun @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Tipi semantici: List (non Vec), Text (non String), Maybe (non Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Due cose meritano attenzione:

1. **`print` è una funzione**, non una macro. Niente `!`, niente `println!`.
   Lo standard output fa parte di un piccolo insieme di operazioni integrate che
   non richiedono un contesto esplicito — consulta
   [reference/builtins](/it/docs/reference/builtins) per l'elenco completo.
2. **Le dipendenze di contesto sono esplicite.** Quando la tua funzione ha
   bisogno di un database, un logger, un clock o qualsiasi altra cosa oltre alle
   operazioni integrate, la dichiari: `fn handle(...) using [Database, Logger, Clock]`.
   Nessuna variabile globale, nessun `@Autowired`. Il capitolo sul
   [sistema di contesti](/it/docs/language/context-system) tratta tutte le regole
   di propagazione.

## Compila ed esegui {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` (abbreviazione di `--tier interpret`) compila in VBC (bytecode Verum)
e lo esegue immediatamente senza collegare un eseguibile nativo. Sebbene
`verum new` elenchi `verum build` e `verum run` come passi successivi, iniziare
con `--interp` salta la compilazione AOT LLVM iniziale quando desideri
semplicemente un feedback rapido. La CLI segnala anche i tempi di esecuzione,
che dipendono dalla tua macchina e dal programma.

Senza una modalità esplicita, l'esecuzione del progetto segue `[codegen].tier`
nel manifest; il valore predefinito è `"aot"`. Usa `verum run --aot` per
compilare ed eseguire un binario nativo, oppure compilane uno per l'esecuzione
successiva:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Il profilo release abilita le ottimizzazioni e disabilita le asserzioni di debug
per impostazione predefinita. Per rimuovere i simboli dall'eseguibile, richiedi
esplicitamente lo stripping:

```bash
verum build --release --strip
```

Dimensione del binario e tempo di esecuzione dipendono dal programma, dal target
e dalla configurazione di compilazione. Misura i carichi di lavoro che intendi
distribuire.

## Sperimenta con una stringa di formato {#play-with-a-format-string}

Le stringhe di formato usano `f"..."`:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Output:

```
Hello, Verum v1!
```

L'interpolazione all'interno di `f"..."` esegue il type-checking su ciascuna
espressione; `{name}` e `{version}` vengono entrambi inferiti e convertiti tramite
le rispettive implementazioni di `Display`. Consulta
[language/tagged-literals](/it/docs/language/tagged-literals) per la grammatica
completa dei letterali di formato, incluse le specifiche di formattazione in stile
`{value:04}`.

## Aggiungere un tipo di raffinamento {#adding-a-refinement-type}

I tipi di raffinamento associano un predicato a un tipo. Ogni valore deve
soddisfarlo — verificato in fase di compilazione.

Aggiorna `src/main.vr`:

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

`Greeting` è un `Text` vincolato da un predicato di raffinamento, e `name` è
limitato a `self.len() <= 50`. Limitare il parametro di input è ciò che rende
dimostrabile il contratto di ritorno: con un `Text` arbitrario illimitato,
`"Hello, " + name + "!"` potrebbe superare i 100 byte e nessun risolutore
potrebbe dimostrare `Greeting`. Con `name.len() <= 50`, ogni valore restituito
ha lunghezza compresa tra 8 e 58, quindi `!self.is_empty() && self.len() < 100`
vale sempre.

Quando un raffinamento rientra nel frammento decidibile del risolutore, il
backend SMT assolve l'obbligo staticamente e **non viene emesso alcun controllo a
runtime**. Sotto il profilo `application`, qualsiasi controllo che il risolutore
non riesce a risolvere staticamente ricade in un'asserzione a runtime.

## Vedere il compilatore rifiutare un raffinamento impossibile {#seeing-the-compiler-reject-an-impossible-refinement}

Usa `verum verify` per assolvere gli obblighi di raffinamento tramite il backend
SMT. Prova un raffinamento che il compilatore può chiaramente confutare:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // ERRORE DI COMPILAZIONE: 0 non soddisfa {self > 0}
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

`verum build` nel profilo `application` ricade sui controlli a runtime per i
raffinamenti che il controllo statico non riesce a gestire. Il punto di ingresso
separato `verum verify` esegue la pipeline SMT dedicata — instradata tramite
`verum_smt::SmtBackendSwitcher`, che sceglie un adattatore o un portfolio in base
alla combinazione di teorie del predicato. I raffinamenti dimostrati dal
risolutore vengono eliminati a runtime; i raffinamenti che non riesce a risolvere
ricadono in asserzioni a runtime sotto `application`.

Per i raffinamenti su input illimitati (ad esempio limitare superiormente la
lunghezza di una f-string formata da un parametro `Text` arbitrario), la capacità
SMT dipende dal fatto che il predicato rientri nel frammento decidibile del
risolutore scelto. Consulta
[verification/gradual-verification](/it/docs/verification/gradual-verification)
per la matrice decisionale completa.

## Aggiungere un test {#adding-a-test}

`verum new` ha già generato `tests/main_test.vr` con due test iniziali
(`test_example`, `test_semantic_types`) — questi vengono eseguiti insieme a
quelli che aggiungi ora, quindi non sorprenderti di vedere quattro test invece
di due. Crea `tests/greet_test.vr`. Un file di test non necessita di `mount` per
il cog a cui appartiene; `greet` è nello scope perché il test fa parte dello
stesso cog:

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

Esegui i test:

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

`verum test` compila ed esegue ogni test come binario nativo — il `tier=aot`
nell'intestazione — quindi la prima esecuzione paga una compilazione AOT per
ciascun test. Le durate sono omesse qui perché sono dominate da tale compilazione
e dalla tua macchina.

:::note{title="Perché `let result: Text` nel secondo test"}

`greet` restituisce `Greeting`, un raffinamento di `Text`. Chiamare `.contains`
su quel valore passa attraverso il dispatch dei metodi AOT, che attualmente
perde il tipo base e interrompe l'esecuzione — `verum test` esegue con
`tier=aot` per impostazione predefinita, quindi il test fallirebbe lì mentre
passerebbe sotto l'interprete. Effettuare il binding tramite il tipo base evita
il problema. `.len()` e `.is_empty()` sullo stesso valore non ne risentono,
motivo per cui il primo test non richiede alcuna annotazione.

:::

`@test` contrassegna una funzione come test. I test vengono eseguiti in parallelo
per impostazione predefinita; consulta [tooling/cli](/it/docs/tooling/cli) per
il filtraggio e le opzioni dei test.

## Cosa hai appena fatto {#what-you-just-did}

Hai:

- Creato un progetto con `verum new`.
- Chiamato la funzione integrata del compilatore `print` (che non richiede alcuna
  clausola `using [...]`) e visto come le dipendenze a runtime quali `FileSystem`,
  `Logger` o un contesto `IO` personalizzato vengono dichiarate esplicitamente con
  `using [...]` quando una funzione ne ha bisogno.
- Scritto una funzione verificata con tipo di raffinamento e input limitato in
  modo che l'invariante di ritorno sia dimostrabile.
- Visto `verum verify` rifiutare un raffinamento non soddisfacibile con un errore
  in fase di compilazione.
- Scritto ed eseguito dei test.

Questa è l'intera struttura del lavoro quotidiano in Verum. Ogni programma:

1. Mantiene concise le operazioni integrate come `print`, dichiarando invece
   esplicitamente le dipendenze esterne a runtime con i contesti `using [...]`
   (separati dalle proprietà computazionali inferite in fase di compilazione,
   come `IO` o `Pure`).
2. Associa invarianti ai tipi (raffinamenti) e alle funzioni
   (`requires` / `ensures`).
3. Lascia che il compilatore verifichi ciò che il controllo statico può
   dimostrare; l'SMT assolve il resto.
4. Ricade sulle asserzioni a runtime solo dove le prove non sono ancora state
   scritte.

## Prossimi passi {#next}

- **[Modello mentale e Stele di Rosetta](/it/docs/getting-started/mental-model)** —
  mappa sintattica affiancata da Rust, TypeScript, Go e C++ più i cinque
  principali cambi di paradigma.
- **[Tour del linguaggio](/it/docs/getting-started/tour)** — il resto del
  linguaggio in dieci minuti.
- **[Struttura del progetto](/it/docs/getting-started/project-structure)** —
  `verum.toml`, moduli, pacchetti cog, layout del workspace.
- **[Tutorial su uno strumento CLI tipizzato](/it/docs/tutorials/cli-tool)** —
  costruisci da zero un piccolo programma reale (30 min).
- **[Principi di ingegneria](/it/docs/foundations/principles)** — i dieci principi
  di ingegneria che guidano ogni decisione in Verum.
