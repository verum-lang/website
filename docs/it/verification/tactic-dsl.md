---
sidebar_position: 6
title: "DSL delle tattiche"
description: "Documentazione di Verum: DSL delle tattiche."
locale: "it"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/it/docs/verification/tactic-dsl"
---

# DSL delle tattiche {#tactic-dsl}

> Una tattica è un piccolo programma che prende un obiettivo di prova
> e produce un termine del kernel — oppure zero o più obiettivi più
> piccoli. Il DSL delle tattiche di Verum è di prima classe e
> riflessivo: le tattiche sono scritte in Verum stesso (come
> `@tactic meta fn`), vedono gli obiettivi come dati ispezionabili ed
> emettono valori `CoreTerm` che il kernel valida.

Le tattiche integrate descritte in [Prove](./proofs.md) sono soltanto
il nucleo del DSL; tutto ciò che può scrivere un utente, può scriverlo
anche la libreria standard. Questa pagina è rivolta agli autori di
tattiche personalizzate — sviluppatori di librerie, integratori di
framework e chiunque abbia bisogno di uno schema di prova non incluso
nell'insieme standard.

:::note
Il DSL delle tattiche è componibile a più granularità: espressioni di
tattica di superficie (`auto; simp`), dichiarazioni `@tactic` per
tattiche con nome riutilizzabili e `@tactic meta fn` per tattiche
meta-programmate che ispezionano e manipolano la forma
dell'obiettivo. Il roundtrip quote/unquote è imposto strutturalmente
per termini proposizionali e del primo ordine; una quotazione più
ricca per i termini dipendenti (Π/Σ/Path) costituisce l'estensione
naturale.
:::

---

## 1. Il modello di esecuzione {#1-the-execution-model}

Una tattica viene eseguita nello **stadio 1** — lo stadio di
meta-programmazione. Viene eseguita durante la fase di ricerca della
prova di `verum verify`, dopo che il type checker ha elaborato
l'enunciato del teorema e prima che il kernel validi il termine di
prova.

```mermaid
flowchart LR
    A["Enunciato del teorema<br/>AST elaborato"] --> B["Orchestratore di ricerca delle prove"]
    B --> C["Runtime del DSL delle tattiche"]
    C --> D{"Output della tattica"}
    D -->|"un sotto-obiettivo"| B
    D -->|"più sotto-obiettivi"| B
    D -->|"chiuso"| E["Valore CoreTerm"]
    E --> F["Validazione del kernel"]
    F --> G["Teorema ammesso"]
```

Il runtime delle tattiche fornisce a ciascuna tattica:

- **Obiettivo.** L'obbligo di prova corrente: una `Proposition` più un
  elenco di assunzioni `Hypothesis`.
- **Contesto.** Informazioni di scope — parametri di tipo nello
  scope, predicati riflessi disponibili, assiomi di framework
  enumerabili.
- **Cache.** Una tabella di memoizzazione per i sotto-obiettivi già
  dimostrati (con ambito limitato a questa ricerca della prova).

La tattica restituisce uno di quattro esiti:

| Esito | Semantica |
|-------|-----------|
| `Closed(ct)` | La tattica ha trovato una prova. `ct` è un `CoreTerm` validato dal kernel. |
| `Subgoals(g)` | La tattica ha scomposto l'obiettivo in zero o più sotto-obiettivi. |
| `Unknown` | La tattica non si applica a questo obiettivo. Prova la successiva. |
| `Failed(r)` | La tattica si applica ma non può proseguire. `r` è una diagnostica. |

---

## 2. Scrivere una tattica {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspect; emit Subgoals or Closed
}
```

`meta fn` contrassegna la funzione come meta-programma di stadio 1.
`@tactic` la registra presso l'orchestratore di ricerca delle prove
in modo che diventi invocabile per nome in `proof by my_tactic`.

### 2.1 Introspezione dell'obiettivo {#2-1-goal-introspection}

Un `Goal` dispone di tre campi di accesso:

```verum
// Source: `core/math/tactics.vr`.
public type Goal is {
    /// The proposition to be proved.
    proposition: TacticProp,
    /// Local hypotheses in scope, keyed by name.
    hypotheses:  List<Hypothesis>,
    /// An optional display hint used by the interactive mode.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Questo blocco non corrispondeva alla libreria, in ogni campo"}
Riportava `prop: Proposition`, `hyps: List<Hypothesis>` e
`scope: ScopeInfo`. I nomi dichiarati sono `proposition`, `hypotheses`
e `label`; il tipo dichiarato è `TacticProp` (un newtype su `Int`, non
la ricca somma `Proposition` descritta di seguito); inoltre **`ScopeInfo`
non è dichiarato da nessuna parte** — né in `core/` né in questa
pagina — quindi un lettore che copiava il blocco si ritrovava un campo
riferito a un tipo inesistente. Analogamente `Hypothesis` ha due campi
(`name`, `hyp`), non tre, e non esiste alcun `HypSource`.

La somma `Proposition` mostrata nel blocco successivo è uno SCHIZZO DI
PROGETTO di una vista più ricca sulle proposizioni, non il tipo che
`Goal` trasporta attualmente. Leggila come la forma verso cui il DSL
si sta orientando; `TacticProp` è ciò che una tattica riceve oggi.
:::

`Proposition` è una vista discriminata su `CoreTerm`:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // propositional equality
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // escape hatch
```

`@quote` eleva un'espressione Verum in un `CoreTerm`:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` costruisce un `CoreTerm` che rappresenta `expr` con
le interpolazioni `?{…}` sostituite. `prop_eq` è un helper della
stdlib per l'uguaglianza strutturale sulle Proposition.

### 2.2 Emissione di sotto-obiettivi {#2-2-subgoal-emission}

Le tattiche strutturali scompongono l'obiettivo:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

L'elenco dei sotto-obiettivi viene consumato dall'orchestratore;
ciascun sotto-obiettivo viene poi dimostrato dallo script di tattica
rimanente.

### 2.3 Composizione {#2-3-composition}

Le tattiche si compongono tramite combinatori:

```verum
// Try each tactic in turn; first success wins.
proof by first(refl_if_identical, split_conjunction, smt)

// Apply first, then apply second to each resulting subgoal.
proof by split_conjunction; auto

// Apply until no further progress.
proof by repeat(split_conjunction)

// Apply at most N times.
proof by repeat(n: 5, simp)
```

I combinatori sono essi stessi tattiche. L'insieme integrato
(vedi [Prove](./proofs.md) §"Combinatori") può essere esteso.

### 2.4 Riscrittura {#2-4-rewriting}

Una tattica di riscrittura applica un lemma come riscrittura da
sinistra a destra:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Look up the lemma's statement.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Expect it to be an equality l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Find occurrences of lhs in the goal; replace with rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // nothing to rewrite
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

La funzione integrata `rewrite` di Verum è una specializzazione di
questo schema; le varianti definite dall'utente (unidirezionali, a
profondità limitata, condizionali) seguono la stessa ricetta.

---

## 3. Combinatori di tattiche: l'algebra {#3-tactic-combinators-the-algebra}

L'orchestratore tratta le tattiche come valori di tipo `Tactic` con
una piccola algebra:

```text
Tactic ::= atomic        -- any @tactic meta fn
        |  Tactic ; Tactic     -- sequence
        |  Tactic | Tactic     -- choice (first success wins)
        |  repeat(Tactic)
        |  try(Tactic)         -- never fails; Unknown on Failed
        |  all(Tactic)         -- apply to every subgoal
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → try second
        |  fail(msg: Text)     -- never succeeds
```

Valgono dodici leggi semantiche. Sono elencate una sola volta nel
[catalogo delle tattiche](/it/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
che è generato da `crates/verum_smt/src/tactic_laws.rs` — l'unica
fonte di verità da cui attingono il semplificatore, la CLI
`verum tactic laws` e `verum_verification::tactic_combinator`.

Due punti importanti quando si legge una tattica qui:

- L'elemento neutro è **`skip`**, non `ok`. `skip` è la ripetizione
  a 0 iterazioni della semplificazione identità.
- La composizione sequenziale e `orelse` formano ciascuna un monoide:
  `;` con elemento neutro `skip`, `||` con elemento neutro `fail`. È
  ciò che permette all'orchestratore di estrarre prefissi comuni e
  appiattire catene di alternative.

`tactic_laws::normalize()` è una riscrittura a punto fisso che
applica ogni legge in `SIMPLIFIER_APPLIES`, e ogni tattica utente
viene normalizzata attraverso di essa a tempo di compilazione — così
ciò che viene eseguito è la forma canonica, non ciò che hai scritto.

---

## 4. Tattiche della stdlib {#4-stdlib-tactics}

La stdlib distribuisce diverse famiglie di tattiche. Si trovano tutte
in `core.proof.tactics`:

| Famiglia | File | Scopo |
|----------|------|-------|
| `basic` | `basic.vr` | refl, assumption, intro, split, left, right. |
| `decision` | `decision.vr` | auto, smt, omega, ring, field, simp, blast. |
| `structural` | `structural.vr` | exists, witness, case, induction. |
| `cubical` | `cubical.vr` | transport, path, glue, hcomp. |
| `combinators` | `combinators.vr` | first, repeat, try, all, fail, orelse. |
| `scaffolding` | `scaffolding.vr` | have, show, suffices, let, obtain, calc. |
| `unfolding` | `unfolding.vr` | rewrite, unfold, reduce. |

Ogni file è revisionabile in modo indipendente. Le tattiche scritte
dagli utenti finiscono nei cog utente; le tattiche che meritano di
diventare «lo standard» passano attraverso il processo RFC della
stdlib.

---

## 5. Tattiche consapevoli degli assiomi di framework {#5-framework-axiom-aware-tactics}

Una tattica può citare un assioma `@framework` come proprio passo di
chiusura:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Emits the Baez-Dolan theorem as an asserted axiom.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

L'attributo `@framework` su una tattica è **ereditato** da ogni
teorema chiuso dalla tattica — vale a dire che qualsiasi teorema che
termini con `proof by g2_symmetry` trasporta la dipendenza di
framework `baez_dolan` nel proprio certificato. `verum audit
--framework-axioms --cone <mod>` la rileva automaticamente.

Vedi [Assiomi di framework](./framework-axioms.md) per il modello di
fiducia.

---

## 6. Diagnostica {#6-diagnostics}

### 6.1 Diagnostica di fallimento di una tattica {#6-1-tactic-failure-diagnostic}

Quando `Failed(reason)` si propaga fino in cima, l'errore di build
include la tattica che ha fallito e il suo obiettivo residuo:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

Le «tattiche successive suggerite» sono euristiche provenienti da
`tactic_heuristics.rs`; non è garantito che chiudano l'obiettivo —
sono punti di partenza per l'essere umano.

### 6.2 Telemetria {#6-2-telemetry}

`verum smt-stats --tactics` suddivide l'utilizzo per singola tattica:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Utile per decidere quali tattiche meritano impegno di ottimizzazione o
per notare quando l'uso di una nuova tattica indica un'adozione
diffusa.

---

## 7. Estendere l'orchestratore {#7-extending-the-orchestrator}

Per i rari casi in cui una singola `@tactic meta fn` non è
sufficiente (ad es. una ricerca coordinata in più passi che richiede
backtracking), puoi registrare un **fornitore di tattiche** — una
meta-funzione di stadio 1 che registra più tattiche a tempo di
compilazione:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

Il fornitore viene eseguito durante la fase di inizializzazione della
ricerca delle prove e le sue registrazioni sono visibili agli script di
tattiche successivi. Vedi [Metaprogrammazione → staging](../language/meta/staging.md)
per la semantica degli stadi.

---

## 8. Testare le tattiche {#8-testing-tactics}

Le tattiche sono testabili come qualsiasi altro codice Verum:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

I test delle tattiche vengono eseguiti nello stadio 1 (meta
esecuzione) tramite `verum test --meta`; non producono binari di
runtime.

---

## 9. Anti-pattern {#9-anti-patterns}

Cinque schemi da evitare quando si scrivono tattiche.

:::caution{title="Nessun linter segnala questi casi oggi"}
Nulla in `verum_smt` o `verum_verification` ispeziona un albero di
tattiche alla ricerca di queste forme, e `W501` non è in alcun
registro dei codici di errore. Ogni occorrenza di quella stringa nel
compilatore è un commento di documentazione in un unico file e indica
l'avviso di ripiego soft-fail — una diagnostica del tutto diversa:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — all three are ///
```
Leggi l'elenco come guida alla scrittura, non come qualcosa che il
compilatore intercetterà al posto tuo.
:::

1. **`repeat` illimitato senza controllo di progresso** — `repeat(smt)`
   può ciclare all'infinito su obiettivi sconosciuti. Limita sempre
   con `repeat(n: 10, smt)` oppure usa `try(repeat(smt))`.
2. **Tattica che dipende dai nomi assoluti delle ipotesi** — gli
   utenti rinominano le ipotesi; la tattica si rompe silenziosamente.
   Usa invece `hyps.find(|h| h.ty == expected_ty)`.
3. **Effetti collaterali da `@tactic meta fn`** — le meta-funzioni
   devono essere pure per definizione; qualsiasi I/O o mutazione è una
   violazione di staging. Il stage-checker rifiuta i corpi di
   tattiche impuri.
4. **Tattica senza diagnostica su `Failed`** — includi sempre una
   stringa di motivazione; il solo «failed» non è d'aiuto.
5. **Attributo `@framework` senza citazione** — una citazione vuota
   significa che il confine di fiducia non è enumerabile;
   `verum audit` segnala questo caso come regressione.

---

## 10. Primitive di meta-programmazione {#10-meta-programming-primitives}

Tre varianti di espressioni tattiche di meta-programmazione formano
il fondamento a tempo di compilazione della generazione di script di
prova in stile Ltac2:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

Non esiste alcuna abbreviazione con apice inverso: `` `(auto; simp) ``
non è un token riconosciuto dal lexer, e `quote { … }` è la forma che
la grammatica definisce e che `core/` usa in 105 file.

`Quote(t)` restituisce un valore di prima classe che rappresenta `t`
*senza* eseguirlo. L'handle può essere passato come argomento a una
tattica definita dall'utente, composto con altri handle o invocato in
seguito tramite `Unquote`. Alla compilazione il nodo Quote viene
compilato in un combinatore `skip_strategy()` — gli effetti
collaterali della tattica interna non scattano finché non viene
eseguito un Unquote corrispondente.

Contratto semantico: `Quote(t)` è `t`-inerte. Il solver non osserva
gli effetti di `t` fino a Unquote.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` inserisce la tattica interna nel contesto di prova
corrente e la esegue. L'invariante di roundtrip `Unquote(Quote(t)) ≡ t`
è imposto strutturalmente — `compile_tactic` esegue il pattern matching
su `Unquote(Quote(_))` ed elimina l'involucro intermedio, producendo un
output a livello di combinatori identico alla compilazione diretta di
`t`.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` cattura un'istantanea dell'espressione dell'obiettivo
corrente e restituisce un handle che le meta-tattiche possono
destrutturare, ispezionare o passare a un'altra meta-tattica. Le
tattiche successive che modificano l'obiettivo non aggiornano
retroattivamente l'istantanea — è un valore, non una vista.

---

## 11. Leggi algebriche e normalizzazione {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` fornisce le leggi algebriche a cui
obbedisce ogni combinatore più un semplificatore a punto fisso
`normalize()` convogliato attraverso `compile_tactic` sul percorso
critico. Ogni tattica compilata è in forma canonica nel momento in
cui raggiunge l'esecutore.

### 11.1 Le leggi {#11-1-the-laws}

| Legge | Enunciato |
|-------|-----------|
| L1 Identità sinistra di AndThen | `skip ; t ≡ t` |
| L2 Identità destra di AndThen | `t ; skip ≡ t` |
| L3 Associatività di AndThen | `(a;b);c ≡ a;(b;c)` (forma canonica: associata a destra) |
| L4 Identità sinistra di OrElse | `fail \| t ≡ t` |
| L5 Identità destra di OrElse | `t \| fail ≡ t` |
| L7 Svolgimento zero di Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Svolgimento uno di Repeat | `Repeat(t, 1) ≡ t` |
| L9 Idempotenza di OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Non** applicata: `t ; t ≡ t`. Gli effetti collaterali sulla traccia
del solver possono differire a ogni invocazione, quindi l'idempotenza
di AndThen non è sicura. L9 si applica soltanto ai Single foglia dove
la seconda invocazione non può mai essere eseguita in pratica (OrElse
va in cortocircuito in caso di successo).

### 11.2 Perché la normalizzazione è importante {#11-2-why-normalization-matters}

Una tattica scritta dall'utente `Seq(GoalIntro, body)` prima della
patch veniva compilata in `AndThen(skip, body)` e l'esecutore
dispacciava un passo skip nullo prima di `body`. Con normalize
collegato, ogni output di compilazione è associato a destra con le
identità skip/fail rimosse — la forma vista dall'esecutore è quella
scritta dall'utente.

### 11.3 Elementi neutri {#11-3-identity-elements}

  * `skip()` — Repeat a zero iterazioni di Simplify (ha successo, nessun effetto)
  * `fail()` — `Single(Custom("fail"))` (fallisce sempre)

`skip` e `fail` hanno intenzionalmente forme diverse perché sono gli
elementi assorbenti per monoidi *differenti* (rispettivamente AndThen
e OrElse).

---

## 12. Struttura della libreria di tattiche della stdlib {#12-stdlib-tactic-library-layout}

La libreria standard delle tattiche è organizzata in sette file
tematici sotto `core.proof.tactics`:

| File | Tattiche | Conteggio |
|------|----------|-----------|
| `basic.vr`       | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr`  | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr`     | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr`     | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr`        | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Totale: 51 tattiche dichiarate. `mount core.proof.tactics.*` importa
l'intera libreria; `mount core.proof.tactics.arithmetic.*` specifico
per argomento è idiomatico quando vuoi soltanto un sottoinsieme.

---

## 13. Registro dei pacchetti di tattiche {#13-tactic-package-registry}

Il registro dei pacchetti di tattiche a livello di cog associa i nomi
delle tattiche allo strato delle dipendenze anziché allo strato
intrinseco. Quattro classi di consumatori:

  1. **stdlib** (ambito `Stdlib`) — `core.proof.tactics.*`
  2. **progetto utente** (ambito `Project`) — dichiarazioni `@tactic`
     locali
  3. **cog importati** (ambito `ImportedCog`) — pacchetti di tattiche
     di terze parti
  4. **CLI di verifica** — ricerca dei nomi per ogni riferimento del
     DSL

### 13.1 Oscuramento {#13-1-shadowing}

Ordine di ricerca:

```
Project > ImportedCog (registration order) > Stdlib
```

Vince la prima corrispondenza. Una tattica locale al progetto oscura
sempre la stdlib o un cog importato con lo stesso nome. L'oscuramento
è esplicito, non accidentale — due cog importati che definiscono
entrambi `auto` non confliggono; il cog registrato per primo vince in
modo deterministico.

### 13.2 Registrazione duplicata {#13-2-duplicate-registration}

Registrare due volte la stessa coppia `(package, name)` fallisce con
`E701 duplicate_tactic_registration`. Registrare un pacchetto sotto
due ambiti differenti (ad es. una volta come `Project` e una come
`Stdlib`) fallisce con `E702 package_scope_conflict` — di solito un bug
di unione dei manifest.

---

## 14. Punti di estensione {#14-extension-points}

- **Pacchetti di tattiche tramite manifest dei cog**: `cog add @math/
  ring-proofs` collega automaticamente un pacchetto di tattiche
  importato nell'ambito `ImportedCog`.
- **Sintesi di tattiche guidata da SyGuS**: la strategia `synthesize`
  si estende dalla sintesi di corpi di funzione alla proposta di intere
  composizioni di tattiche.
- **Quote/unquote per tipi dipendenti**: la quotazione attuale
  supporta proposizioni e termini del primo ordine; una quotazione più
  ricca per i termini Π / Σ / Path rappresenta l'estensione naturale.
- **Profilazione delle tattiche**: flamegraph per singola tattica da
  un'esecuzione di prova, per identificare quali tattiche dominano il
  tempo di ricerca della prova.

---

## 11. Vedi anche {#11-see-also}

- [Prove](./proofs.md) — il riferimento delle tattiche integrate.
- [Kernel fidato](./trusted-kernel.md) — ciò che ogni tattica
  produce in ultima analisi.
- [Assiomi di framework](./framework-axioms.md) — il sistema di
  etichette di fiducia ereditato dalle tattiche.
- [Metaprogrammazione](../language/meta/overview.md) — il modello di
  esecuzione di stadio 1 che esegue le tattiche.
- [Riferimento → tattiche](../reference/tactics.md) — riferimento
  sintattico per i blocchi `proof by …`.
