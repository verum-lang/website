---
sidebar_position: 6
title: "DSL delle tattiche"
description: "Documentazione di Verum: DSL delle tattiche."
locale: "it"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/it/docs/verification/tactic-dsl"
---

# DSL delle tattiche {#tactic-dsl}

> Una tattica è una strategia di prova strutturata che trasforma o chiude
> un obiettivo di prova. Il DSL delle tattiche di Verum è integrato
> direttamente nella grammatica tramite la parola chiave `tactic`, si
> compone attraverso uno strato di combinatori algebrici e include una
> libreria standard di 56 tattiche distribuite in otto moduli tematici
> sotto `core.proof.tactics`.

Le tattiche integrate descritte in [Prove](./proofs.md) costituiscono le
primitive del DSL; le librerie utente e la libreria standard costruiscono
strategie di livello superiore esattamente sulla stessa superficie. Questa
pagina tratta le dichiarazioni `tactic` personalizzate, i tipi dello stato
di prova, l'algebra dei combinatori, le primitive di metaprogrammazione e
l'organizzazione della libreria standard.

:::note{title="Forme superficiali e confine di fiducia"}
Le tattiche personalizzate si dichiarano con la parola chiave `tactic`
(`tactic name(...) { ... }`), non come attributi. Tutte le tattiche —
integrate, della libreria standard e scritte dall'utente — risiedono al di
fuori della base di calcolo fidata di Verum: qualsiasi termine di prova
costruito da una tattica viene riverificato da `verum_kernel`, e le
tattiche supportate da SMT restano soggette al confine di fiducia del
risolutore (`replay_smt_cert` restituisce
`Err(KernelError.UnsupportedSmtCertificate)` anziché ammettere tracce opache
del risolutore come derivazioni del kernel).
:::

---

## Avvio rapido — tattiche personalizzate e teoremi verificati {#quick-start}

Dichiara combinatori di tattiche riutilizzabili con la parola chiave `tactic`
accanto ai teoremi `@verify(formal)` scaricati dalle tattiche integrate (`auto`,
`omega`, `cases`, `refl`, `apply`):

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Esegui `verum verify` per effettuare il type-checking della dichiarazione della
tattica e scaricare il teorema attraverso il risolutore e il kernel di prova:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Confine attuale di espansione delle tattiche"}
Le dichiarazioni `tactic` definite dall'utente vengono analizzate sintatticamente,
verificate nei tipi e compilate tramite `compile_tactic` / `tactic_laws::normalize()`.
L'invio diretto nella ricerca delle prove di tattiche personalizzate con nome da
`proof by custom_tactic()` è ancora in fase di integrazione in `verum verify`;
oggi usa le tattiche integrate (`auto`, `omega`, `cases`, `refl`, `apply`) per
scaricare gli obblighi end-to-end.
:::

---

### Esempio di tattica eseguibile {#runnable-tactic-example}

Esegui un file autonomo il cui teorema viene chiuso dalla tattica integrata `auto` insieme a una funzione `main` eseguibile:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. Il modello di esecuzione {#1-the-execution-model}

Una tattica viene eseguita durante la fase di ricerca delle prove di
`verum verify`, dopo che il type checker ha elaborato l'enunciato del
teorema e prima della validazione del termine di prova.

```mermaid
flowchart LR
    A["Enunciato del teorema<br/>AST elaborato"] --> B["Parser delle tattiche<br/>TacticExpr"]
    B --> C["compile_tactic +<br/>tactic_laws::normalize"]
    C --> D["Esecutore<br/>TacticCombinator"]
    D -->|sotto-obiettivi| D
    D -->|termine di prova| E["Validazione del kernel"]
    E --> F["Teorema verificato"]
```

Le espressioni di tattica superficiali (`grammar/verum.ebnf` `tactic_expr`)
vengono analizzate in `verum_ast::decl::TacticExpr` (distinto dalla
rappresentazione interna `verum_smt::user_tactic::TacticExpr`), compilate
in alberi `TacticCombinator` tramite `compile_tactic` e normalizzate
mediante `verum_smt::tactic_laws::normalize()` prima dell'esecuzione.

A livello della libreria standard di Verum (`core.math.tactics`),
l'esecuzione delle tattiche è modellata tramite `ProofState` e
`TacticResult`:

| Variante | Semantica |
|---|---|
| `TacticResult.Success { remaining_goals }` | La tattica è riuscita; una lista `remaining_goals` vuota chiude la prova, mentre gli elementi non vuoti rappresentano sotto-obiettivi aperti. |
| `TacticResult.Failure { reason }` | La tattica non è riuscita a chiudere o far avanzare l'obiettivo; `reason` contiene il testo diagnostico. |

---

## 2. Scrivere una tattica {#2-writing-a-tactic}

### 2.1 Grammatica della dichiarazione {#2-1-declaration-grammar}

Le tattiche personalizzate si dichiarano con la parola chiave `tactic`
(`tactic_decl` in `grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // let bindings, if/else, match, fail(...), and tactic expressions
}
```

I parametri accettano sia i tipi specifici del DSL delle tattiche
(`Expr`, `Type`, `Tactic`, `Hypothesis`, `Int`, `Prop`) sia tipi Verum
concreti arbitrari (come `Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`),
con valori predefiniti opzionali.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Le tattiche polimorfe parametrizzate possono vincolare i parametri di tipo
e comporre altre tattiche dotate di nome:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

All'interno del blocco di prova di un teorema, invoca le tattiche
personalizzate per nome (con argomenti di tipo opzionali e parentesi):

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Tipi dello stato di prova e dell'obiettivo (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

La libreria standard espone il modello dati dello stato di prova in
`core/math/tactics.vr`:

```verum
// Source: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Le funzioni helper in `core.math.tactics` manipolano direttamente
`ProofState`:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — costruisce uno
  stato di prova iniziale a partire dalle proposizioni di livello
  superiore.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — applica una funzione di tattica che trasforma lo stato.
- `all_solved(state: ProofState) -> Bool` — restituisce `true` quando
  `state.goals` è vuoto.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — inserisce in testa un'ipotesi locale all'obiettivo focalizzato.
- `close_goal(state: ProofState) -> ProofState` — rimuove l'obiettivo
  focalizzato dopo lo scarico.

### 2.3 Flusso di controllo all'interno dei blocchi di tattica {#2-3-control-flow-inside-tactic-blocks}

I corpi dei blocchi di tattica (`tactic_stmt` in `grammar/verum.ebnf`)
supportano binding `let` locali, catene `if`/`else`, smistamento `match` e
uscite esplicite `fail(expr)`:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle non è una meta-funzione registrata"}
`@llm_oracle` non è registrata in `verum_ast::meta_fn::REGISTRY`. Nella normale
posizione di espressione, la chiamata a una `@name(...)` sconosciuta viene
rifiutata con `error<E0410>: unknown meta-function`. All'interno di un corpo
`tactic`, il corpo viene analizzato senza il controllo delle meta-funzioni in
posizione di espressione; leggi il blocco sopra come la forma prevista di una
tattica oracolo piuttosto che come un oracolo eseguibile a runtime.
:::

### 2.4 Composizione e combinatori {#2-4-composition-and-combinators}

Le tattiche si compongono con i combinatori a blocco e a lista definiti da
`grammar/verum.ebnf` (`tactic_expr`):

```verum
// Tenta le alternative in ordine; vince il primo successo (la forma a blocco usa `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// La forma a lista usa `,` tra parentesi quadre.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Composizione sequenziale: applica la prima, poi applica la seconda ai sotto-obiettivi.
tactic split_and_close() {
    split; auto
}

// Tenta con ripiego esplicito.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Ripete fino al punto fisso (`repeat(n)` è riservato in grammar/verum.ebnf
// e non ancora accettato da verum_fast_parser).
tactic simplify_loop() {
    repeat { simp }
}

// Applica a ogni obiettivo aperto rimanente, oppure focalizza l'obiettivo attivo (`focus(n)`
// è riservato in grammar/verum.ebnf e non ancora accettato da verum_fast_parser).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Combinatori di tattiche: l'algebra {#3-tactic-combinators-the-algebra}

Internamente, `compile_tactic` abbassa le espressioni di tattica
superficiali in alberi `TacticCombinator` (`Single`, `AndThen`, `OrElse`,
`Repeat`, `TryFor`, `WithParams`, `IfThenElse`, `ParOr`).

Dodici leggi semantiche governano questi combinatori. L'elenco completo
risiede nel
[catalogo delle tattiche](/it/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
supportato da `crates/verum_smt/src/tactic_laws.rs` — l'unica fonte di
verità letta dal semplificatore, dalla CLI `verum tactic laws` e da
`verum_verification::tactic_combinator`.

Due identità algebriche sono particolarmente importanti:

- L'elemento neutro per la composizione sequenziale (`;`) è **`skip`**
  (una ripetizione a zero iterazioni di `Simplify`: riesce senza alcun
  effetto).
- L'elemento neutro per l'alternativa (`|`) è **`fail`**
  (`Single(Custom("fail"))`: fallisce sempre).

La composizione sequenziale `(; , skip)` e l'alternativa `(| , fail)`
formano ciascuna un monoide, consentendo la normalizzazione canonica senza
alterare la semantica della prova.

---

## 4. Leggi algebriche e normalizzazione {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` è un semplificatore a punto fisso
invocato su ogni risultato `Ok` di `compile_tactic`. Quando una tattica
compilata raggiunge l'esecutore, l'associazione a destra e l'eliminazione
degli elementi neutri sono già state eseguite.

### 4.1 Leggi fondamentali di riscrittura {#4-1-core-rewrite-laws}

| Legge | Enunciato |
|---|---|
| L1 Identità sinistra di AndThen | `skip ; t ≡ t` |
| L2 Identità destra di AndThen | `t ; skip ≡ t` |
| L3 Associatività di AndThen | `(a ; b) ; c ≡ a ; (b ; c)` (forma canonica associata a destra) |
| L4 Identità sinistra di OrElse | `fail \| t ≡ t` |
| L5 Identità destra di OrElse | `t \| fail ≡ t` |
| L6 Associatività di OrElse | `(a \| b) \| c ≡ a \| (b \| c)` (forma canonica associata a destra) |
| L7 Svolgimento zero di Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Svolgimento uno di Repeat | `Repeat(t, 1) ≡ t` |
| L9 Idempotenza di OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Non** semplificata: `t ; t ≡ t`. Gli effetti collaterali sulla traccia del
risolutore e i contatori delle statistiche possono differire tra
invocazioni ripetute, quindi l'idempotenza di AndThen è omessa
deliberatamente. La legge L9 si applica soltanto alle tattiche foglia
`Single`, dove la valutazione a cortocircuito garantisce che il secondo
ramo non venga mai eseguito se il primo ha successo.

### 4.2 Perché la normalizzazione è importante {#4-2-why-normalization-matters}

Nodi di metaprogrammazione come `Quote` e `GoalIntro` vengono compilati in
passi `skip` allo strato dei combinatori. Eseguire `normalize()` dentro
`compile_tactic` elimina i wrapper ridondanti `AndThen(skip, body)` e
produce alberi di combinatori canonici deterministici in modo che tattiche
strutturalmente equivalenti risultino uguali tra pacchetti diversi.

---

## 5. Primitive di metaprogrammazione {#5-meta-programming-primitives}

Quattro meta-tattiche della libreria standard risiedono in
`core/proof/tactics/meta.vr` e mappano sulle varianti `Quote`, `Unquote` e
`GoalIntro` di `verum_smt::user_tactic::TacticExpr`:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` cattura un'espressione di tattica come valore di prima
classe senza eseguirla. (Nel lexer non esiste alcuna abbreviazione con
apici inversi; `quote { ... }` è la forma prevista dalla grammatica.) Alla
compilazione, `Quote(t)` viene abbassato a `skip()`: gli effetti della
tattica interna non scattano finché un `unquote` corrispondente non la
esegue.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` inserisce una tattica quotata nel contesto di prova
corrente e la esegue. L'invariante di roundtrip `Unquote(Quote(t)) ≡ t` è
imposto strutturalmente da `compile_tactic`, che rimuove direttamente i
wrapper ridondanti quote/unquote.

### 5.3 `goal_intro` e `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` acquisisce un'istantanea dell'obiettivo di prova corrente in
un handle locale che può essere ispezionato o passato a tattiche ausiliarie;
`hypotheses_intro` acquisisce un'istantanea dell'elenco delle ipotesi
locali. Le tattiche successive che trasformano lo stato di prova non mutano
retroattivamente un'istantanea precedente.

---

## 6. Prove e tattiche consapevoli degli assiomi di framework {#6-framework-axiom-aware-tactics}

Posiziona gli attributi `@framework(id, "citation")` sulle dichiarazioni
`axiom`, `theorem`, `lemma` o `corollary` (`verum_fast_parser` al momento
scarta gli attributi esterni sugli elementi `tactic`, e
`verum audit --framework-axioms` ispeziona le dichiarazioni `Theorem`,
`Lemma`, `Corollary` e `Axiom`):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

L'identificatore di framework in `@framework(id, "citation")` è un
identificatore non racchiuso tra virgolette (non un letterale stringa). Per
ispezionare ogni citazione di framework nel progetto e tracciare quali
teoremi dipendono da un dato assioma, esegui:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Consulta [Assiomi di framework](./framework-axioms.md) per il modello di
fiducia e le regole di citazione.

---

## 7. Diagnostica e profilazione {#7-diagnostics-and-profiling}

### 7.1 Diagnostica dei fallimenti delle tattiche {#7-1-tactic-failure-diagnostics}

Quando una tattica non riesce a chiudere un obiettivo, il verificatore
segnala il passo di tattica fallito insieme all'obiettivo residuo e alle
ipotesi nello scope:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Profilazione del tempo di verifica {#7-2-profiling-verification-time}

Usa `--profile-obligation` per ispezionare il tempo di verifica per
singolo obbligo (inclusi prove di teoremi e controlli sui contratti) e
`verum smt-stats` per le statistiche aggregate del risolutore e per teoria:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Pacchettizzazione modulare delle tattiche {#8-modular-tactic-packaging}

Per condividere una famiglia di tattiche specifiche di dominio tra moduli o
cog, dichiara elementi `tactic` parametrizzati in un modulo dedicato e
riesportali con `public mount`:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

I moduli a valle montano l'intera famiglia con
`mount my_cog.ring_tactics.*;`, esattamente come `core.proof.tactics`
riesporta i propri otto sottomoduli.

---

## 9. Testare le tattiche {#9-testing-tactics}

Collauda le funzioni helper sullo stato di prova con normali funzioni
`@test` ed esercita le dichiarazioni `tactic` personalizzate su
dichiarazioni `theorem` rappresentative:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Esegui i test unitari con `verum test` (filtrando con `--filter`) e
verifica i teoremi scaricati tramite tattiche con `verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Linee guida di scrittura {#10-authoring-guidelines}

Mantieni le tattiche personalizzate prevedibili e manutenibili seguendo
cinque regole pratiche:

1. **Proteggi i cicli `repeat`.** Un `repeat { smt }` illimitato può
   ciclare su obiettivi indecidibili; preferisci passi di semplificazione
   terminanti oppure racchiudi i passi fallibili in
   `try { ... } else { ... }` (nota che la forma limitata `repeat(n)` è
   riservata nell'EBNF e non ancora analizzata dal parser).
2. **Evita nomi fragili di ipotesi.** Gli utenti rinominano i binding
   locali; preferisci tattiche che cercano in base alla forma della
   proposizione (`assumption`, `contradiction`, `rewrite`) anziché
   codificare nomi di variabili locali.
3. **Mantieni pure le tattiche.** Le tattiche vengono eseguite durante
   l'elaborazione e la ricerca della prova; non fare affidamento su I/O
   esterno o stato mutabile nascosto.
4. **Fornisci motivazioni di fallimento chiare.** Quando invochi
   `fail(...)`, includi il prerequisito mancante o la forma dell'obiettivo
   non supportata affinché i chiamanti possano agire sulla diagnostica.
5. **Cita sempre gli assiomi di framework.** Ogni marcatore
   `@framework(id, "citation")` deve contenere una stringa di citazione non
   vuota; i marcatori malformati fanno fallire
   `verum audit --framework-axioms`.

---

## 11. Struttura della libreria standard delle tattiche {#11-stdlib-tactic-library-layout}

La libreria standard delle tattiche (`core/proof/tactics/`) è organizzata
in **otto** file tematici che dichiarano **56** tattiche (tutte
riesportate pubblicamente da `core/proof/tactics/mod.vr`):

| File | Tattiche | Conteggio |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Totale: **56 tattiche dichiarate** in **8 file**.
`mount core.proof.tactics.*;` porta in scope l'intera libreria; importazioni
mirate per argomento come `mount core.proof.tactics.arithmetic.*;` sono
idiomatiche quando serve una sola famiglia.

Ulteriori tattiche specifiche di dominio — algebriche, categoriali e HoTT —
(`ring_law`, `field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`, `topos_simp`,
`homotopy`, `oracle`, `norm_num`, `decide`, `assumption`, `contradiction`)
risiedono inoltre in `core.math.tactics`.

---

## 12. Registro dei pacchetti di tattiche {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` associa i nomi delle
tattiche al livello delle dipendenze tra cog anziché come intrinseci
codificati nel compilatore. Serve quattro ambiti di consumo:

1. **Libreria standard (`Stdlib` scope)** — `core.proof.tactics.*`.
2. **Progetto utente (`Project` scope)** — dichiarazioni `tactic` locali
   nei file `.vr` del progetto corrente.
3. **Cog importati (`ImportedCog` scope)** — pacchetti di tattiche di
   terze parti aggiunti al manifest del progetto (ad es. tramite
   `verum deps add <package>`).
4. **CLI del verificatore** — risoluzione dei nomi per i riferimenti alle
   tattiche negli script di prova.

### 12.1 Oscuramento {#12-1-shadowing}

La ricerca esplora gli ambiti secondo un ordine deterministico di precedenza:

```text
Project > ImportedCog (ordine di registrazione) > Stdlib
```

Vince la prima corrispondenza. Una tattica locale del progetto oscura una
tattica di un cog importato o della libreria standard con lo stesso nome,
e tra i cog importati vince deterministicamente il pacchetto registrato per
primo.

### 12.2 Registrazione duplicata e conflitti di ambito {#12-2-duplicate-registration-and-scope-conflicts}

Registrare due volte la stessa coppia `(package, name)` restituisce
`E701 duplicate_tactic_registration`. Registrare un pacchetto sotto due
ambiti diversi (ad esempio una volta come `Project` e una volta come
`Stdlib`) restituisce `E702 package_scope_conflict`.

---

## 13. Vedi anche {#13-see-also}

- [Prove](./proofs.md) — tattiche integrate e sintassi delle prove strutturate.
- [Strumenti → Catalogo delle tattiche](../tooling/tactic-catalogue.md) — le
  12 leggi algebriche dei combinatori e i sottocomandi CLI `verum tactic`.
- [Kernel fidato](./trusted-kernel.md) — le regole del kernel che
  verificano i termini di prova nativi.
- [Assiomi di framework](./framework-axioms.md) — citazioni esplicite di
  fiducia sottoposte ad audit su un corpus.
- [Riferimento → tattiche](../reference/tactics.md) — riferimento
  sintattico per i blocchi `proof by …`.
