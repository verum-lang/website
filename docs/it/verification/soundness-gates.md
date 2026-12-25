---
sidebar_position: 30
title: "Gate di solidità nella validazione delle prove"
description: "Documentazione di Verum: Gate di solidità nella validazione delle prove."
locale: "it"
canonicalId: "verification/soundness-gates"
canonicalSha256: "96312dd90a122c86"
slug: "/it/docs/verification/soundness-gates"
---

# Gate di solidità nella validazione delle prove {#soundness-gates-in-proof-validation}

Il validatore delle prove (`verum_verification::proof_validator`) si
colloca tra i termini di prova forniti dall'utente e il kernel. Il
suo compito è trasformare ogni percorso del tipo «fidati dell'utente»
in un gate di verifica esplicito che accetti una prova per una
ragione reale oppure la rifiuti con una diagnostica. Questa pagina
elenca i gate di solidità che proteggono ciascuna regola di prova,
cosa accade quando un gate scatta e come estendere l'insieme dei gate
quando si aggiunge una nuova regola.

:::note{title="Due livelli distinti di gate"}
I gate documentati qui sono i **gate di `proof_validator`** — il
checker ad alto livello dell'albero di prova che elabora tattiche e
prove strutturate scritte dall'utente in termini verificabili dal
kernel.

Esiste un **secondo** livello di gate di solidità all'interno del
kernel fidato stesso (`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`): le quattro correzioni
DEFECT (η-completezza, overflow degli universi, `whnf` limitato da
fuel, il-tipo-dichiarato-è-un-tipo), il gate `Neutral::NStuck` per
App di una non-funzione e il contratto di accordo unanime imposto dal
[differenziale a tre kernel](../architecture/three-kernel-differential.md).
Un bug in uno qualsiasi dei due livelli viene intercettato in modo
indipendente — i due livelli insieme realizzano l'intera pipeline di
solidità.
:::

La regola architetturale valida per ogni gate è sempre la stessa: **il
validatore non fa mai avanzare lo stato a partire da un termine di
prova a meno che il termine non corrisponda strutturalmente
all'obiettivo che dichiara di scaricare**. La somiglianza sintattica
non è una prova di una proprietà matematica; una forma condivisa sotto
l'operatore sbagliato non è uguaglianza.

## Catalogo dei gate {#catalogue-of-gates}

### `apply` — regole di inferenza definite dall'utente {#apply-user-defined-inference-rules}

Percorso: `validate_apply` → `apply_inference_rule` → ramo catch-all.

Il ramo catch-all passa attraverso `lookup_registered_rule`, che legge
`self.inference_rules` popolato tramite
`register_inference_rule(name, premises, conclusion)`. Non esiste
**alcun ripiego** su «fidati dell'utente» quando il nome della regola
è sconosciuto: il gate restituisce
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
con un suggerimento che indica `register_inference_rule` come
rimedio.

Il controllo di arità avviene nello stesso gate: l'utente deve fornire
esattamente il numero di premesse dichiarato dallo schema della regola,
altrimenti `"rule '<name>' expects N premises, got M"`.

### `forall_elim` / `exists_intro` — regole dei quantificatori {#forallelim-existsintro-quantifier-rules}

Percorso: `apply_inference_rule` → rami `"forall_elim" | "univ_elim"` e
`"exists_intro" | "exist_intro"`.

Il gate `forall_elim` richiede che `premises[0]` sia sintatticamente
`ExprKind::Forall { .. }`. Il gate `exists_intro` richiede che la
conclusione attesa sia sintatticamente `ExprKind::Exists { .. }`.
Senza questi gate, entrambe le regole accettavano qualsiasi premessa +
qualsiasi risultato atteso, replicando la falla di solidità del ramo
catch-all.

Il matching di ordine superiore completo (verificare che atteso =
body[x := t] per qualche t) è tracciato separatamente; gli attuali
gate di forma intercettano l'uso improprio comune dell'applicazione di
queste regole a termini non quantificati.

### `Hypothesis { id, formula }` — riferimento a un'ipotesi {#hypothesis-id-formula-referencing-a-hypothesis}

Percorso: `validate_hypothesis`.

Scattano tre gate:

1. **Sanity**: `formula == expected` (la formula dell'utente
   corrisponde all'asserzione).
2. **Riferimento**: `h{id}` è nello scope.
3. **Contenuto**: l'ipotesi in `h{id}` porta effettivamente `formula`
   come propria proposizione. Senza questo gate, un'ipotesi `h0 : P`
   poteva essere rietichettata dall'utente come prova di `Q` ogni
   volta che `Q == expected` risultava vero sintatticamente.

La mancata corrispondenza su (3) restituisce
`ValidationError::PropositionMismatch { expected, actual }`.

### `Rewrite { hypothesis, ... }` — sostituzione tramite uguaglianza {#rewrite-hypothesis-substitution-via-equality}

Percorso: `try_rewrite` (proof_search) e `try_rewrite_at`.

L'ipotesi nominata viene risolta tramite `find_hypothesis_index`.
L'ipotesi risolta deve essere strutturalmente `Binary { op: Eq, .. }`;
altrimenti il gate restituisce
`"rewrite: hypothesis '<name>' is not an equality"`. Non c'è alcun
ripiego verso la scansione della prima uguaglianza indipendentemente
dal nome — la scelta dell'ipotesi da parte dell'utente viene
rispettata, inclusa la diagnostica quando tale scelta è errata.

L'attraversamento ricorsivo `try_rewrite_once` copre l'intera forma di
ExprKind — Call, MethodCall, Field, TupleIndex, Index, Tuple, Array,
Cast, Pipeline, NullCoalesce, Try — così il matching dei sottotermini
raggiunge anche le chiamate di funzione e i letterali strutturati, non
solo gli alberi aritmetici o booleani.

### `Exact { term }` — chiusura per esibizione {#exact-term-discharging-by-exhibition}

Percorso: `apply_exact` (tactic_evaluation).

Chiude l'obiettivo solo quando il termine soddisfa una delle seguenti
condizioni:

1. Un `Path` il cui nome si risolve in un'ipotesi la cui proposizione
   è strutturalmente uguale all'obiettivo — la forma canonica `exact h`.
2. L'espressione dell'obiettivo stesso, per uguaglianza strutturale
   (copre il letterale `true ⊢ true`, le uguaglianze riflessive e la
   riaffermazione testuale dell'obiettivo).

Qualsiasi altro caso restituisce `TacticError::Failed` indicando la
forma del termine di prova e l'obiettivo che non è riuscito a
chiudere.

### `Commutativity { left, right }` — equazione algebrica {#commutativity-left-right-algebraic-equation}

Percorso: `validate_commutativity` → `is_commutative_pair`.

L'operatore deve figurare in una whitelist di operatori
matematicamente commutativi: `Add`, `Mul`, `And`, `Or`, `Eq`, `Ne`,
`BitAnd`, `BitOr`, `BitXor`. Qualsiasi altro operatore (in particolare
`Sub`, `Div`, `Imply`, `Lt`, `Le`, `Gt`, `Ge`, `Concat`, `Shl`, `Shr`,
`In`) restituisce falso dal matcher strutturale anche quando gli
operandi sono sintatticamente scambiati. Senza questo gate, venivano
accettate prove di «commutatività» di `5 - 3 = 3 - 5`.

Il ramo Call di `is_commutative_pair` restituisce falso
incondizionatamente — le funzioni arbitrarie definite dall'utente non
sono assunte commutative dal validatore. La registrazione di specifiche
funzioni commutative è un'estensione futura.

### `QuickExplain { unsat_core, explanation }` — conclusione da unsat-core {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

Percorso: `validate_quick_explain`.

Semantica di QuickExplain: la congiunzione di `unsat_core` è
insoddisfacibile, quindi la regola conclude `False`. La conclusione è
il letterale `false` indipendentemente dalla dimensione del core.
Prima della correzione soltanto il ramo con core vuoto verificava
`expected == False`; il ramo non vuoto passava a un'accettazione
incondizionata, permettendo all'utente di fornire qualsiasi elenco
unsat-core e dichiarare proposizioni arbitrarie.

Dopo la correzione il gate è uniforme: `expr_eq(make_false(), expected)`
sia per i core vuoti sia per quelli non vuoti. La mancata
corrispondenza restituisce una diagnostica che indica la dimensione
del core e ciò che l'utente ha dichiarato.

La solidità completa dell'unsat core — verificare nuovamente la
congiunzione con SMT per confermare che sia davvero insoddisfacibile —
è tracciata separatamente.

### `ApplyDef { def_proof, original, name }` — svolgimento di definizione {#applydef-defproof-original-name-definition-unfolding}

Percorso: `validate_apply_def`.

La semantica della regola è «svolgi la definizione `name` in
`original` per ottenere `expected`». Il gate richiede che
`def_proof.conclusion()` sia `Binary { op: Eq, .. }` — la forma di
un'uguaglianza definizionale `name == body`. Senza questo gate, un
utente poteva abbinare qualsiasi prova di `expected` a dichiarazioni
arbitrarie di `original`/`name`; prima della correzione `def_proof`
poteva concludere qualsiasi cosa purché fosse uguale a `expected`.

La solidità completa di apply-def — verificare
`expected = original[name := body]` — richiede il meccanismo di
sostituzione ed è tracciata separatamente. Il gate di forma intercetta
l'uso improprio più comune: una def_proof che non è affatto
un'uguaglianza definizionale.

### `SkHack { formula, skolemized }` — forma della premessa di skolemizzazione {#skhack-formula-skolemized-skolemization-premise-shape}

Percorso: `validate_sk_hack`.

La skolemizzazione è la trasformazione `∃x. P(x) → P(f(free_vars))`.
Il gate richiede che `formula.kind` sia `ExprKind::Exists { .. }` —
altrimenti SkHack viene applicato a una formula non esistenziale e la
regola non può scattare in modo sano. Prima della correzione il
parametro formula era legato a `_` e completamente ignorato, quindi
un utente poteva skolemizzare qualsiasi termine (il letterale `true`,
un'espressione aritmetica, qualunque cosa) purché
`skolemized == expected` coincidesse sintatticamente.

La solidità completa della skolemizzazione — verificare
`skolemized = body[x := f(free_vars)]` per qualche `f` fresco —
richiede la sostituzione di ordine superiore ed è tracciata
separatamente. Il gate di forma copre l'uso improprio più comune:
applicare SkHack a una formula che non è affatto esistenziale.

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — riscritture di quantificatori {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

Percorso: `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

Ogni regola ha un prerequisito strutturale sulla formula in ingresso:

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` richiede che l'ingresso sia un
  `Binary { left, right, .. }` in cui almeno un operando è un
  quantificatore. Altrimenti non c'è nulla da estrarre.
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` richiede un
  quantificatore il cui corpo sia un `Binary { .. }`. Altrimenti non
  c'è alcuna struttura interna in cui spingere il quantificatore.
- **ElimUnusedVars**: `∀x.P → P` (quando x ∉ FV(P)) richiede che
  l'ingresso sia un quantificatore. Le formule non quantificate non
  hanno nulla da eliminare.

Prima della correzione tutti e tre i validatori avevano il parametro
`_formula` legato a `_` e lo ignoravano completamente; veniva
verificato solo `result == expected`. Un utente poteva applicare
una qualsiasi di queste «riscritture» a un letterale `true` e la
regola passava. Dopo la correzione ogni regola rifiuta gli ingressi
con forma incompatibile mediante una diagnostica che nomina la formula
che ha fallito il controllo di forma. I controlli completi su variabili
libere e freschezza sono tracciati separatamente.

### `IffOEq { iff_proof, left, right }` — bicondizionale in uguaglianza orientata {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

Percorso: `validate_iff_oeq`.

Dopo aver validato internamente `iff_proof` e aver verificato la forma
dell'asserzione `(left = right) == expected`, il gate verifica che
`iff_proof.conclusion()` sia strutturalmente `Binary { op: Iff | Eq,
left: l, right: r }` dove `l == left` e `r == right`. Senza questo
gate, un utente poteva abbinare una prova iff di `P <=> Q` a
un'asserzione `A = B` per `A`, `B` non correlati — prima della
correzione la mancata corrispondenza veniva accettata poiché la prova
iff si validava internamente e `(A = B) == expected` coincideva.

La simmetria NON viene inferita silenziosamente: `B <=> A` non
soddisfa un'asserzione di `A = B` anche se l'uguaglianza è commutativa,
perché il gate verifica la forma strutturale anziché l'equivalenza
semantica — la simmetria esplicita deve provenire da un passo di prova
separato.

### `Distributivity { formula }` — equazione algebrica {#distributivity-formula-algebraic-equation}

Percorso: `validate_distributivity` → `is_distributivity_shape`.

La formula deve corrispondere strutturalmente a una delle forme
canoniche di distributività per una delle coppie di operatori
riconosciute (esterno, interno):

| Esterno  | Interno  | Dominio        |
|----------|----------|----------------|
| `Mul`    | `Add`    | aritmetico     |
| `And`    | `Or`     | logico         |
| `Or`     | `And`    | logico, duale  |
| `BitAnd` | `BitOr`  | bit a bit      |
| `BitOr`  | `BitAnd` | bit a bit, duale |

Entrambe le direzioni verificano: distributività sinistra
`a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` e distributività
destra `(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`. Il
confronto tra sotto-espressioni usa `expr_eq`, quindi funzionano
sotto-espressioni arbitrarie — la regola è strutturale, non
letterale. Una formula come `BoolLit(true)` non corrisponde ad alcuna
forma e viene rifiutata.

### Condizioni delle regole di riscrittura — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

Percorso: `validate_rewrite_rule_application` → per ciascun
`rule.conditions[i]`: `discharge_rewrite_condition`.

Una riscrittura condizionale (ad es. `safe_div(a, b) → a / b` che
richiede `b ≠ 0`) è sana soltanto quando ciascuna condizione
istanziata vale. Il gate accetta esattamente quattro forme:

1. Il letterale `true`.
2. L'uguaglianza riflessiva `x == x`.
3. La condizione corrisponde a un assioma registrato.
4. La condizione corrisponde a un'ipotesi attualmente nello scope.

Qualsiasi altro caso restituisce
`ValidationError::RewriteError { "unverified condition" }` indicando la
condizione. Non vi è alcuna accettazione silenziosa — senza una di
queste corrispondenze strutturali, la riscrittura viene rifiutata con
un suggerimento correttivo che rimanda a `register_axiom` /
`add_hypothesis`.

### `recheck_with_smt` — traduzione delle ipotesi {#recheckwithsmt-translating-hypotheses}

Percorso: `recheck_with_smt`.

Ciascuna ipotesi nello scope viene tradotta in un'espressione SMT
tramite il traduttore condiviso e asserita sul solver. Le ipotesi che
non si traducono in modo pulito vengono saltate (scelta sana e
conservativa — opera senza quell'assunzione anziché asserire una
verità vacua). Prima della correzione il ciclo legava un nuovo
`Bool::new_const(name)` e asseriva **quello**, scartando completamente
la proposizione dell'ipotesi. Il solver vedeva ogni ipotesi come
`h0 := true` indipendentemente dal contenuto; le ri-verifiche che
avrebbero dovuto trovare controesempi passavano silenziosamente.

### `recheck_with_smt` — tracciamento dei sort per variabili libere {#recheckwithsmt-sort-tracking-for-free-variables}

Percorso: `interpolation::quantifier_eliminate`.

Attraversa l'AST della formula tramite
`collect_typed_variables_from_bool` per raccogliere il sort effettivo
di ciascuna variabile (Int, Bool, Real, Bool, …). La costruzione della
variabile legata usa `Dynamic::fresh_const(name, &sort)` affinché il
quantificatore esistenziale leghi le stesse costanti SMT che appaiono
libere nel corpo. Prima della correzione tutte le variabili erano
impostate per default a Bool, lasciando che la tattica QE operasse su
un quantificatore vacuo (SMT distingue le costanti per nome E sort,
quindi `Bool::new_const("x")` non lega una `Int::new_const("x")`
libera).

## Contesto delle ipotesi {#hypothesis-context}

`HypothesisContext::iter_propositions` attraversa ogni ipotesi in ogni
scope, offrendo al codice di controllo della solidità un modo O(n) per
riconoscere che una proposizione obiettivo è attualmente assunta
indipendentemente dal nome a cui è stata legata. Usato da
`discharge_rewrite_condition` e da gate ad-hoc che devono riconoscere
una condizione istanziata come già presente nel contesto.

## Ipotesi di tipo Bool {#bool-typed-hypotheses}

Il motore di ricerca delle prove trasporta un registro popolato
dall'esterno `bool_typed_hypotheses: HashSet<Text>`. I chiamanti
registrano un'ipotesi come Bool tramite `register_bool_hypothesis(name)`.
Quando il flusso `cases_on h` incontra un'ipotesi a forma di Path il
cui nome è in questo insieme, si suddivide in due sotto-obiettivi: uno
che trasporta `hyp == true` e uno che trasporta `hyp == false` come
ipotesi derivate (non nudi letterali booleani — le uguaglianze
collegano il ramo scelto alla variabile analizzata).

Il motore parte con il registro vuoto: non ci sono euristiche
hardcoded del tipo «questo nome sembra un Bool». L'essere Bool deriva
dal contesto di tipizzazione del chiamante.

## Metadati dei tipi variante {#variant-type-metadata}

Un unico registro, `variant_map: HashMap<TypeName, Vec<CtorName>>`
popolato tramite `register_variant_type(type_name, ctors)`, guida più
gate:

- **Analisi per casi sui costruttori** (`try_cases_on`): una `Call`
  la cui testa appartiene a una qualche variante registrata produce un
  sotto-obiettivo per ciascun costruttore registrato di tale variante.
- **Inferenza del tipo di variabile** (`infer_variable_type`):
  attraversa l'obiettivo e le ipotesi cercando forme `var == Ctor(...)`,
  cerca Ctor in `variant_map` e restituisce il tipo genitore. Nessuna
  euristica sui nomi, nessun default su «Nat».
- **Ricerca dei costruttori per l'induzione** (`get_type_constructors`):
  legge i nomi dei costruttori dal registro; i metadati sugli argomenti
  ricorsivi provengono dal registro parallelo
  `variant_recursive_args` popolato tramite
  `register_variant_recursion`.

Il motore delle prove non contiene alcuna conoscenza hardcoded dei nomi
di tipo della stdlib. Ogni decisione consapevole dei tipi variante
passa attraverso i registri.

## Leggere una diagnostica di solidità {#reading-a-soundness-diagnostic}

Quando un gate scatta, la diagnostica trasporta informazioni
sufficienti per individuare il passo di prova colpevole e il rimedio.
Forme tipiche:

- `unknown inference rule '<name>'. Register it via
  ProofValidator::register_inference_rule before referencing it
  in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' —
  register it as an axiom or introduce it as a hypothesis before
  rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical
  distributivity shape`
- `induction: type '<name>' is not registered. Call
  ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the
  variant type via register_variant_type, or attach the type to a
  hypothesis like '<var> == SomeCtor(...)'.`

Ogni diagnostica indica cosa ha fallito, perché e la chiamata API che
lo risolve. Il validatore non emette mai un generico «proof failed» —
se la tattica dell'utente è errata, sa quale gate è scattato.

## Aggiungere una nuova regola {#adding-a-new-rule}

Quando si implementa `validate_<new_rule>`:

1. Identifica la **premessa strutturale** da cui dipende la regola (ad
   es. «la formula deve essere un'uguaglianza con due metà», «la
   premessa deve essere quantificata»).
2. Implementa tale premessa come un predicato `is_<shape>` separato in
   modo da poterlo esercitare indipendentemente nei test.
3. La funzione validatrice chiama prima `is_<shape>(args)`; in caso di
   mancata corrispondenza restituisce `ValidationError::ValidationFailed`
   con una diagnostica che nomina la forma effettiva e la forma attesa.
4. **Non** restituire mai `Ok(expected.clone())` dopo un passaggio
   nullo. Il ramo catch-all di `apply_inference_rule` è stato la fonte
   di molteplici falle di solidità (vedi le suite di regressione
   `inference_rule_soundness.rs` e `commutativity_soundness.rs`)
   proprio perché prendeva quella scorciatoia.

## Corpus dei test di regressione {#regression-test-corpus}

Ciascun gate è blindato da un test di regressione che costruisce un
termine di prova che prima della correzione sarebbe passato
silenziosamente e asserisce che dopo la correzione venga rifiutato. Il
corpus risiede nella suite di test `verification`:

- `inference_rule_soundness.rs` — regole sconosciute + arità + gate di
  forma dei quantificatori.
- `hypothesis_content_check.rs` — gate sul contenuto delle ipotesi.
- `rewrite_condition_soundness.rs` — gate di riscrittura condizionale.
- `recheck_smt_hypothesis_translation.rs` — contesto di ri-verifica
  SMT.
- `expr_eq_alpha_equivalence.rs` — α-equivalenza in `expr_eq_with_binding`.
- `commutativity_soundness.rs` — whitelist degli operatori commutativi.
- `exact_tactic_soundness.rs` — verifica strutturale di `exact`.
- `vcgen_errdefer_normal_path.rs` — nessuna operazione di errdefer sul
  percorso normale.
- `iff_oeq_soundness.rs` — collegamento da iff_proof alla coppia
  dichiarata in `IffOEq`.
- `apply_def_soundness.rs` — gate in `ApplyDef` per cui def_proof deve
  concludere un'uguaglianza.

Nell'intero corpus, ogni percorso «per ora, fidati dell'utente»
documentato nel sorgente dispone di almeno un test negativo che
esercita il gate di solidità.
