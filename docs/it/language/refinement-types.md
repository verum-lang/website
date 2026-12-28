---
sidebar_position: 4
title: Tipi di raffinamento
description: "Documentazione di Verum: Tipi di raffinamento."
locale: "it"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/it/docs/language/refinement-types"
---

# Tipi di raffinamento {#refinement-types}

Un **tipo di raffinamento** è un tipo abbinato a un predicato che ogni valore
di quel tipo deve soddisfare. I predicati sono scritti nel frammento di
raffinamento di Verum — un sottoinsieme decidibile su cui il livello SMT può
ragionare direttamente.

## Avvio rapido {#quick-start}

Codifica le precondizioni di positività e divisione non nulla direttamente come
tipi di raffinamento (`Positive`, `NonZero`) verificati a tempo di
compilazione:

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## Sintassi {#syntax}

Tre forme equivalenti:

```verum
// 1. Inline, su una definizione di tipo
type Positive is Int { self > 0 };

// 2. Su un'espressione di tipo
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. Su un campo
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

Tutte e tre si riducono allo stesso costrutto di base: un tipo base `B` più
il predicato `P(x)`, scritto in letteratura `{x: B | P(x)}`.

## Cosa può comparire in un predicato {#what-can-go-in-a-predicate}

Il linguaggio dei predicati di raffinamento è intenzionalmente piccolo e decidibile:

- **Confronti**: `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **Connettivi booleani**: `&&`, `||`, `!`.
- **Aritmetica**: `+`, `-`, `*`, `/`, `%` (con la non linearità instradata verso il backend con il nucleo non lineare più potente).
- **Operazioni bit a bit**: `&`, `|`, `^`, `<<`, `>>`.

:::info{title="Cosa nomina il valore e cosa accade in caso di refuso"}
La forma del predicato determina quali nomi legano il valore:

- Un raffinamento inline accetta `self` o `it`, come in `Int{ it >= 0 }`.
- Un dominio `meta` inline accetta anche il nome del proprio parametro:
  `N: meta USize {N > 0}`.
- Un legante esplicito, come `T where |x| x > 0`, lega soltanto `x`.
  Non lega anche `it` o `self`.

**Ogni altro nome in un predicato deve essere nell'ambito di visibilità.**
Un nome sconosciuto produce `error<E100>: unbound variable in refinement predicate`.
Per esempio, `type P is Int { slef > 0 };` viene rifiutato perché `slef`
non nomina il valore soggetto a raffinamento.

Il controllo si applica al predicato **proprio di una dichiarazione di tipo**.
Un raffinamento su un parametro può nominare un parametro fratello — `fn
combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` è corretto — e quei nomi
sono locali alla funzione, quindi quella posizione viene lasciata non
giudicata anziché essere indovinata.
:::

- **Accesso ai campi**: `self.field`, `self.field.subfield`.
- **Indicizzazione**: `xs[i]`, `xs[i..j]`.
- **Chiamate a funzioni riflesse**: una funzione utente pura a singola
  espressione viene riflessa nel solver come definizione (vedi
  [Riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)).
- **Quantificatori** (limitati): `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **Predicati predefiniti**: `self.is_sorted()`, `self.is_empty()`,
  `self.contains(x)`, ecc.

Chiamate di funzione generiche, ricorsione, mutazione e I/O **non** sono
ammessi nei predicati.

### Le chiamate dipendenti preservano lo scoping lessicale {#dependent-calls-preserve-lexical-scope}

Un predicato può dipendere da parametri di funzione precedenti. Al momento di
una chiamata, quei parametri vengono sostituiti simultaneamente:
un'espressione del chiamante mantiene il proprio significato anche se i nomi
delle sue variabili compaiono anche nel chiamato. Il soggetto stesso del
predicato rimane legato separatamente. I binding locali `let`, di closure,
di `match` e dei quantificatori non possono catturare variabili dal chiamante;
un legante interno può essere rinominato per preservare tale distinzione.

Un costrutto che richiede una regola di scope o di trasporto per tipi
dipendenti non supportata produce un errore del compilatore. La sola
conservazione dello scope non stabilisce che il predicato sia vero. In
particolare, `W0500` indica che l'obbligo non è stato verificato e non è
imposto in quel punto; una compilazione riuscita con tale avviso non
costituisce una prova né la promessa di un controllo a runtime.

## Dove vengono controllati i raffinamenti {#where-refinements-get-checked}

Ovunque un valore fluisca da un tipo non raffinato a uno raffinato.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // un divisore concreto diverso da zero
    if x != 0 {
        divide(10, x);  // OK: il raffinamento sensibile al flusso rafforza x
    }
}
```

L'analisi sensibile al flusso del compilatore restringe `x` all'interno del
ramo `if` da `Int` a `Int { self != 0 }`, quindi la seconda chiamata riesce.

### Quali posizioni prevedono un controllo {#which-positions-carry-a-check}

«Ovunque un valore fluisca in un tipo raffinato» è l'intento. Le posizioni
che oggi prevedono il controllo sono queste:

| Dove è scritto il raffinamento | Controllato |
|---|---|
| Tipo di un parametro | sì |
| Tipo di ritorno | sì |
| Tipo di un campo di record | sì |
| Un'annotazione `let`, inclusa la destrutturazione | sì |
| Un payload di variante — `Consistent(Int{it >= 0})` | sì |
| Dietro un **tipo con nome** — `type Positive is Int{it > 0}` | sì |
| Dentro un **argomento generico** — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **no** |

La riga relativa al tipo con nome merita di essere esplicitata perché è la
forma che i programmi usano effettivamente — nomini il tipo di dominio una
volta sola (`Positive`, `Port`, `NonEmpty`) e ne scrivi il nome ovunque in
seguito. Un valore che il compilatore riesce a confutare viene rifiutato
a tempo di compilazione (`error<E500>: refinement constraint failed`), mentre
un obbligo irrisolto richiede di ispezionare la diagnostica e la modalità
di verifica; non si deve presumere che abbia un controllo a runtime.

Un archivio di libreria conserva sia la rappresentazione base dichiarata sia
il predicato originale di un raffinamento con nome. Layout e ownership usano
la base; tipizzazione e controlli a runtime generati usano il predicato della
dichiarazione selezionata. Gli import qualificati e rinominati preservano
tale proprietario, anche quando un altro modulo dichiara lo stesso nome di
tipo. La rappresentazione base non dimostra il predicato né stabilisce
l'uguaglianza semantica con il tipo base. Le interrogazioni di identità di
tipo VBC rifiutano i vettori raffinati quando il loro predicato non può
essere rappresentato, anziché restituire l'identità del tipo base.

Una volta che la generazione di bytecode seleziona un predicato a runtime,
il mancato risoluzione o compilazione costituisce un errore; il compilatore
non può omettere silenziosamente la sua asserzione. Anche i controlli sui
payload di variante richiedono la dichiarazione del tipo selezionato: il
solo nome del costruttore e il tag sono insufficienti. I controlli a runtime
preservano entrambi i nomi impliciti del soggetto (`it` e `self`), oppure
solo il legante esplicito quando ne è dichiarato uno.

Per annotazioni con nome su parametri, ritorni e binding, l'abbassamento a
runtime segue la catena di alias dichiarata e controlla ciascun predicato
nel proprio modulo, sotto i relativi argomenti di tipo e di valore
dichiarati. Le variabili locali del consumatore e le funzioni o costanti
ausiliarie omonime non possono sostituire quei binding. Un predicato compilato
deve produrre `Bool`; un intero o un iteratore non è un valore di verità.
Anche i predicati dei payload di variante non generici conservano il proprio
modulo dichiarante.

La costruzione di record e l'assegnazione ai campi, inclusa l'assegnazione
composta, selezionano il campo dall'applicazione di record dichiarata
completa. I relativi controlli a runtime seguono gli alias di campi
raffinati nel modulo proprietario. Le librerie compilate conservano le
dichiarazioni e le dipendenze ausiliarie necessarie per eseguire tali
controlli in un nuovo consumatore; una dichiarazione o un predicato non
disponibile impedisce la generazione del bytecode.

I predicati dipendenti da altri valori di campi memorizzati e i payload di
varianti generiche completamente istanziati mancano ancora di un trasporto
completo dello scope dichiarativo. Il supporto per le annotazioni con nome
non garantisce tali proprietà.

L'ultima riga è quella da conoscere, perché nulla nella dichiarazione la
segnala: il raffinamento viene accettato, si legge come una garanzia, ma non
viene emesso alcun controllo. Deriva dall'*istanziazione* di un tipo generico
la cui dichiarazione (`Result<T, E>`) non porta alcun raffinamento, quindi
non esiste un sito di dichiarazione che detenga il predicato.

Se hai bisogno della garanzia in quel punto, mettila dove viene trasportata —
un tipo con nome con un campo raffinato, oppure un tipo di ritorno raffinato
sulla funzione che produce il valore:

```verum
// Non controllato: il raffinamento viaggia su un argomento di tipo.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// il raffinamento è il tipo di ritorno.
fn count() -> Int{it >= 0} { 0 }
```

### Lettura e sostituzione di valori composti {#reading-and-replacing-compound-values}

Un raffinamento preserva la struttura leggibile del proprio vettore. Le
proiezioni di tupla come `.0` e `.1` funzionano attraverso raffinamenti con
nome, alias e riferimenti di tutti e tre i livelli. L'indice e il tipo del
risultato vengono controllati rispetto al vettore; un raffinamento di uno
scalare non trasforma tale scalare in una tupla.

Leggere un campo non concede il permesso di modificare il valore che lo
racchiude. L'assegnazione proiettata e il prestito mutabile di campi vengono
rifiutati quando esporrebbero parte di un vettore raffinato alla mutazione.
Sostituisci invece l'intero valore con un altro valore che soddisfi il suo
tipo dichiarato. Questa restrizione si applica anche attraverso alias e
riferimenti restituiti da funzioni; il compilatore non dimostra ancora la
conservazione degli invarianti per aggiornamenti arbitrari dei campi.

I metodi selezionati attraverso alias conservano le proprie proprietà
computazionali e gli obblighi generici dichiarati. Un chiamante puro non può
acquisire il permesso di chiamare un metodo impuro passando attraverso un
alias.


## Schemi comuni {#common-patterns}

### Diverso da zero / positivo {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### Intervalli limitati {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### Collezioni raffinate per lunghezza {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### Ordinamento / struttura {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### Forma testuale {#textual-shape}

Usa un validatore esplicito che restituisca `Bool`. `Text.matches` è un
iteratore di sottostringhe, non un predicato di espressione regolare, e non
può stabilire un raffinamento di testo. Gli
[identificatori di configurazione](/it/docs/stdlib/configuration#error-taxonomy)
della libreria standard usano un validatore di byte per una grammatica di
denominazione ASCII limitata.

## Dimostrare il raffinamento alla costruzione {#proving-the-refinement-at-construction}

Quando crei un valore raffinato, il solver SMT deve dimostrare che il
predicato è valido.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // sicuro: xs.len() > 0, quindi xs[0] è ben definito
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // Raffinamento di xs promosso all'interno di questo ramo.
        let nonempty: &NonEmpty<T> = xs;  // dimostrazione: xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## Postcondizioni come raffinamenti {#postconditions-as-refinements}

`where ensures P` è un raffinamento sul tipo di ritorno:

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

`self` nel raffinamento del tipo di ritorno si riferisce al valore
restituito; `result` può essere usato anche nella clausola `ensures`.

## Controlli automatici di implicazione {#automatic-implication-checks}

Il controllo di sottotipo può dimostrare implicazioni tra raffinamenti
diretti su `Int` senza invocare un solver. Supporta letterali booleani,
congiunzioni, disgiunzioni e confronti del soggetto del raffinamento con un
letterale intero senza suffisso rappresentabile da `Int`. Preserva il
binding registrato: `self` e `it` nominano il soggetto implicito, mentre un
legante esplicito nomina soltanto il proprio soggetto.

Un confronto iniziale può omettere il soggetto. Si applica la consueta
precedenza degli operatori, quindi `== 1 || == 2 && > 1` significa
`it == 1 || (it == 2 && it > 1)`. Il valore `1` soddisfa la prima alternativa.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

Questo controllore costruisce una derivazione booleana limitata e verifica
il proprio certificato rispetto alle espressioni esatte e alla direzione
dell'implicazione. L'indebolimento numerico usa le regole di confronto tra
interi senza overflow ai valori estremi. Chiamate, variabili libere,
aritmetica sul soggetto, confronti personalizzati e predicati in virgola
mobile richiedono altri meccanismi di verifica; non diventano validi solo
perché il loro testo sorgente appare simile.

Un'implicazione non dimostrata o un budget di ricerca esaurito non fornisce
alcuna evidenza. In particolare, sapere che un valore ha tipo `Int` non
stabilisce un raffinamento arbitrario di `Int`. Questo percorso automatico è
separato dagli obblighi supportati da SMT e non stabilisce che ogni
posizione del linguaggio imponga i propri raffinamenti; le limitazioni
seguenti continuano ad applicarsi.

## Evidenza dei protocolli {#protocol-evidence}

Un'implementazione di protocollo appartiene esattamente al proprio tipo
ricevitore. Una conversione di valore da un raffinamento al suo vettore non
trasferisce un testimone di protocollo. Al contrario, un'implementazione per
il vettore non dimostra che i produttori o i metodi mutanti preservino un
raffinamento. Dichiara e verifica l'implementazione richiesta per il tipo
raffinato stesso.

Le implementazioni per il vettore e per il tipo raffinato possono avere
output associati diversi; un obbligo verifica l'output dell'implementazione
corrispondente. Un ricevitore simbolico non può prendere in prestito un
testimone raffinato concreto senza evidenza proveniente dai propri vincoli.

## Relazione con SMT {#relation-to-smt}

I raffinamenti sono:
- **Scritti** nella sintassi delle espressioni di Verum;
- **Tradotti** in SMT-LIB a tempo di compilazione;
- **Dimostrati** dal livello SMT (il router di capability sceglie l'adattatore);
- **Eliminati** dal binario finale.

Quando il compilatore confuta un raffinamento diretto rispetto a un valore
noto staticamente (come passare `0` a `b: Int { self != 0 }`), `verum check`
rifiuta la chiamata con `error<E500>: refinement constraint failed`. Le
clausole di contratto delle funzioni (`requires` / `ensures`) sono
verificate da `verum verify`, che riporta verdetti per funzione e identifica
l'obbligo violato in caso di fallimento — per esempio, chiamare una funzione
con `requires b != 0` su `0` fa fallire `verum verify` con
`Violates: call to '...' requires b != 0 (precondition)`.

## Limitazioni {#limitations}

- **I predicati al di fuori del frammento decidibile vengono segnalati, non
  rifiutati.** Il compilatore analizza il predicato, emette `warning<W0500>`
  per dichiarare che il vincolo non è imposto in quel punto e prosegue — in
  linea con il modello di verifica graduale di Verum. Di seguito sono
  mostrati sia valori che violano sia valori che soddisfano il vincolo, per
  distinguere i controlli decisi dai predicati non decisi:

  | predicato | violato | soddisfatto |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | pulito |
  | `Int{it * 2 >= 10}` | `error<E500>` | pulito |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | pulito |
  | `Int{f"{it}" == "…"}` | `error<E500>` | pulito |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  I primi quattro predicati sono decisi: rifiutano un valore che li viola e
  accettano uno che li soddisfa. Gli ultimi due non lo sono ed emettono un
  avviso a entrambe le polarità anziché tirare a indovinare — un predicato
  che chiama una funzione che il solver non può espandere, o indicizza una
  lista, viene analizzato e lasciato non imposto. Lo stesso avviso `W0500`
  scatta per valori noti a tempo di compilazione negativi o tra parentesi
  (`-5`, `(5)`) e per nomi di predicato nudi (`Int{is_positive}` o
  `Int where is_positive`).

  L'avviso nomina il predicato e indica cosa fare:

  > refinement `{… >= 10}` was NOT verified against a value known
  > at compile time (SMT solver returned unknown), so the constraint is
  > not enforced here — express the predicate in terms the solver decides
  > (comparisons, arithmetic, `&&`/`||`/`!`), or check it explicitly in
  > code

  Ne conseguono due punti per chiunque si affidi a un raffinamento. Un
  predicato che compila senza errori o avvisi è stato *controllato*; un
  predicato che compila con `W0500` è stato *analizzato*. E l'avviso scatta
  solo dove il valore è noto a tempo di compilazione — il solver risponde
  `unknown` per qualsiasi predicato su un valore che non ha ancora visto,
  quindi un raffinamento sul parametro di una funzione non produce tale
  segnale alla dichiarazione.

- **I predicati ricorsivi non vengono riflessi**: non esiste una codifica
  ricorsiva controllata tramite `decreases`, quindi una funzione che chiama
  sé stessa rimane non interpretata e i suoi obiettivi restano non vincolati.
- **La mutazione non è esprimibile**: i predicati di raffinamento sono puri;
  `self.is_sorted()` descrive uno snapshot, non un invariante continuo.

Per gli invarianti che attraversano la mutazione, vedi
**[Contratti](/it/docs/verification/contracts)** e gli invarianti di ciclo in
**[Funzioni](/it/docs/language/functions)**.

## Esempi svolti {#worked-examples}

### Un record di conto bancario raffinato (confini di sistema) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Il solver SMT dimostra le postcondizioni — purché il chiamante stabilisca
`from != to` e `from.balance >= amount`.

### Un invariante verificato per lista ordinata {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

Il [Tutorial sulle strutture dati verificate](/it/docs/tutorials/verified-data-structure)
illustra questo esempio completo con invarianti di ciclo e fusione.

## Relazione con il kernel fidato {#relation-to-the-trusted-kernel}

I tipi di raffinamento raggiungono il kernel come il costruttore
`Refine { base, binder, predicate }` in `verum_kernel::CoreTerm`. La regola
del kernel è:

> `base` abita un qualche `Universe(u)`; `predicate` è ben tipizzato sotto
> il contesto esteso ctx ∪ `binder : base`; anche il raffinamento vive in
> `Universe(u)`.

Quando il predicato non è sintatticamente banale, la verifica SMT viene eseguita
al di fuori della TCB. `SmtCertificate` è definito in `verum_kernel::cert`
(con un record di certificato complementare in `verum_verification::cert_replay`);
`replay_smt_cert` di `verum_kernel` attualmente fallisce in modalità fail-closed
(`Err(KernelError::UnsupportedSmtCertificate)`) anziché fidarsi silenziosamente
dell'output del solver o ricostruire un testimone `CoreTerm` da una prova SMT
esterna.

Vedi **[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel)**
per la regola `Refine` e la relativa architettura della fiducia.

## Parametri di configurazione del compilatore (interni dei crate Rust) {#configuration-knobs}

Nel crate `verum_types` del compilatore, `RefinementConfig` (passato a `RefinementChecker::new`) espone quattro campi di configurazione, tutti rispettati dal checker:

| Campo            | Predefinito | Cosa controlla                                           |
|------------------|-------------|----------------------------------------------------------|
| `enable_smt`     | `true`      | Interruttore principale per la sussunzione basata su SMT. Quando è `false`, si attiva solo il checker sintattico; gli obblighi solo-SMT restituiscono `Unknown`. |
| `timeout_ms`     | `100`       | Timeout SMT per singola interrogazione, inoltrato al backend tramite `SmtBackend::set_timeout_ms(ms)` **prima di ogni invocazione di `check`**. I backend propagano il budget di timeout per singola interrogazione al solver sottostante. |
| `enable_cache`   | `true`      | Memoizzazione delle condizioni di verifica. La chiave di cache è `hash(predicate, value)`; obblighi identici vengono risolti immediatamente. |
| `max_cache_size` | `10000`     | Rimuove il decimo inferiore quando la cache raggiunge questo numero di voci (ridimensionamento in stile LRU). |

Gli adattatori personalizzati per i solver all'interno del compilatore implementano il trait Rust `SmtBackend` in `verum_smt` e possono sovrascrivere `set_timeout_ms` per inoltrare il budget per singola interrogazione (ereditando altrimenti un comportamento predefinito no-op compatibile a livello sorgente).

## Riferimenti incrociati {#cross-references}

- **[Cookbook → schemi di raffinamento](/it/docs/cookbook/refinements)** —
  gli idiomi che userai effettivamente.
- **[Cookbook → convalida](/it/docs/cookbook/validation)** — raffinamenti
  ai confini del sistema.
- **[Cookbook → predicati adatti alla riflessione](/it/docs/cookbook/logic-functions)**
  — estendere il vocabolario di raffinamento.
- **[Cookbook → debug SMT](/it/docs/cookbook/smt-debug)** — quando il
  solver non riesce a dimostrare il tuo obbligo.
- **[Tutorial sulle strutture dati verificate](/it/docs/tutorials/verified-data-structure)**
  — uso end-to-end con invarianti di ciclo.
- **[Verifica → verifica graduale](/it/docs/verification/gradual-verification)**
  — le nove strategie operative (`runtime`, `static`, `formal`,
  `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`)
  e l'architettura di dispatch a due livelli.
- **[Verifica → riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)**
  — il frammento che riflette e il gate di chiusura che impedisce a una
  foglia difettosa di avvelenare il modulo.
- **[Verifica → assiomi del framework](/it/docs/verification/framework-axioms)**
  — postulare risultati rilevanti per i raffinamenti provenienti dalla
  matematica esterna (monotonicità della metrica quantistica di Petz, limiti
  di Bures, ...).
- **[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel)**
  — la regola `Refine` e come la dimostrazione SMT rimane fuori dalla TCB.
