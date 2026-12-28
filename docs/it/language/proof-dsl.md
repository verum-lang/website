---
sidebar_position: 27
title: "DSL delle prove"
description: "Teoremi, lemmi, tattiche e prove calcolative in Verum."
locale: "it"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/it/docs/language/proof-dsl"
---

# Il DSL delle prove {#the-proof-dsl}

Il DSL delle prove di Verum è la superficie a livello di linguaggio per la
verifica formale oltre i tipi di raffinamento e le clausole `ensures`. Permette
di enunciare e dimostrare teoremi direttamente nel codice sorgente, scrivere
tattiche personalizzate ed estrarre certificati verificabili automaticamente.

Questa pagina documenta la sintassi e la semantica di `theorem`, `lemma`,
`axiom`, `corollary`, `tactic`, `calc` e delle prove strutturate
(`have`/`show`). Per il catalogo delle tattiche, consulta
**[reference/tactics](/it/docs/reference/tactics)**. Per il modo in cui il
motore seleziona un backend, consulta
**[verification/smt-routing](/it/docs/verification/smt-routing)**.

:::caution{title="Il corpo di tactic viene analizzato sintatticamente ma non verificato"}

La risoluzione dei nomi e il controllo dei tipi non entrano nel corpo di una
`tactic`. Le stesse due righe vengono rifiutate all'interno di `fn` e accettate
all'interno di `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Vengono intercettati soltanto gli errori sintattici: il parser entra
effettivamente nel corpo. Pertanto, un `verum check` superato senza errori su un
file che contiene una tattica non dice nulla su ciò a cui fa riferimento il
corpo della tattica né sulla coerenza dei suoi tipi. Leggi i corpi mostrati in
questa pagina come illustrazioni della forma e non aspettarti alcun aiuto dal
compilatore mentre scrivi i tuoi.

:::

## Avvio rapido {#quick-start}

Enuncia un `theorem` e un `lemma` dimostrati automaticamente con
`proof by auto`, insieme a un `fn main()` eseguibile che verifica le identità su
interi concreti:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Cinque forme di dichiarazione {#five-declaration-forms}

### `theorem` — la forma canonica {#theorem-the-canonical-form}

Un teorema è una proposizione dotata di nome e accompagnata da una prova.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- L'elenco dei parametri fornisce le variabili quantificate universalmente.
- `requires` / `ensures` enunciano le precondizioni e le postcondizioni.
- Se `: P` segue una o più clausole `ensures`, la prova deve stabilire ogni
  postcondizione e `P` sotto le stesse assunzioni.
- Il corpo `proof` è il termine di prova — un'espressione tattica, un termine
  esplicito oppure un blocco strutturato.

### `lemma` — risultati ausiliari {#lemma-auxiliary-results}

Sintatticamente identico a `theorem`; è destinato a funzioni ausiliarie usate
solo all'interno di altre prove. I lemmi partecipano alla ricerca delle tattiche
(`auto`, `blast`, `smt`) quando il loro nome è nello scope.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — assunzioni non dimostrate {#axiom-unproven-assumptions}

Un `axiom` enuncia una proposizione senza prova. Il compilatore lo accetta;
la strategia di verifica **certified** rifiuta di terminare su una prova che
dipende transitivamente da assiomi (così l'uso degli assiomi è visibile e
sottoposto ad audit).

Il corpo di un assioma è la proposizione asserita — quantificata universalmente
sui parametri. `ensures` è il modo canonico per scriverlo:

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  AND  0 + a == a  AND  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Semantica:

| Clausole presenti               | Proposizione asserita                |
|---------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`      | `R → E`                              |
| `requires R₁, …, Rₖ` (legacy)   | `R₁ ∧ … ∧ Rₖ` (trattato come ensures) |
| Nessuna                         | `true`                               |

Usalo con parsimonia: ogni assioma rappresenta una falla nel modello di fiducia.

#### Assiomi a livello di protocollo {#protocol-level-axioms}

Gli assiomi possono risiedere nel corpo di un protocollo. Diventano parte della
**teoria** del protocollo: ogni blocco `implement` per quel protocollo porta un
obbligo di prova per ciascun assioma, imponendo l'interpretazione
modello-teoretica del protocollo:

> Un blocco `implement P for T` **è** un modello della teoria `P` se e solo se
> ogni assioma di `P` vale sulle operazioni concrete di `T`.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

Durante la verifica, ogni blocco `implement P for T` istanzia ciascun assioma di
`P` rispetto alle operazioni concrete di `T` e li controlla in modalità
fail-closed:

- Le clausole esplicite `proof <name> by <tactic>;` all'interno del blocco
  `implement` devono corrispondere a un assioma dichiarato di `P` (i nomi
  sconosciuti vengono rifiutati) e chiudere ogni subgoal senza `admit`/`sorry`
  non consentiti.
- Gli assiomi di protocollo privi di una clausola `proof` esplicita vengono
  chiusi automaticamente dal backend di verifica (`auto`), confutando le
  implementazioni che violano le leggi con un controesempio invece di accettarle
  silenziosamente.

### `corollary` — conseguenze {#corollary-consequences}

Un corollario enuncia una conseguenza come proposizione esplicita o
postcondizione. La sua prova utilizza gli stessi meccanismi verificati di un
teorema o di un lemma; il nome da solo non introduce alcuna assunzione né
dipendenza da un'altra dichiarazione.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — strategie di prova personalizzate {#tactic-custom-proof-strategies}

Una tattica definita dall'utente compone tattiche esistenti in nuove tattiche:

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Le tattiche con nome possono quindi comparire ovunque in posizione `by`:

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Le tattiche sono **generiche**, **tipizzate** e **strutturate**. Una singola
dichiarazione `tactic` può:

- aprire variabili di tipo — `tactic category_law<C>() { … }`,
  invocata con `category_law<F.Source>()`;
- accettare parametri tipizzati con valori predefiniti — `oracle(goal: Prop, confidence: Float = 0.9)`;
- usare `let`, `match`, `if`/`else` e `fail` nel corpo per la composizione
  monadica e la ricerca della prova guidata da pattern.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle non è una meta-funzione del compilatore registrata"}

Ogni `@name(...)` in posizione di espressione viene controllato rispetto
all'unica autorità `verum_ast::meta_fn::REGISTRY` prima dell'inferenza dei
tipi. Poiché `@llm_oracle` non è né una meta-funzione del compilatore
registrata né una dichiarazione `meta` nello scope, invocarla in codice
verificato viene rifiutato direttamente con

    error<E0410>: unknown meta-function `@llm_oracle`

anziché essere tipizzato come `Unit` o abbassato a `nil` (anche le chiamate
a una dichiarazione `meta` locale non espansa vengono rifiutate con
`error<E0441>`). All'interno di un corpo `tactic`, il controllo dei tipi non
entra nel corpo (come indicato sopra), quindi lì si applica solo l'avviso
`E0410` del parser. In `core/math/tactics.vr`, `tactic oracle` reca
`@verify(formal)` (non una guardia feature `@cfg`) come tattica template. Leggi
il blocco precedente come la forma prevista di una tattica oracolo anziché come
codice eseguibile.
:::

Consulta **[reference/tactics — Tattiche definite dall'utente](/it/docs/reference/tactics#user-defined-tactics)**
per la grammatica completa, la tabella dei tipi di parametro e il riferimento
ai combinatori.

## Tre forme del corpo di una prova {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

La forma compatta. L'espressione tattica può essere una singola tattica, una
sequenza (`t1; t2`) o un qualsiasi combinatore.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

Un metodo strutturato `proof by induction`, `proof by cases` o
`proof by contradiction` possiede le prove dei propri rami. Far seguire a un
tale metodo altre tattiche viene rifiutato: nessuna tattica finale può essere
scartata. Inserisci le prove dei rami all'interno del metodo. Le tattiche di
eliminazione con nome prive di un blocco di casi, come
`induction path; exact(base)`, restano normali sequenze di tattiche; il supporto
dipende dal backend di prova selezionato.

La sintassi della prova viene verificata senza scartare le evidenze fornite.
L'induzione forte e l'induzione ben fondata mantengono identità di metodo
distinte; l'induzione ben fondata richiede la propria relazione `ordered_by`.
Il backend tattico legacy rifiuta entrambi i metodi in assenza di un
eliminatore verificato e di una prova di buona fondatezza; non li sostituisce
con l'induzione ordinaria. I nomi di metodo sconosciuti vengono rifiutati.
Vengono inoltre rifiutati i corpi di metodo o di termine annidati usati come
singoli passi di prova strutturata, i modificatori `using` e i blocchi di
configurazione tattica non supportati. Usa normali parametri di teorema tipizzati
per le ipotesi con nome ed enuncia esplicitamente la conclusione di un
corollario; `verum_fast_parser` rifiuta le clausole legacy `given` e `from`
(che rimangono solo nelle produzioni più vecchie di `grammar/verum.ebnf`) e
accetta `proof by cases on <expr> { case ... }`.

Le annotazioni di tipo sui binding `let` delle prove strutturate vengono
conservate nell'albero sintattico. La conservazione è distinta dalla verifica: il
backend tattico legacy rifiuta le definizioni locali, l'estrazione di testimoni
esistenziali e le operazioni di pattern binding perché non ne verifica scope,
tipizzazione e definitezza. Non deve trasformare un valore calcolato in una
proposizione assunta né introdurre un'equazione su un nome libero esistente.
I [profili di prova su sorgente](../tooling/proof-repl.md) specificano le forme
che producono certificati verificati.

### `proof = term` {#proof-term}

Un termine di prova — un'espressione esplicita del tipo della proposizione.
Si usa quando si dispone già di un testimone costruttivo.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

I termini di prova interagiscono con i tipi dipendenti: il corpo è una normale
espressione a livello di tipo.

### Prove strutturate — `proof { ... }` {#structured-proofs-proof}

Prove leggibili passo dopo passo che assegnano un nome ai fatti intermedi.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` verifica una proposizione intermedia prima di
  aggiungerla al contesto. Una giustificazione omessa non concede un'ipotesi
  induttiva.
- `show prop by ...` verifica una proposizione enunciata; la prova che la
  racchiude deve inoltre chiudere la propria conclusione.
- Una tattica isolata viene verificata rispetto all'effettivo goal attivo. Il
  fallimento è un errore, anche quando un'altra tattica potrebbe dimostrare il
  teorema.
- `obtain` viene analizzato dal parser e il backend legacy lo rifiuta perché
  l'introduzione con scope di testimoni non è verificata.

### Copertura dei casi e obblighi di induzione {#case-coverage-and-induction-obligations}

I casi con guardia dimostrano innanzitutto che le loro guardie coprono il
contesto originale, quindi verificano la conclusione originale sotto ciascuna
guardia. Le guardie di pattern e le clausole `where` vengono messe in
congiunzione. Le guardie sovrapposte sono consentite; una copertura incompleta
non lo è.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

Per il backend tattico legacy, l'induzione sugli interi utilizza tre obblighi:
zero, un passo successore non negativo e un passo predecessore non positivo.
Per un teorema `H(n) → P(n)`, l'ipotesi del passo è `H(n) → P(n)`;
la precondizione viene verificata sull'effettivo bersaglio del passo. Questo
copre l'intero dominio matematico degli interi, inclusi i valori negativi. Non
stabilisce una corrispondenza con l'aritmetica di macchina a larghezza fissa.

Gli obblighi di induzione generati accettano rami wildcard in ordine. I pattern
con costruttori nominali richiedono un'evidenza tipizzata di corrispondenza e
vengono rifiutati da questo backend. Consulta
[il riferimento alle tattiche](/it/docs/reference/tactics#induction-target)
per un esempio completo. Il backend legacy segnala la chiusura tramite
tattica/SMT, non un certificato sottoposto a replay dal kernel nativo. I profili
di prova su sorgente mantengono i propri frammenti supportati separati e i
propri requisiti di replay indipendente.

## Prove calcolative — `calc` {#calculational-proofs-calc}

Catena di relazioni, ciascuna giustificata, utile per la manipolazione
algebrica:

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

La relazione può essere una qualsiasi tra `==`, `!=`, `<`, `<=`, `>`, `>=`. La
giustificazione di ciascun passo alimenta la tattica o il lemma indicato.

## Combinatori di tattiche {#tactic-combinators}

La grammatica delle tattiche supporta cinque combinatori che consentono di
costruire strategie più ampie:

| Combinatore                          | Significato                                                       |
|--------------------------------------|-------------------------------------------------------------------|
| `t1 ; t2`                            | Applica `t1`, quindi `t2` sui goal rimanenti.                     |
| `try { t } else { t2 }`              | Esegue `t`; in caso di fallimento ripiega su `t2`.                |
| `try { t }`                          | Esegue `t`; in caso di fallimento non fa nulla.                   |
| `repeat { t }`                       | Applica `t` finché non fallisce, oppure `repeat(n) { t }` con limite. |
| `first { t1 ; t2 ; t3 }`             | Applica la prima `t*` che ha successo.                            |
| `all_goals { t }`                    | Applica `t` a ogni goal aperto.                                   |
| `focus(i) { t }`                     | Applica `t` solo all'*i*-esimo goal aperto.                       |

Esempio:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Catalogo delle tattiche integrate {#built-in-tactic-catalogue}

Un riepilogo sintetico — consulta [reference/tactics](/it/docs/reference/tactics)
per le firme e i controesempi.

| Gruppo          | Tattiche                                                                |
|-----------------|-------------------------------------------------------------------------|
| Banali          | `trivial`, `assumption`, `contradiction`                                |
| Introduzione    | `intro`, `intros`, `exact`, `apply`                                     |
| Semplificazione | `simp`, `unfold`, `rewrite`                                             |
| Aritmetica      | `omega` (Presburger), `ring` (anelli commutativi), `field`              |
| Strutturale     | `induction`, `cases`, `blast`                                           |
| Automazione     | `auto`, `smt`                                                           |
| Cubica          | `cubical`                                                               |
| Categoriale     | `category_simp`, `category_law`, `descent_check`                        |

`auto` è lo strumento principale: compone `simp`, `assumption` e una ricerca
limitata su ipotesi e lemmi nello scope.

`smt` invia il goal al motore SMT usando il backend selezionato dal
**router delle capacità** — consulta
[verification/smt-routing](/it/docs/verification/smt-routing).

## Interazione con `@verify` {#interaction-with-verify}

Una funzione con `@verify(formal)` e una clausola `ensures` equivale a generare
un teorema anonimo al confine della funzione:

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

per il verificatore equivale a:

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

Quando `@verify(formal)` fallisce, puoi passare alla forma esplicita `theorem`,
scrivere una prova strutturata e diagnosticare il motivo per cui `auto` non è
riuscita a chiudere il goal.

### Posizionamento di `@verify` sui teoremi {#verify-placement-on-theorems}

Oltre al posizionamento come attributo di dichiarazione prima di `theorem`, un
attributo può anche trovarsi **tra l'elenco dei parametri e le clausole di
contratto** — questa è la forma usata dalla libreria standard HoTT / ∞-topos:

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

Questo esempio proviene dall'interno del modulo sulla convoluzione di Day. Il
suo contratto verifica che lo scambio dei prefasci preservi l'handle memorizzato
della categoria base.

Il parser associa gli attributi `@attr(args)` a metà dichiarazione all'elenco
degli attributi della dichiarazione insieme agli attributi iniziali, quindi
l'ammissione alla verifica rispetta il regime richiesto in modo identico in
entrambe le posizioni (`formal | certified | runtime`).

## Quantificatori {#quantifiers}

Le espressioni con quantificatori possono comparire ovunque sia attesa
un'espressione: nelle specifiche, nei raffinamenti e negli argomenti delle
tattiche.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

Si tratta di enunciati chiusi dal risolutore. Una premessa esistenziale
fornisce soltanto i propri vincoli dichiarati: l'esistenza di un testimone non
negativo non implica l'esistenza di un testimone inferiore a un limite superiore
arbitrario. Inoltre, i quantificatori tipizzati o con guardia non possono essere
cancellati quando un backend istanzia un lemma.

Consulta [Quantificatori](/it/docs/language/quantifiers) per la grammatica
completa.

## Confini di fiducia e certificati {#trust-boundaries-and-certificates}

Un'annotazione di verifica richiede una modalità; non costituisce prova che una
dimostrazione sia stata verificata. La chiusura tramite risolutore, il
controllo nativo delle prove, la traduzione verso sistemi esterni e la
corrispondenza con il codice eseguibile hanno confini di fiducia differenti.

I [profili nativi su sorgente](/it/docs/tooling/native-proof-replay) verificano
i giudizi su sorgente supportati utilizzando entrambi gli algoritmi del
verificatore nativo. Il profilo logico preserva i tipi dipendenti e le prove di
identità; il profilo a funzioni finite collega i corpi delle funzioni
supportati, le chiamate ausiliarie e i contratti. Ciascun profilo presenta
limiti di ammissione espliciti. La sintassi non supportata e le risorse esaurite
non contano come enunciati dimostrati. Il replay indipendente in Lean fornisce
un controllo separato dei certificati supportati, non una prova dell'intero
compilatore Rust.

L'esportatore del progetto rifiuta i target di prova esterni perché non
preserva enunciati sorgente completi e tipizzati. Non esiste alcuna scorciatoia
supportata per i certificati tramite `verum check --export-proofs`. I componenti
di rendering conservati preservano gli argomenti espliciti supportati e
rifiutano i corpi di prova le cui proposizioni, i cui binding o le cui
istanziazioni generiche non possono essere tradotti. Un fallback o uno scaffold
incompleto non è un certificato. Consulta
[Esportazione delle prove](/it/docs/verification/proof-export) per il
significato degli artefatti e le condizioni richieste per i target di prova
esterni.

## Vedi anche {#see-also}

- **[reference/tactics](/it/docs/reference/tactics)** — catalogo delle tattiche.
- **[verification/gradual-verification](/it/docs/verification/gradual-verification)** — la scala completa.
- **[verification/smt-routing](/it/docs/verification/smt-routing)** — come vengono scelti gli adattatori dei risolutori.
- **[verification/proofs](/it/docs/verification/proofs)** — un tutorial guidato.
- **[verification/cubical-hott](/it/docs/verification/cubical-hott)** — tattiche cubiche e tipi cammino.
- **[language/quantifiers](/it/docs/language/quantifiers)** — `forall`, `exists`.
