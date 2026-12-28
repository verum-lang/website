---
sidebar_position: 10
title: Catalogo delle tattiche
description: "Tutte le tattiche integrate — firme, semantica e quando usare ciascuna."
locale: "it"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/it/docs/reference/tactics"
---

# Catalogo delle tattiche {#tactic-catalogue}

Le tattiche sono i verbi del DSL delle prove di Verum. Una tattica trasforma uno stato
di prova — zero o più obiettivi aperti, ciascuno con un contesto di ipotesi —
in un nuovo stato di prova. Un blocco `proof by T` ha successo quando `T` porta lo
stato di prova a zero obiettivi.

Questa pagina è il riferimento a ogni tattica **integrata**. Per la sintassi del DSL,
vedere [DSL delle prove](/it/docs/language/proof-dsl).

Grammatica:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Avvio rapido {#quick-start}

Chiudi automaticamente identità aritmetiche usando `proof by auto`
all'interno di dichiarazioni `theorem` insieme a una `fn main()`
eseguibile:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Tattiche banali {#trivial-tactics}

### `trivial` {#trivial}

Risolve obiettivi che sono veri per definizione: `true`, `0 <= 0`,
`forall x: Unit. x == ()` e semplici uguaglianze riflessive.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Chiude un obiettivo se corrisponde **esattamente** a una delle ipotesi correnti.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Chiude qualsiasi obiettivo se le ipotesi includono una contraddizione logica
(ad es. `h: False`, oppure `a > b` insieme ad `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Tattiche di introduzione {#introduction-tactics}

### `intro` {#intro}

Introduce una variabile o un'ipotesi dall'obiettivo:

- `forall x: T. P(x)` → `P(x)` con `x: T` nel contesto.
- `P -> Q` → l'obiettivo diventa `Q` con `h: P` nel contesto.

```text
// Obiettivo: forall n: Int. n == n
proof {
    intro n;
    // Ora: n: Int, obiettivo: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Ripete `intro` finché l'obiettivo non è più un `forall` o
un'implicazione. Una mossa iniziale frequente.

### `exact(term)` {#exact-term}

Fornisce il termine di prova esatto — usata quando il chiamante dispone di un testimone.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Applica un lemma o un'ipotesi. Confronta l'obiettivo con la conclusione
del lemma; le premesse rimanenti diventano nuovi sotto-obiettivi. Il backend delle tattiche
sostituisce gli stessi argomenti inferiti nella conclusione e in ogni premessa.
Solo i parametri dichiarati del lemma possono essere inferiti; i nomi di funzioni e predicati
restano fissi. Gli argomenti espliciti mantengono la loro struttura d'espressione e devono
corrispondere all'arità dichiarata. Non possono essere sostituiti da valori inferiti diversi
per far combaciare un obiettivo. I legami esistenziali non sono parametri di lemma
istanziabili universalmente.

```text
// Obiettivo: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Tattiche di semplificazione {#simplification-tactics}

### `simp` {#simp}

Semplificatore basato su riscrittura. Applica l'insieme integrato di lemmi di
semplificazione e le uguaglianze nell'ambito corrente fino al raggiungimento di
un punto fisso.

```text
proof by simp
```

`simp` è la prima cosa da provare per identità algebriche, contenitori banali
e lemmi della libreria standard.

Verum non dispone di sintassi di chiamata con argomenti nominali; per fornire
lemmi aggiuntivi alla semplificazione, usa `simp_with([lemma1, lemma2])`. Il
backend delle tattiche rifiuta `simp at hypothesis` finché non è in grado di
verificare la trasformazione di quella particolare ipotesi; non sostituisce
l'espansione o la semplificazione dell'obiettivo all'operazione richiesta.

### `unfold(name)` {#unfold-name}

Espande una definizione di un passo. Utile quando `simp` rifiuta a causa
dell'opacità:

```text
proof {
    unfold is_sorted;          // espande il predicato
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Riscrive l'obiettivo da sinistra a destra usando l'uguaglianza data (`rewrite`
o il suo alias breve `rw`). Per la riscrittura da destra a sinistra (inversa),
anteponi `<` al termine di uguaglianza (`rewrite < eq`). Una clausola opzionale
`at hyp` prende di mira un'ipotesi dove supportato dal backend delle prove:

```text
proof {
    rewrite add_comm(a, b);    // sostituisce `a + b` con `b + a`
    rewrite < add_zero(a);     // direzione inversa
    simp
}
```

## Tattiche aritmetiche {#arithmetic-tactics}

### `omega` {#omega}

Procedura di decisione per l'**aritmetica di Presburger** — aritmetica lineare
sugli interi con +, −, moltiplicazione per costante, <, ≤, =, ≠ e quantificatori.

Risolve:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

**Non** risolve obiettivi non lineari (`a * b == b * a` può fallire,
`a * a >= 0` fallisce). Usare `ring` per quelli.

### `ring` {#ring}

Decide le uguaglianze negli anelli commutativi — identità polinomiali in
`Int`, `Float`, `Rational` e anelli definiti dall'utente.

```verum
proof by ring          // per (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Come `ring` ma sui campi — consente la divisione per valori diversi da zero. Richiede
ipotesi che i denominatori siano diversi da zero.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Tattiche strutturali {#structural-tactics}

### `induction(target)` {#induction-target}

Il backend delle tattiche legacy supporta l'induzione sugli interi con segno. Crea
obblighi a zero, a `k + 1` per `k` non negativo e a `k - 1` per
`k` non positivo. Le precondizioni del teorema vengono sostituite in ciascun target;
non vengono concesse a un predecessore non correlato.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Ogni obbligo generato necessita di un ramo. Le prove scritte nei rami vengono verificate
indipendentemente dal fatto che l'obiettivo originale sia automaticamente decidibile. Un `have` deve
essere dimostrato a partire dal contesto effettivamente generato; non può inventare un'ipotesi
induttiva. I pattern con costruttori nominati, l'induzione strutturale generale, l'induzione
forte e l'induzione ben fondata richiedono eliminatori tipizzati verificati che
questo backend non fornisce ancora e vengono esplicitamente rifiutati.

### `cases(target)` {#cases-target}

Una tattica denominata può suddividere un parametro booleano o un'ipotesi disgiuntiva.
I casi strutturati utilizzano pattern letterali privi di legami oppure predicati espliciti.
Devono dimostrare la copertura delle guardie e stabilire la conclusione originale in
ogni ramo. I pattern con legami e costruttori richiedono evidenza tipizzata di
corrispondenza separata.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Ricerca strutturale pesante — prova `intro`, `cases`, `simp`,
`assumption` e un insieme limitato di applicazioni di lemmi. Ideale quando
`auto` non è abbastanza potente ma l'obiettivo è ancora proposizionale o
semplicemente quantificato.

## Automazione {#automation}

### `auto` {#auto}

Lo strumento principale. Compone `intros`, `simp`, `assumption`, `omega` e una
ricerca limitata sui lemmi nell'ambito corrente. È il comportamento predefinito quando nessuna tattica è
specificata da una funzione `@verify(formal)`.

`auto` non accetta **nessun parametro** — `tactic auto() { auto }`. Non esiste
alcuna impostazione `depth`, `lemmas` o `timeout` da passare, né alcuna forma di chiamata con
argomenti nominali nel linguaggio: `arg_list` in `grammar/verum.ebnf` è
un elenco di espressioni, quindi `auto(depth = 8)` analizza `depth = 8` come un
assegnamento e fallisce con `unbound variable: depth`.

Il modo della libreria di variare una tattica è una **tattica separata**, non un
contenitore di opzioni — `simp()` accanto a `simp_with(lemmas)`, `intro()` accanto a
`intro_as(name)`, `destruct(var)` accanto a `destruct_as(...)`. Per introdurre
lemmi aggiuntivi in una ricerca, nominarli:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Consegna l'obiettivo al livello SMT — un singolo adattatore o un portafoglio,
selezionato dal router. Vedere
[verification/smt-routing](/it/docs/verification/smt-routing).

```text
proof by smt
```

Anche `smt` non accetta parametri — `tactic smt() { smt }`. Backend,
logica e timeout sono una decisione del router, non un argomento di chiamata; vedere
[verification/smt-routing](/it/docs/verification/smt-routing) per ciò che
lo orienta.


## Teoria dei tipi cubica {#cubical-type-theory}

### `cubical` {#cubical}

Risolve uguaglianze mediante ragionamento cubico: `transport`, `hcomp` e
leggi di coerenza nella teoria dei tipi cubica. Necessaria per le prove che coinvolgono
cammini `HottPath<T>(a, b)`.

Vedere [verification/cubical-hott](/it/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Teoria delle categorie {#category-theory}

### `category_simp` {#categorysimp}

Semplifica diagrammi commutativi e identità categoriali. Conosce
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, le leggi dei funtori, le leggi delle monadi
e le leggi di aggiunzione.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

Dichiarata in `core.math.tactics` come `tactic category_law<C: Category>()`
(nessun parametro di valore). Esegue automaticamente il dispatch sull'obiettivo
categoriale — applicando le leggi di identità, associatività e dei
funtori/monadi senza accettare un argomento con il nome della legge.

### `descent_check` {#descentcheck}

Verifica che una costruzione su una categoria di ricoprimenti sia coerente — usata
in contesti di verifica in teoria dei fasci e degli schemi.

## Combinatori {#combinators}

### `;`  (sequenziamento) {#sequencing}

Esegue le tattiche in ordine. Idioma comune:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Se `t` fallisce (lascia gli obiettivi invariati o produce un errore), esegue invece `t2`.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Abbreviazione di `try { t } else { trivial }` — non fallisce mai, anche se `t`
non ha fatto nulla.

### `repeat { t }` e `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` applica `t` finché smette di fare progressi
(`TacticExpr::Repeat(Heap<TacticExpr>)`). La forma limitata `repeat(n) { t }`
è riservata in `grammar/verum.ebnf` e non è ancora accettata da
`verum_fast_parser` né dal valutatore delle tattiche.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Prova ciascuna `t_i` in ordine; vince la prima che ha successo. Se tutte
falliscono, `first` fallisce.

```text
proof by first {
    omega ;         // economica, spesso funziona
    ring ;
    smt             // ultima risorsa pesante
}
```

### `all_goals { t }` {#allgoals-t}

Applica `t` a ciascun sotto-obiettivo generato dalla tattica precedente:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

La forma non indicizzata implementata applica `t` all'obiettivo attivo. La selezione
indicizzata su uno stack esplicito di obiettivi non è supportata da questa superficie di
tattiche; non fare affidamento su `focus(i)` per selezionare un ramo. Usare corpi `case`
espliciti verificati quando i rami richiedono evidenze diverse.

## Tattiche definite dall'utente {#user-defined-tactics}

:::caution{title="Il corpo di tactic viene analizzato sintatticamente ma non controllato"}

La risoluzione dei nomi e il type checking non entrano nel corpo di una
`tactic`. Le stesse due righe vengono rifiutate dentro `fn` e accettate
dentro `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Vengono rilevati solo i danni sintattici — il parser entra effettivamente nel corpo. Quindi un
`verum check` pulito su un file contenente una tattica non dice nulla su
cosa faccia riferimento il corpo della tattica o se i suoi tipi tornino. Leggere i
corpi in questa pagina come illustrazioni della forma e non aspettarsi alcun
aiuto dal compilatore quando si scrivono i propri.

:::

`tactic name<generics>(params) { body }` dichiara una tattica che
compone tattiche integrate e definite dall'utente. Le tattiche sono polimorfiche,
tipizzate e strutturate — possono accettare parametri tipizzati con valori predefiniti,
variabili di tipo aperte e costruire la loro ricerca della prova con `let`, `match`,
`if` e `fail` oltre ai consueti combinatori.

### Forma minimale {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Tattiche generiche {#generic-tactics}

Le tattiche possono essere parametrizzate tramite tipi — essenziale per scrivere una volta sola e
applicare su ogni modello di una teoria:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Gli argomenti di tipo vengono passati tra parentesi angolari nei punti di chiamata:
`category_law<C>()`, `functor_law<F.Source>()`.

### Parametri tipizzati {#typed-parameters}

I parametri accettano sia le forme classiche di *kind* (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) sia qualsiasi tipo concreto. Un
valore predefinito opzionale viene fornito con `= expr`:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle non è una metafunzione registrata"}

`@llm_oracle` non è registrato in `verum_ast::meta_fn::REGISTRY`. In posizione
ordinaria di espressione, chiamare una `@name(...)` sconosciuta viene rifiutato
con `error<E0410>: unknown meta-function`. All'interno del corpo di una `tactic`
(come `core/math/tactics.vr`, che utilizza `TacticProp`), il corpo viene
analizzato sintatticamente senza controllo dei tipi. Leggere il blocco precedente
come la forma prevista di una tattica oracolo; la tabella dei kind dei parametri
qui sotto resta invariata.
:::

| Kind del parametro | Significato                                                        |
|--------------------|--------------------------------------------------------------------|
| `Expr`             | Qualsiasi espressione — legata così com'è, sostituita nel corpo    |
| `Type`             | Un'espressione di tipo                                             |
| `Tactic`           | Una tattica di ordine superiore (una tattica che accetta tattiche) |
| `Hypothesis`       | Un identificatore semplice che si riferisce a un'ipotesi in ambito |
| `Int`              | Un letterale intero                                                |
| `Prop`             | Una proposizione di prima classe                                   |
| *qualsiasi tipo*   | Parametro tipizzato arbitrario — `Float`, `List<T>`, `Maybe<U>`, … |

### Corpi strutturati delle tattiche {#structured-tactic-bodies}

I corpi delle tattiche non sono soltanto sequenze di combinatori — possono propagare
stato locale e diramare sui valori:

- `let name: T = expr;` — legame locale, analogo al monadico `let x ← …` di
  Lean. Il valore legato è disponibile al resto della sequenza di tattiche.
- `match scrutinee { P => tactic, … }` — diramazione guidata da pattern;
  ciascun ramo è un'espressione tattica completa.
- `if cond { t1 } else { t2 }` — esecuzione condizionale della tattica.
- `fail("reason")` — interrompe questo ramo di prova con una diagnostica; alimenta
  i combinatori `try`/`first` contenitori per il recupero.

### Grammatica {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Promemoria: quale tattica scegliere {#cheat-sheet-when-to-reach-for-which}

| Tipo di obiettivo                           | Primo tentativo | Alternativa        |
|---------------------------------------------|-----------------|--------------------|
| Uguaglianza banale                          | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| Aritmetica lineare sugli interi             | `omega`         | `smt`              |
| Identità polinomiale                        | `ring`          | `field`, `smt`     |
| Induzione su interi con segno               | `induction`     | `auto` su ogni obbligo generato |
| Divisione in casi una tantum                | `cases`         | `blast`            |
| Riscrittura tramite un lemma noto           | `rewrite`       | `simp_with([...])` |
| Espansione di una definizione nominata      | `unfold`        | `simp`             |
| Sconosciuto — teoria SMT generale           | `smt`           | `auto`             |
| Cammino cubico / HoTT                       | `cubical`       | —                  |
| Legge di categoria / funtore / monade       | `category_simp` | `category_law`     |
| "Ho un testimone"                           | `exact`         | `apply`            |
| "Elimina quantificatori universali e implicazioni" | `intros` | `auto`             |
| Non so — lascia provare il motore           | `auto`          | `smt`, `blast`     |

## Vedi anche {#see-also}

- **[DSL delle prove](/it/docs/language/proof-dsl)** — dichiarazioni di
  `theorem`/`lemma`/`axiom`, `calc`, prove strutturate.
- **[verification/smt-routing](/it/docs/verification/smt-routing)** — come
  `smt` sceglie tra un singolo adattatore e un portafoglio.
- **[verification/cubical-hott](/it/docs/verification/cubical-hott)** —
  la tattica `cubical` in dettaglio.
- **[cookbook/calc-proofs](/it/docs/cookbook/calc-proofs)** — esempi di
  catene `calc`.
