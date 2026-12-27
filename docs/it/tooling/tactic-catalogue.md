---
sidebar_position: 11
title: Catalogo delle tattiche
description: "Documentazione di Verum: Catalogo delle tattiche."
locale: "it"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/it/docs/tooling/tactic-catalogue"
---

# `verum tactic` — Catalogo di combinatori di tattiche di livello industriale {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

Questa pagina è il riferimento completo per il sistema delle tattiche di
Verum — scritta per chi sviluppa e non ha mai dimostrato un teorema prima
d'ora. Partiremo dai principi primi (che *cos'è* una tattica? perché ne
abbiamo bisogno?), costruiremo il modello mentale dello stack dei goal e
solo allora esamineremo i 15 combinatori canonici e le loro leggi
algebriche.

Alla fine saprete:

- Che cos'è un goal di prova e come lo rappresenta Verum.
- Perché le prove vengono costruite una tattica alla volta, con il
  kernel che controlla ogni passo.
- I 15 combinatori canonici che si compongono in qualsiasi prova Verum.
- Le 12 leggi algebriche usate dal semplificatore di prove per
  canonicalizzare le espressioni di tattica.
- Come `verum tactic list / explain / laws` espone il catalogo in modo
  programmatico.

Se conoscete già Coq / Lean / Isabelle, passate direttamente a
**[I 15 combinatori canonici](#the-15-canonical-combinators)**. Se non
avete mai scritto una prova, iniziate da qui.

---

## Avvio rapido {#quick-start}

Dimostra due teoremi di identità algebrica con `proof by auto` nello stesso
modulo di un `fn main()` eseguibile:

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## Che cos'è una tattica? {#what-is-a-tactic}

Un **teorema** è un'affermazione: «per ogni intero `x`, se `x > 0`
allora `succ(x) > 0`». Una **prova** è la costruzione che giustifica
l'affermazione.

In un linguaggio di programmazione senza supporto alle prove,
l'affermazione è solo un commento. In Verum, scrivete il teorema insieme
alla sua prova e il **kernel** — il piccolo nucleo fidato di Verum —
accetta la prova solo se ogni passo inferenziale è valido. Quando il
kernel accetta, il teorema entra a far parte del corpus per sempre e
nessuna modifica futura può invalidarlo.

Ma come si *costruisce* la prova? Si potrebbe scrivere a mano l'intero
termine di prova — ogni binding di variabile, ogni risalita di tipo,
ogni invocazione delle regole del kernel. Per un teorema di una riga è
fattibile; per un corpus reale è impossibile da scrivere. Un tipico
teorema Verum produce decine di applicazioni di regole del kernel sotto
il cofano.

Una **tattica** è una piccola istruzione che dice «esegui questo passo
di prova sul goal corrente». Esempi:

- `intro` — «se il goal è `forall x. P(x)`, introduci `x` e riduci il
  goal a `P(x)`».
- `apply succ_pos` — «il lemma `succ_pos` dimostra qualcosa la cui
  conclusione corrisponde al mio goal; usalo».
- `auto` — «prova l'automazione standard: semplificazione,
  riflessività, procedure di decisione, ecc.».

Le prove si scrivono come **sequenze di tattiche**. Il kernel percorre
ogni tattica, ne verifica l'effetto e o accetta (il goal viene
scaricato) oppure rifiuta (un errore indica cosa è andato storto). Non
costruite mai direttamente i termini del kernel — lo fanno le tattiche
al posto vostro.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // introduce x e l'ipotesi x > 0
        apply add_pos_pos        // succ(x) = x + 1; entrambi gli addendi positivi
        auto                     // scarica eventuali goal banali residui
    };
```

Tre tattiche → teorema accettato dal kernel. Nessun termine di prova
grezzo in vista.

---

## Il modello a stack dei goal {#the-goal-stack-model}

Quando il kernel inizia a verificare una prova, vi presenta un unico
**goal**: il teorema che state cercando di dimostrare (la clausola
`ensures` combinata con il contesto locale — variabili, ipotesi, lemmi
nello scope).

Ogni tattica fa una di tre cose:

1. **Chiude il goal** — il kernel segna la prova come completata per
   questo goal. Nessun altro lavoro.
2. **Sostituisce il goal con un goal più piccolo** — ad es. `intro` su
   `P -> Q` riduce il goal a `Q` (spostando `P` nel contesto delle
   ipotesi).
3. **Suddivide il goal in più goal** — ad es. `split` su `A ∧ B`
   produce due goal: `A` e `B`. Ciascuno deve essere scaricato
   separatamente.

Quindi in qualsiasi momento lo stato della prova è uno **stack di goal
aperti**. Il corpo della prova deve terminare con lo stack vuoto. Se una
tattica chiude uno di tre goal, ne restano due; la tattica successiva
opera sulla cima dello stack.

Questo è il fondamento dei **combinatori di focalizzazione** più sotto
(`all_goals`, `index_focus`, `named_focus`, `per_goal_split`):
permettono di indirizzare l'attenzione lungo lo stack dei goal aperti
anziché solo sulla cima.

---

## Che cosa significa «verificato dal kernel»? {#what-does-kernel-checked-mean}

Verum segue il **principio LCF**: solo un piccolo nucleo (il kernel) è
ritenuto fidato per costruire i termini di prova. Ogni tattica, per
quanto ingegnosa, alla fine emette un'applicazione di regola del kernel
che il kernel verifica. Se il kernel rifiuta, la tattica fallisce — non
c'è modo di introdurre una prova fasulla.

Ciò significa che:

- Una tattica definita dall'utente con un bug può fallire in modo
  esplicito, ma non può produrre un teorema falso.
- Un passo di prova generato da LLM (vedere **[Protocollo di tattiche
  LLM](/it/docs/tooling/llm-tactic)**) viene riverificato dal kernel;
  le allucinazioni degli LLM non possono inquinare il corpus.
- Un'automazione configurata male (`auto` che restituisce un termine
  errato) viene intercettata al confine, non dopo che la prova è stata
  accettata.

Il kernel è piccolo (un insieme fisso di regole di inferenza — 17 regole di
tipizzazione e conversione nel `proof_checker` nativo portatile, 25 regole
sottoposte ad audit esposte da `verum audit --kernel-rules` e 38 varianti
tipizzate in `verum_kernel::proof_tree::KernelRule`; vedi
**[Kernel fidato](/it/docs/verification/trusted-kernel)**). Tutto ciò che
leggete in questa pagina è **esterno** al kernel: tattiche, combinatori,
semplificatori, ricerca di prove. Al kernel non importa quale tattica abbia
prodotto un termine; controlla soltanto che il termine sia ben formato.
Questa separazione è ciò che mantiene stretto il perimetro di fiducia di
Verum.

---

## Perché i combinatori? {#why-combinators}

Un piccolo insieme di tattiche gestisce i singoli goal, ma serve poterle
comporre: «fai questo, poi quello»; «prova questo, ripiega su quello»;
«ripeti questo finché il goal smette di cambiare»; «fai questo su ogni
goal rimanente». Queste composizioni sono i **combinatori**.

Verum fornisce esattamente 15 combinatori canonici perché coprono ogni
schema di composizione senza sovrapposizioni né lacune:

| Esigenza | Combinator |
|---|---|
| eseguire due tattiche in ordine | `seq` (`a ; b`) |
| provare `a`; se fallisce, provare `b` | `orelse` (`a \|\| b`) |
| provare diverse alternative, tenere la prima che funziona | `first_of` (`first { … }`) |
| eseguire una tattica fino a un punto fisso | `repeat` |
| uguale ma limitato da un conteggio | `repeat_n` |
| provare una tattica; non fare nulla se fallisce | `try` |
| impegnarsi a chiudere completamente il goal | `solve` |
| una tattica che ha sempre successo senza fare nulla | `skip` |
| una tattica che fallisce sempre | `fail` |
| eseguire una tattica su ogni goal aperto | `all_goals` |
| focalizzarsi sull'i-esimo goal aperto | `index_focus` |
| focalizzarsi su un goal tramite etichetta | `named_focus` |
| distribuire i rami uno a uno sui goal aperti | `per_goal_split` |
| introdurre un fatto intermedio in stile forward | `have` |
| applicare un lemma con argomenti espliciti | `apply_with` |

Insieme formano una piccola algebra completa. Il semplificatore di
prove usa le leggi algebriche riportate sotto per canonicalizzare le
espressioni di tattica prima che il kernel le riceva — `skip ; t`
diventa `t`, `(t || u) || v` diventa `t || (u || v)` e così via.

---

## Esempio completo passo passo {#end-to-end-worked-example}

Dimostriamo un teorema da zero usando soltanto i combinatori canonici.

L'affermazione: **per ogni intero x, se x è positivo, allora anche x + 1
è positivo**.

```verum
mount core.proof.tactics.*;          // porta nello scope le tattiche standard

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // Passo 1: introduce l'ipotesi `x > 0` nel contesto locale
        // come ipotesi con nome `h`.
        intro h

        // Passo 2: riscrive il goal usando l'aritmetica semplice.
        // `linarith` è una procedura di decisione per l'aritmetica
        // lineare sugli interi — vede `h : x > 0` e dimostra
        // `x + 1 > 0`.
        linarith
    };
```

Due tattiche. Il kernel le esegue:

- `intro h` — vede `forall x. x > 0 -> x + 1 > 0` (il goal elaborato);
  introduce `x` e lega `x > 0` come `h`; nuovo goal: `x + 1 > 0`.
- `linarith` — vede il goal `x + 1 > 0` con `h : x > 0` nello scope;
  esegue la procedura di decisione dell'aritmetica lineare; produce una
  prova chiusa; lo stack dei goal ora è vuoto.

Prova completata. Il kernel emette il certificato, l'hash di chiusura
viene registrato (vedere **[Cache incrementale](/it/docs/tooling/incremental-cache)**)
e il teorema entra permanentemente a far parte del corpus.

Se scrivete una tattica errata — ad esempio `apply some_nonsense_lemma`
— il kernel produce un rifiuto strutturato che indica quale passo è
fallito e perché. Vedere **[Riparazione delle prove](/it/docs/tooling/proof-repair)**
per il motore di suggerimenti strutturati che trasforma quei rifiuti in
correzioni azionabili.

---

## I 15 combinatori canonici {#the-15-canonical-combinators}

Il catalogo è l'**unica fonte di verità** per il sistema delle tattiche
di Verum. Il completamento nell'IDE, il generatore della
documentazione, il semplificatore di prove e la verifica della forma in
CI leggono tutti da esso. Il sottocomando `verum tactic` espone il
catalogo in modo programmatico.

### Categorie {#categories}

I 15 combinatori si raggruppano in 5 categorie concettuali:

| Categoria | Membri | Ruolo |
|---|---|---|
| **identity** | `skip`, `fail` | Elementi neutri per `seq` / `orelse` (neutralità algebrica). |
| **composition** | `seq`, `orelse`, `first_of` | Combinano più tattiche in una sola. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | Controllano il flusso di valutazione (cicli, fallimento morbido, guardia di scarica totale). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | Dirigono l'attenzione lungo lo stack dei goal aperti. |
| **forward** | `have`, `apply_with` | Concatenamento forward in stile Lean / SSReflect. |

`verum tactic list --category <C>` filtra per categoria; `verum tactic
explain <name>` fornisce la documentazione completa per un singolo
combinatore.

### Identity {#identity}

#### `skip` {#skip}

Tattica identità. Ha sempre successo e lascia invariato lo stato della
prova. Elemento neutro per `seq`: `skip ; t ≡ t ≡ t ; skip`.

Non scrivereste mai `skip` da sola, ma è portante nei combinatori
condizionali:

```verum
if has_hypothesis(h) { intro } else { skip }
```

Se `h` è nello scope, viene eseguita `intro`; altrimenti il
condizionale collassa in un no-op.

#### `fail` {#fail}

Tattica che fallisce sempre. Elemento neutro per `orelse`: `fail || t ≡ t`.
Costringe l'utente a fornire un ramo che abbia successo nelle catene in
cui proseguire con «non fare nulla» sarebbe un bug:

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      DEVE chiudere il goal; nessun ripiego.
```

### Composition {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

Composizione sequenziale: esegue `t1`, poi esegue `t2` su ogni
sottogoal risultante. Associativa; il semplificatore canonicalizza con
associatività a destra.

```verum
intro ; split ; auto
```

Questo esegue `intro`, poi su ogni goal aperto esegue `split`, quindi su
ogni goal risultante esegue `auto`.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

Scelta: prova `primary`; se fallisce, prova `fallback`. Vince il primo
successo. Molto usata nelle catene di dispatch:

```verum
ring || nlinarith
```

`ring` è veloce ma gestisce solo identità sugli anelli; `nlinarith` è
più lenta ma più generale. Prova prima `ring`; in caso di fallimento,
ripiega.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

Scelta del primo successo su un elenco. Equivale a `orelse` annidati ma
si legge meglio con tre o più alternative. La forma singleton collassa:
`first_of([t]) ≡ t`.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// Accetta anche la forma a lista con virgole:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### Control {#control}

#### `repeat` {#repeat}

Ripetizione illimitata. Si ferma al punto fisso oppure quando il corpo
fallisce / non compie progressi. La terminazione è garantita dal
rilevatore di «goal invariato» del gestore dello stato di prova —
qualsiasi tattica che non faccia avanzare lo stato arresta il ciclo.

```text
repeat { simp ; rewrite_with(assoc) }
```

Continua a semplificare e riscrivere finché il termine si stabilizza.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

Ripetizione limitata; esegue `body` al massimo `count` volte. Due
scorciatoie algebriche sfruttate dal semplificatore:

- `repeat_n(0, t) ≡ skip` — zero iterazioni non possono compiere alcun
  lavoro, quindi collassano.
- `repeat_n(1, t) ≡ t` — una singola iterazione coincide con il corpo;
  l'overhead del ciclo è osservabile solo per `n ≥ 2`.

#### `try` (`try { t }`) {#try-try-t}

Fallimento morbido. Esegue `body`; se fallisce, lo stato della prova
rimane invariato e `try` ha comunque successo. Si espande in `t || skip`.

```verum
try { norm_num } ; auto
```

Esegue `norm_num` se applicabile; altrimenti lascia invariato lo stato e
prosegue. Utile come prefisso «gradito ma non obbligatorio».

#### `solve` (`solve { t }`) {#solve-solve-t}

**Guardia di scarica totale.** Esegue `body`; se rimane aperto qualsiasi
goal, FALLISCE l'intera tattica. È il contratto più forte che un
combinatore possa dichiarare: si impegna a chiudere completamente il goal
focalizzato.

```verum
solve { intro ; auto }   // si impegna a chiudere completamente il goal
```

Legge algebrica: `solve { skip } ≡ fail` ogniqualvolta rimangano goal
non vuoti. Usate `solve` alle foglie della prova in cui vi aspettate una
scarica totale — se la vostra «automazione» lascia un goal aperto per
errore, `solve` lo segnala invece di lasciare che la prova abbia
silenziosamente successo a metà.

### Focus {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

Applica `body` a ogni goal aperto in modo indipendente. Fallisce se
`body` fallisce su un qualsiasi goal. Spesso abbinato a tattiche di
ramificazione:

```verum
split ; all_goals { auto }
```

Dopo che `split` produce due goal (`A` e `B`), `all_goals { auto }`
esegue `auto` su ciascuno.

`all_goals { skip } ≡ skip` — applicare `skip` a ogni goal è
operativamente un no-op.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

Si focalizza sull'`i`-esimo goal (a partire da 1). Esegue `body` solo su
quel goal; gli altri goal vengono conservati per dopo.

```text
split ; 1: { auto } ; 2: { ring }
```

Dopo che `split` produce due goal, esegue `auto` sul primo e `ring` sul
secondo.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

Si focalizza sul goal etichettato `label`. Le etichette dei goal
provengono dalle introduzioni `intro_as` / `case`.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

Quando `destruct h` produce due goal con nome (`left` e `right`),
ciascun gestore viene eseguito soltanto sul proprio ramo etichettato.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

Distribuisce i rami sui goal aperti uno a uno. Fallisce se il numero di
goal differisce dal numero di rami — la corrispondenza stretta è
intenzionale: scartare silenziosamente un ramo quando il numero di goal
è inferiore al previsto nasconde errori logici.

```verum
split ; [ auto ; ring ]
```

Il primo ramo gestisce il primo goal, il secondo ramo gestisce il
secondo. Se `split` ha prodotto tre goal anziché due, la tattica
fallisce immediatamente.

### Forward {#forward}

I combinatori in stile forward introducono fatti intermedi che il resto
della prova può citare per nome. Questo si contrappone al concatenamento
backward (`intro` / `apply`), che procede a ritroso dal goal.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

Introduzione di ipotesi in stile forward. Dimostra `T` tramite `proof`,
la lega come `h` e prosegue con il goal originale.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

Dopodiché, `h` è un'ipotesi citabile più avanti nella prova. Fallisce se
`proof` non scarica `T` — il nome associato entra nello scope solo in
caso di successo.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

Applicazione di lemma con istanziazione esplicita. Usata quando
l'inferenza di tipo non riesce a scegliere il testimone giusto. Gli
argomenti vengono sostituiti nelle variabili di tipo del lemma in ordine
di dichiarazione; un'arità errata fallisce immediatamente.

```text
apply add_comm with [a, b]
```

Equivalente nello spirito a `apply add_comm; instantiate(a); instantiate(b)`,
ma in una sola riga.

---

## Le 12 leggi algebriche {#the-12-algebraic-laws}

Il semplificatore di prove sfrutta queste identità per canonicalizzare
le espressioni di tattica prima della valutazione. Comprenderle è utile
quando si legge o si esegue il debug di un termine di prova — il
semplificatore potrebbe aver riscritto ciò che avete scritto.

| Legge | Enunciato |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

Ogni legge è collegata ai combinatori partecipanti nello schema JSON
riportato sotto.

:::note{title="Cosa significa &quot;vale&quot; per queste leggi"}
Otto delle dodici leggi hanno un predicato dedicato
(`check_andthen_left_identity` e affini in
`crates/verum_smt/src/tactic_laws.rs`) che le decide sull'uguaglianza
strutturale degli alberi di combinatori; le altre quattro vengono
esercitate tramite `normalize()`. Una suite di test unitari le copre
sulle tattiche primitive, e due di questi test fissano l'inventario
stesso — ovvero che `SIMPLIFIER_APPLIES` abbia esattamente dodici voci
e che ogni legge del catalogo vi compaia — così nessuna legge può
diventare silenziosamente solo documentazione.

Vengono verificate come **identità di regole di riscrittura sull'algebra
dei combinatori**, il livello al quale il semplificatore le consuma. Non
sono verificate automaticamente dalla macchina come equivalenze
semantiche sugli stati di prova: i combinatori di tattiche oggi non
hanno un corpus di prove lato Verum e `core/proof/tactics/` non contiene
alcun `theorem`.
:::

---

## Superficie CLI {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

Stampa ogni combinatore del catalogo canonico con un riepilogo della
semantica su una sola riga. L'output JSON fornisce uno schema stabile:

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

Senza `--category`, `count` è sempre 15. Con `--category <C>`, `count` è
la cardinalità di quella categoria. Le cinque categorie sommano a 15.

### `verum tactic explain <name>` {#verum-tactic-explain}

Documentazione completa per un singolo combinatore: firma, semantica,
esempio, leggi algebriche a cui questo combinatore partecipa (con
rendering `lhs ≡ rhs` e motivazione) e un `doc_anchor` stabile usato dal
generatore della documentazione.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

I nomi sconosciuti producono un codice di uscita diverso da zero:

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

Le 12 leggi algebriche canoniche come elenco strutturato. Ogni legge
referenziata da una voce di combinatore DEVE comparire in questo
inventario — il catalogo è l'unica fonte di verità sia per la pipeline
della documentazione sia per il semplificatore di prove.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## Albero dei mount della libreria standard {#standard-library-mount-tree}

La libreria standard di Verum include otto moduli tematici sotto
`core.proof.tactics`. Ciascun modulo esporta dichiarazioni `tactic` che
avvolgono i combinatori canonici in nomi specifici del dominio:

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

Un mount con glob porta l'intera libreria nello scope:

```verum
mount core.proof.tactics.*;
```

Per ogni tattica avvolta il combinatore sottostante è documentato in
questa pagina; per i wrapper stessi vedere il riferimento per modulo in
**[Riferimento → tattiche](/it/docs/reference/tactics)**.

---

## Comporre i propri combinatori {#composing-your-own-combinators}

Le tattiche definite dall'utente dichiarate con `tactic` sono di prima
classe — possono accettare altre tattiche come argomenti e chiamare
qualsiasi combinatore del catalogo:

```verum
// Scorciatoia specifica di dominio: prova ring, poi linarith, poi auto.
tactic algebra_try() {
    first { ring; linarith; auto }
}

// Variante di auto che risolve o fallisce.
tactic auto_solve() {
    solve { auto }
}

// Applica un lemma con al più due argomenti inferiti.
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

Il semplificatore applica le 12 leggi algebriche a ogni espressione di
tattica prima dell'esecuzione, quindi `algebra_try() ; skip` collassa
automaticamente in `algebra_try()`.

---

## Utilizzo in CI {#ci-usage}

Fissare la forma del catalogo è il gate CI standard:

```bash
# Blocca qualsiasi commit futuro che aggiunga/rimuova un combinatore
# senza aggiornare il resto della toolchain.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

Questo intercetta una classe di bug in cui la superficie delle tattiche
evolve senza che le pipeline del semplificatore o della documentazione
vengano aggiornate di conseguenza.

---

## Riepilogo del modello mentale {#mental-model-summary}

- Una **tattica** è una piccola istruzione per un singolo passo di
  prova.
- Un **corpo della prova** è una sequenza di tattiche che svuota lo
  stack dei goal aperti.
- Il **kernel** verifica ogni passo; le tattiche esterne al kernel non
  possono costruire teoremi falsi.
- Un **combinatore** compone tattiche: sequenziamento, scelta,
  iterazione, focalizzazione, concatenamento forward.
- Verum include 15 combinatori canonici e 12 leggi algebriche, tutti
  esposti tramite `verum tactic`.
- Il catalogo è l'unica fonte di verità — IDE / documentazione /
  semplificatore / CI leggono tutti da esso.

---

## Riferimenti incrociati {#cross-references}

- **[Verifica → DSL delle tattiche](/it/docs/verification/tactic-dsl)**
  — sintassi superficiale e semantica a livello di macro per *scrivere*
  tattiche personalizzate.
- **[Verifica → prove](/it/docs/verification/proofs)** — la grammatica
  del corpo della prova e il modo in cui le tattiche si relazionano al
  kernel.
- **[Riferimento → tattiche](/it/docs/reference/tactics)** —
  riferimento completo per singola tattica per ogni `tactic` in
  `core.proof.tactics.*`.
- **[Generatore auto-paper](/it/docs/tooling/auto-paper)** — utilizza il
  campo `doc_anchor` per collegamenti ipertestuali stabili tra formati.
- **[Redazione delle prove](/it/docs/tooling/proof-drafting)** — quando
  siete bloccati su un goal, chiedete al motore di suggerimento quale
  tattica applicare dopo.
- **[Riparazione delle prove](/it/docs/tooling/proof-repair)** — quando
  il kernel rifiuta una tattica, chiedete al motore di riparazione
  correzioni strutturate e classificate.
- **[Protocollo di tattiche LLM](/it/docs/tooling/llm-tactic)** — il
  ciclo fail-closed in stile LCF che consente agli LLM di proporre
  tattiche senza compromettere il perimetro di fiducia del kernel.
- **[Cache incrementale](/it/docs/tooling/incremental-cache)** — una
  volta accettata una prova, il suo hash di chiusura viene memorizzato
  nella cache così le esecuzioni successive saltano la riverifica del
  kernel.
