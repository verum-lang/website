---
sidebar_position: 34
title: Leggi del linguaggio
description: "Regole di buona formazione che rendono inesprimibili intere classi di difetti: orizzonte di visibilità dei costruttori e chiarezza dell'uguaglianza booleana."
locale: "it"
canonicalId: "language/language-laws"
canonicalSha256: "6eb710511af9503b"
slug: "/it/docs/language/language-laws"
---

# Leggi del linguaggio {#language-laws}

La filosofia di progettazione di Verum è che le garanzie più preziose sono
quelle la cui violazione il linguaggio rende **inesprimibile** — non
intercettate da un linter, non riparate dal compilatore, ma semplicemente
non appartenenti al linguaggio. Questa pagina documenta le *leggi del
linguaggio*: regole di buona formazione sovrapposte alla grammatica.
Precedenza e parsing non vengono mai modificati da una legge — una legge
rifiuta soltanto i programmi il cui significato risulterebbe silenziosamente
sorprendente.

Le leggi vengono introdotte in tre fasi: **warn** (impostazione predefinita —
le violazioni compilano con una diagnostica), **strict**
(`VERUM_LANGUAGE_LAWS=strict` — le violazioni sono errori) e infine strict
per impostazione predefinita con una via d'uscita documentata per il codice
legacy. `VERUM_LANGUAGE_LAWS=legacy` le disattiva del tutto.

:::caution{title="La modalità è solo una variabile d'ambiente"}
Non esiste alcun flag `--language-laws`. `verum check --language-laws=strict`
termina con `error: unexpected argument '--language-laws' found`; la
variabile viene letta una volta per processo, quindi impostala sul comando:

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Warn significa che il programma compila comunque e che la risoluzione
discutibile avviene comunque.** Questo è proprio lo scopo di quella fase, ed
è utile vederlo prima di leggere le leggi seguenti. Questo file non dichiara
nulla e menziona un costruttore che appartiene a un tipo della stdlib che
non importa mai con `mount`:

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

Nota ciò che la modalità strict fa e non fa: ritira la risoluzione fuori
orizzonte, cosicché al nome non resta nulla a cui legarsi e il rifiuto arriva
come una comune **variabile non legata**. Non arriva come `E430` e non
riporta alcun suggerimento della legge ("qualificalo o importalo con
`mount`"). Consulta il testo dell'avviso quando hai bisogno di sapere
*perché* un nome è risultato non legato in modalità strict.

## Legge 1 — Orizzonte di visibilità dei costruttori {#law-1-constructor-visibility-horizon}

Un costruttore di variante nudo (non qualificato) è lecito solo quando il
tipo somma che lo possiede si trova nell'*orizzonte di mount* del file:

* il tipo è **dichiarato nello stesso file**, oppure
* il tipo è **nominato da un `mount` esplicito** del file (direttamente o
  tramite un elenco tra graffe — importare il nome di una variante porta il
  suo tipo proprietario nell'orizzonte), oppure
* il tipo è uno dei tre **portatori del preludio**: `Maybe`, `Result`,
  `Ordering` — i cui costruttori (`Some`, `None`, `Ok`, `Err`, `Less`,
  `Equal`, `Greater`) sono nudi ovunque.

Al di fuori dell'orizzonte, scrivi il costruttore qualificato:
`Type.Variant`. I mount glob (`mount m.*`) importano tipi e funzioni ma
**non** estendono l'orizzonte dei costruttori nudi.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // nell'orizzonte: importato esplicitamente
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // qualificato: sempre lecito
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: costruttore nudo fuori dall'orizzonte di mount
                                // del suo tipo — scrivi `SomeOtherEnum.StrayCase`
                                // oppure importalo con `mount`.
                                // È un AVVISO nella fase predefinita: questa funzione
                                // compila e `StrayCase` si lega a qualunque proprietario
                                // scelto dalla risoluzione. È un errore solo con
                                // `VERUM_LANGUAGE_LAWS=strict`.
}
```

### Perché {#why}

Due moduli di libreria diversi possono legittimamente riutilizzare gli stessi
nomi di varianti (`UoInsert` come operazione di update-hook *e* come evento
di audit; una dozzina di tipi con una variante chiamata `IoError`). Senza una
regola di orizzonte, risolvere un costruttore nudo richiede euristiche
globali di spareggio — e qualsiasi euristica talvolta sceglie
*silenziosamente* il proprietario sbagliato, costruendo un valore del tipo
sbagliato o con il tag sbagliato. L'orizzonte rende il proprietario un
**fatto locale e deterministico del file**: o esattamente un tipo importato
dichiara il nome, oppure il programma lo specifica esplicitamente.

Diagnostiche: `E430` (fuori orizzonte, con un suggerimento che elenca i
proprietari candidati) ed `E431` (due tipi nell'orizzonte dichiarano lo
stesso costruttore — qualifica per disambiguare).

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: il costruttore nudo 'Pending' è ambiguo tra i proprietari visibili A, B
let y = A.Pending;    // qualificazione esplicita: non ambiguo
```

`E431` viene emesso indipendentemente dall'ordine di dichiarazione —
scambiare `A` e `B` produce la stessa diagnostica di ambiguità anziché
scegliere silenziosamente un proprietario. Nella fase predefinita **warn**,
il type checker segnala `E431` e il lowering a bytecode rifiuta comunque un
costruttore ambiguo non risolto; con `VERUM_LANGUAGE_LAWS=strict`, `E431` è
un errore bloccante. Fornire un tipo proprietario atteso (come un parametro
di funzione o un'annotazione di ritorno) o qualificare il costruttore
(`A.Pending`) risolve il caso in modo pulito.

## Legge 2 — Chiarezza dell'uguaglianza booleana {#law-2-boolean-equality-clarity}

All'interno di una catena `&&` / `||` priva di parentesi, un `==` o `!=` i
cui **entrambi gli operandi sono `Bool`** deve essere racchiuso tra
parentesi quando anche il congiunto fratello è un atomo booleano:

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // esplicito: valido
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: viene analizzato come `a && (a == a)`,
                                // che equivale semplicemente ad `a` — con operandi Bool
                                // ENTRAMBE le letture superano il type-checking,
                                // quindi il parsing errato è silenzioso
{
    a
}
```

I confronti ordinari non sono toccati — `x == a || x == b` e
`n >= 0 && flag == true` restano esattamente come sono.

### Perché {#why-1}

`==` lega più strettamente di `&&` in Verum, come nella maggior parte dei
linguaggi, e questo non cambierà — una modifica di precedenza
rianalizzerebbe silenziosamente i programmi esistenti, l'unico rischio di
migrazione peggiore di qualsiasi errore. Il problema è più circoscritto:
quando gli operandi sono booleani, *entrambe* le letture superano il
type-checking, quindi nulla segnala che il programma significa qualcosa di
diverso da ciò che dice. Nelle clausole `requires`/`ensures` questa è la
peggiore modalità di errore possibile — una legge booleana formulata male
può diventare una tautologia ed *essere dimostrata vacuamente*. La legge
trasforma questa divergenza silenziosa in `E432`, che stampa il parsing
effettivo accanto a entrambe le letture tra parentesi.

## Legge 3 — Binding irrefutabile {#law-3-irrefutable-binding}

Tre posizioni legano esattamente una volta rispetto a esattamente un valore,
quindi un pattern usato in una qualsiasi di esse deve corrispondere ogni
volta: un **parametro di funzione** (confrontato con qualsiasi cosa passi il
chiamante), un semplice **`let`** e la **clausola `let` di una
comprehension** (legata una volta per riga).

```verum
let n = 5;
let 7 = n;                       // E429: un letterale corrisponde a un valore su molti
let 1..=9 = n;                   // E429: un intervallo, stessa obiezione
let 1 | 2 = n;                   // E429: un'alternativa può fallire

set{ y for x in xs let 7 = x }   // E429: la clausola lega una volta per riga
```

Il caso refutabile ha la propria produzione — `let … else { … }` — e una
comprehension filtra con una clausola `if` *prima* di effettuare il binding:

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### Perché {#why-2}

Un pattern che non corrisponde non lega nulla, e nulla lo segnala. Il caso
dei parametri è stato misurato per primo: `fn handle(Event.Keypress(code):
Event)` chiamata con `Event.Click(999)` restituiva un handle di variante
grezzo da una funzione dichiarata per restituire `Int` — non un panic, non
il payload, ma un valore sbagliato del tipo sbagliato. Il caso delle
comprehension è peggiore, perché il suo lowering è un binding incondizionato
senza test di corrispondenza: il binding contiene uno slot di payload non
controllato e la prima lettura di campo su di esso dereferenzia null.

A differenza delle Leggi 1 e 2 questa non è graduale — E429 è un errore in
tutte e tre le posizioni, senza modalità warn, perché non esiste alcuna
lettura secondo cui il programma fosse destinato a funzionare.

:::caution{title="La metà relativa alle varianti non è ancora applicata"}
`let Maybe.Some(x) = v;` senza un `else` è tuttora accettato e lega ancora
un payload non controllato. Decidere la refutabilità per una variante
richiede il tipo risolto — `let UserId(n) = id;` su un newtype a singola
variante corrisponde sempre e deve restare lecito — mentre il controllo che
solleva E429 legge la sintassi del pattern. L'albero dei sorgenti non
contiene affatto `let Type.Variant(…)` qualificati privi di `else`, e i
cinque punti che ne destrutturano uno usano già `let … else`. Il censimento
è una sola riga, e il numero che stampa è quello che conta:

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

Cinque righe su stderr e `0` — nessuna di esse senza `else`. Scrivilo così
ogni volta che il tipo ha più di una variante.
:::

## Interazione con la verifica {#interaction-with-verification}

Le Leggi 1 e 2 esistono anzitutto per la superficie di prova. Un `ensures`
vacuo è peggiore di uno che fallisce; un costruttore legato al proprietario
sbagliato crea un obbligo sul tipo sbagliato. Con `@verify(thorough)` e il
profilo deterministico, la modalità strict di queste leggi è implicita. La
Legge 3 non ha bisogno di fasi graduali — un binding che non è avvenuto non
può portare con sé un obbligo di prova sul proprio valore.
