---
sidebar_position: 2
title: proof
description: "Bundle di proof-carrying code, riflessione dei raffinamenti, snapshot di contratto pre-stato, libreria standard di tattiche e dichiarazioni ponte verso il kernel."
status: partial
status_detail: "core.proof.pcc è stabile e core.proof.{reflection, contracts_old, kernel_bridge} dispongono di copertura parziale sotto l'interprete (riflettibilità dei raffinamenti, ContractsSnapshot pre-stato e analisi degli obblighi di frame, e alias portatori K-Refine); core.proof.tactics rimane non sottoposto ad audit. I contenitori di prova a runtime conservano artefatti e non stabiliscono di per sé l'accettazione logica."
locale: "it"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/it/docs/stdlib/proof"
---

# `core.proof` — Infrastruttura di prova {#core-proof-proof-infrastructure}

`core.proof` risiede nel **Ring 4 (`language-services` in `core/rings.toml`)** e
fornisce l'infrastruttura di prova della libreria standard di Verum: bundle di
Proof-Carrying Code, riflessione dei raffinamenti, analisi del frame per
contratti pre-stato, la libreria standard di tattiche e le dichiarazioni ponte
verso il kernel.

`core.proof` dichiara i propri cinque sottomoduli senza riesportarli alla
radice, così i consumatori montano solo la sottosuperficie specifica di cui
hanno bisogno (ad esempio, `mount core.proof.pcc.*;` oppure
`mount core.proof.tactics.*;`).

:::warning{title="I contenitori e i ponti non stabiliscono l'accettazione logica"}
I contenitori a runtime in `core.proof` conservano artefatti e metadati di
prova; costruire un `ProofBundle`, applicare `@verify(certified)` oppure citare
una dichiarazione di `kernel_bridge` **non** costituisce accettazione logica.
Il checker portabile delle prove e l'elaboratore di sorgente con scope sono
distinti da questi vettori a runtime; consulta il
[profilo di verifica](../verification/knowledge-systems.md).

Allo stesso modo, il modello `core.verify.kernel_v0` della libreria è distinto
dal checker nativo e non deve essere interpretato come un'implementazione
verificata o una prova di correttezza del kernel di produzione.
:::

## Scegliere un sottomodulo di prova {#choosing-a-proof-submodule}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Impacchettare e ricercare certificati di prova SMT indirizzati per contenuto nei moduli VBC | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Riflettere funzioni pure Verum in dichiarazioni e assiomi definitori SMT-LIB | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Tracciare gli snapshot di contratto pre-stato `old(...)` e calcolare gli obblighi di frame | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Comporre tattiche di prova standard (aritmetiche, logiche, strutturali, riscrittura, meta) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Fare riferimento agli alias di precondizione K-Refine e ai tipi ponte `@framework` verso il kernel | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, dichiarazioni ponte | `core.proof.kernel_bridge` |
| Configurare livelli/certificati di verifica graduale o logiche modali/lineari/di separazione | [`core.verify`](./verify) o [`core.logic`](./logic) | Moduli fratelli di verifica e logica |

## Avvio rapido {#quick-start}

Assembla un `ProofBundle` indirizzato per contenuto usando `core.proof.pcc` (verificato **stable** sotto l'interprete):

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Mappa dei moduli {#module-map}

| Sottomodulo | Ruolo | Elementi chiave |
|---|---|---|
| `core.proof.pcc` | Bundle di prova in stile Necula indirizzati per contenuto | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Riflessione di funzioni pure verso dichiarazioni e assiomi SMT-LIB | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Snapshot di contratto pre-stato `old(...)` e analisi del frame | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Libreria standard di tattiche (8 sottomoduli riesportati tramite `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Alias di precondizione K-Refine e ponti `@framework` verso gli intrinseci del kernel | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 ponti rigorosi parametrizzati, 20 ponti a zero argomenti |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` rappresenta i bundle di prova in stile Necula: un modulo VBC
può trasportare certificati per gli obiettivi SMT scaricati dalla sua
compilazione, così i consumatori a valle possono riverificare le prove offline
senza invocare l'intero compilatore.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // hash deterministico dell'obiettivo SMT-LIB

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // obiettivo SMT-LIB renderizzato
    public solver: Text,                 // es. "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // termine di prova nativo del solver (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` e `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

I certificati sono memorizzati in una `Map<Text, ProofCertificate>` indicizzata
dal digest dell'hash dell'obiettivo, offrendo una ricerca **O(1) ammortizzata**
(`bundle_lookup`) e interrogazioni di dimensione **O(1)** (`bundle_size`). Le
statistiche cumulative risiedono su `b.metadata`:

- `empty_bundle` inizializza `certificate_count` e `total_duration_ms` a `0`.
- `bundle_add` è idempotente sulle collisioni di hash dell'obiettivo: sostituire
  un digest esistente aggiorna `total_duration_ms` della differenza di durata
  senza contare due volte `certificate_count`.
- `bundle_remove` rimuove una voce obsoleta e decrementa entrambi i contatori
  quando il digest è presente (restituendo altrimenti il bundle invariato).
- `bundle_clear` elimina tutti i certificati e azzera entrambi i contatori
  preservando `compiler_version` e `source_path`.

`GoalHash` e `ProofCertificate` implementano `PartialEq`, `Eq`, `Display` e
`Debug`; `GoalHash` implementa inoltre `Hash` e `Clone`. Per unire due bundle,
esegui un fold di `bundle_add` sulle voci della mappa `certificates` del
secondo bundle.

### Esempio {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Incorporamento in VBC {#embedding-into-vbc}

`verum_vbc` serializza un `ProofBundle` nella sezione `proof_certificates`
dell'archivio VBC quando è attivo `@verify(certified)`. Un consumatore può
fidarsi del certificato secondo la propria policy di distribuzione,
riverificare offline passando `cert.goal_text` e `cert.proof_object` al
checker, oppure rifiutare gli archivi privi di bundle o con bundle non validi.

---

## Riflessione dei raffinamenti — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` espone il modello dati e il renderer SMT-LIB che
consentono a predicati utente puri, totali e chiusi di comparire come assiomi
definitori nel solver SMT invece di rimanere simboli non interpretati.

### `ReflectedFunction` e guardie contro l'injection SMT-LIB {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Poiché gli assiomi riflessi entrano in ogni query successiva al solver, la
costruzione impone una convalida rigorosa SMT-LIB v2.6 per prevenire
l'injection di clausole:

- `parameters.len()` deve essere uguale a `parameter_sorts.len()`.
- `name` e ogni nome di parametro devono soddisfare `is_smtlib_simple_symbol`
  (lettera ASCII o punteggiatura per simboli semplici SMT-LIB v2.6 non vuota,
  seguita dagli stessi caratteri più cifre; i simboli quotati `|...|` sono
  intenzionalmente rifiutati).
- `return_sort` e ogni sort di parametro devono soddisfare `is_smtlib_sort_safe`
  (non vuoto, al più 256 byte, parentesi bilanciate e privo di `;`, `|`, `"`,
  `\`, DEL o byte di controllo C0 diversi da spazio e tabulazione).
- `reflected_fn` va in panic in caso di violazione; `try_reflected_fn`
  restituisce `Maybe.None` per input non attendibili o deserializzati.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Una funzione supera il gate di correttezza se e solo se tutte e tre le
condizioni valgono: pura (nessuna proprietà computazionale `Mutates` / `IO` /
`Async` / `Fallible`), dimostrabilmente totale e chiusa (riferita solo ai propri
parametri e a simboli già riflessi). `ReflectabilityVerdict` implementa
`PartialEq`, `Eq`, `Display` e `Debug`.

### Rendering SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emette `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` emette
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, oppure
  `(assert (= (NAME) BODY))` per funzioni nullarie — rimanendo nei frammenti
  del primo ordine senza richiedere `define-fun-rec`.

### Esempio {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Snapshot di contratto pre-stato — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` fornisce le strutture dati della libreria standard e
il verificatore di analisi del frame per le postcondizioni che confrontano lo
stato post-esecuzione con lo stato pre-esecuzione tramite `old(expr)` (come in
Eiffel, JML, Dafny e SPARK).

:::note{title="Perché il modulo si chiama contracts_old"}
Il suffisso `_old` si riferisce all'**operatore di snapshot pre-stato
`old(expr)`** nelle postcondizioni di funzione — **non** è un marcatore di
deprecazione. Questo modulo è attuale ed essenziale per le funzioni mutanti le
cui clausole `ensures` fanno riferimento a valori precedenti alla chiamata.
:::

### Tipi e operazioni {#types-and-operations}

Gli snapshot sono supportati da `Map<Text, Text>` e le postcondizioni/frame da
`Set<Text>`, così le ricerche e i controlli di appartenenza vengono eseguiti in
tempo **O(1) ammortizzato** e l'analisi del frame viene eseguita in tempo
**O(|old_refs| + |modifies|)**.

| Tipo | Costruttori e funzioni | Semantica |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Mappa pre-stato indicizzata per nome della posizione; vince l'ultima scrittura; `Maybe.None` (non tracciato) è distinto da `Maybe.Some("")` (stringa vuota tracciata) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Riferimento astratto a una posizione catturata da `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Traccia le posizioni lette tramite `old(...)` e le posizioni vincolate nello stato successivo |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Dichiara l'insieme delle posizioni che una funzione è autorizzata a modificare |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Segnala `locations_to_snapshot`, `unconstrained_modifications` (modificate nel frame ma mai riferite tramite `old(...)`) e `redundant_old_refs` (riferite tramite `old(...)` al di fuori del frame, quindi tautologicamente uguali allo stato successivo) |

### Esempio: verifica degli obblighi di frame per un contratto mutante {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Modella: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Aggiungere una posizione modificata non vincolata fa emergere un avviso
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Libreria standard di tattiche — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` organizza le tattiche di prova integrate di Verum in otto
sottomoduli tematici e le riesporta tutte pubblicamente, così un singolo
`mount core.proof.tactics.*;` porta nello scope l'intera libreria. Le
definizioni di tattiche locali al progetto oscurano i cog importati, che a loro
volta oscurano la libreria standard.

### 1. Base (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Chiusure strutturali a zero SMT provate per prime nelle scale di scarico:

| Tattica | Comportamento |
|---|---|
| `refl()` | Chiude la riflessività sintattica (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); non semplifica |
| `assumption()` | Chiude l'obiettivo utilizzando l'ipotesi locale corrispondente dichiarata più di recente |
| `trivial()` | Esegue `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Chiude l'obiettivo con un termine di prova fornito esplicitamente e verificato strutturalmente dal kernel |
| `by_axiom(name: Text)` | Cerca e applica per nome un assioma registrato, preservandone l'attribuzione al framework per gli audit |

### 2. Aritmetica (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

Ordina i tentativi aritmetici nei blocchi `first { ... }` dal meno costoso
(`norm_num` / `omega`) al più costoso (`nlinarith`):

| Tattica | Frammento |
|---|---|
| `norm_num()` | Normalizzazione di letterali costanti (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Aritmetica lineare intera senza quantificatori (LIA) su `Int` con scalatura costante |
| `linarith()` | Aritmetica lineare reale/razionale (LRA) su `Float` / `Real` |
| `nlinarith()` | Aritmetica polinomiale non lineare su interi e reali |
| `ring()` | Normalizzazione polinomiale su anelli commutativi (più veloce dell'SMT non lineare per pure identità d'anello) |
| `field()` | Normalizzazione su campi che ammette la divisione; emette condizioni laterali `denominator != 0` |

### 3. Logica (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Tattica | Comportamento |
|---|---|
| `intro()` / `intro_as(name: Text)` | Introduce l'antecedente di un'implicazione (`P -> Q`) o un legante universale (`forall x: T. P(x)`) |
| `split()` | Divide un obiettivo congiuntivo `P && Q` nei sotto-obiettivi `P` e `Q` |
| `left()` / `right()` | Impegna la prova sul ramo sinistro o destro di un obiettivo disgiuntivo `P \|\| Q` |
| `witness(term: Expr)` | Fornisce un testimone `t` per un obiettivo esistenziale `exists x: T. P(x)` |
| `auto()` | Cavallo di battaglia predefinito: `trivial` → `simp` → `intro` → connettivi strutturali → ripiego `smt` |
| `smt()` | Dispatch al solver SMT instradato per capability |
| `blast()` | Ricerca parallela a portfolio su più tattiche (vince il primo successo) |
| `by_contradiction()` | Dimostrazione classica per assurdo (nega l'obiettivo e deriva `False`) |

### 4. Strutturale (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Consuma i principi di induzione e analisi per casi derivati per i tipi somma
induttivi di Verum (`type T is A | B(...)`):

| Tattica | Comportamento |
|---|---|
| `induction(var: Hypothesis)` | Induzione strutturale su `var`, aprendo un sotto-obiettivo per costruttore con ipotesi induttive per le posizioni ricorsive |
| `induction_on(measure: Expr)` | Induzione ben fondata su una misura decrescente `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Suddivisione non induttiva per casi sulle varianti di `var` con nomi freschi per i payload |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Suddivisione per casi assegnando esplicitamente il nome a ciascun payload del costruttore |
| `case(prop: Expr)` | Suddivisione classica per casi su una proposizione (`P` e `¬P`) |
| `cases(var: Hypothesis)` | Scorciatoia per `destruct` seguita dalla chiusura di ogni ramo con `trivial` / `auto` |

### 5. Riscrittura (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Tattica | Comportamento |
|---|---|
| `simp()` | Normalizza con l'insieme di semplificazione attivo fino al punto fisso |
| `simp_with(lemmas: List<Expr>)` | Esegue il semplificatore limitato a una lista esplicita di lemmi |
| `rewrite(eq: Expr)` | Riscrive le occorrenze di `a` in `b` data `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Riscrive le occorrenze di `b` in `a` data `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Espande o richiude una definizione annotata con `@logic` |
| `change(new_goal: Expr)` | Sostituisce l'obiettivo con un'espressione definizionalmente uguale |
| `symm()` | Inverte `a == b` in `b == a` |
| `trans(mid: Expr)` | Divide `a == c` in `a == mid` e `mid == c` |
| `congr()` | Congruenza sui simboli di testa corrispondenti (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Combinatori (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Tattica | Semantica superficiale / programmatica |
|---|---|
| `skip()` / `fail()` | Identità monoidali: `skip` riesce senza modificare lo stato; `fail` fallisce sempre |
| `seq(first: Tactic, then: Tactic)` | Composizione sequenziale (`first; then`) che esegue `then` su ogni sotto-obiettivo prodotto da `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Prova `primary`; in caso di fallimento esegue `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | Tentativo best-effort `try { body }` (equivalente a `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Ripetizione limitata fino a `count` passi (si arresta al fallimento o su obiettivo invariato) |
| `repeat_until_done(body: Tactic)` | Ripetizione illimitata che si arresta automaticamente quando l'obiettivo smette di cambiare |
| `first_of(alternatives: List<Tactic>)` | Prova le alternative in ordine e mantiene il primo successo |
| `all_goals(body: Tactic)` | Applica `body` indipendentemente a ogni sotto-obiettivo aperto; fallisce se un qualsiasi sotto-obiettivo fallisce |
| `focus(index: Int, body: Tactic)` | Limita l'esecuzione all'`index`-esimo sotto-obiettivo |
| `case_focus(label: Text, body: Tactic)` | Mette a fuoco un sotto-obiettivo con nome introdotto da `intro_as` o `case` |
| `per_goal_split(branches: List<Tactic>)` | Distribuisce `branches` uno a uno sui sotto-obiettivi aperti (fallisce in caso di discrepanza di conteggio) |
| `solve(body: Tactic)` | Guardia di scarico totale: esegue `body` e fallisce se rimane aperto qualsiasi obiettivo |

Leggi algebriche dei combinatori imposte dal semplificatore di tattiche:

- `skip ; t ≡ t` e `t ; skip ≡ t` (identità sinistra/destra per la sequenzializzazione)
- `(t ; u) ; v ≡ t ; (u ; v)` (associatività)
- `fail | t ≡ t` e `t | fail ≡ t` (identità sinistra/destra per l'alternanza)
- `repeat_n(0, t) ≡ skip` e `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail` ogniqualvolta rimangano obiettivi aperti

### 7. Ragionamento in avanti (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Tattica | Comportamento |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Dimostra un fatto intermedio `ty` tramite `proof` e lo lega come `name` nel contesto locale delle ipotesi |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Applica un lemma con argomenti espliciti di istanziazione di tipo/termine nell'ordine di dichiarazione |

### 8. Meta-primitive di tattica (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Tattica | Comportamento |
|---|---|
| `quote(body: Tactic)` | Differisce un'espressione di tattica come handle manipolabile |
| `unquote(handle: Tactic)` | Esegue un handle di tattica quotato (soddisfa la legge strutturale di round-trip `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Cattura uno snapshot di valore immutabile dell'espressione dell'obiettivo corrente per il dispatch basato sulla forma |
| `hypotheses_intro()` | Cattura uno snapshot di valore della lista corrente di ipotesi locali |

### Esempio: combinare concatenamento in avanti e guardie di scarico {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Ponte verso il kernel — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` espone dichiarazioni di assioma `@framework`
abbinate ai dispatcher algoritmici del kernel in `crates/verum_kernel/`
(ispezionati tramite `verum audit --kernel-intrinsics` e
`verum audit --kernel-discharged-axioms`).

:::warning{title="Confine di fiducia"}
Ogni dichiarazione in `core.proof.kernel_bridge` è un assioma `@framework`,
non un corpo di prova Verum autonomo. Citare un assioma ponte registra la
dipendenza dal corrispondente modulo Rust del kernel nel grafo di audit; non
costruisce un modello semantico concreto né scarica premesse indipendenti di
un teorema.
:::

### Alias di precondizione K-Refine {#k-refine-precondition-aliases}

Quattro alias di tipi di raffinamento sollevano le precondizioni dei dispatcher
del kernel direttamente nei tipi degli argomenti, così le chiamate non valide
falliscono al momento della costruzione del tipo sotto la regola `K-Refine` del
kernel prima di raggiungere il dispatcher:

| Alias | Definizione | Ruolo |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Dimensioni di diagrammi non vuoti, conteggi di fibre e conteggi di livelli dei testimoni |
| `NonNegInt` | `Int{>= 0}` | Livelli ordinali non negativi, indici di troncamento e indici di universo |
| `CatLevelGte1` | `Int{>= 1}` | Livelli di $(\infty, 1)$-categoria o superiori (es. straightening, fattorizzazione epi-mono) |
| `True` | `Bool{== true}` | Testimoni booleani di precondizione obbligatori (assiomi di Giraud, BF1–BF5 di Pronk, condizioni SAFT) |

### Ponti rigorosi parametrizzati {#strict-parameterised-bridges}

| Assioma | Parametri | Routine sottostante del kernel |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | regola del kernel `identity_is_equivalence` |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Ponti verso il kernel a zero argomenti {#zero-argument-kernel-bridges}

| Famiglia | Assiomi |
|---|---|
| Estensioni di Yoneda e Kan | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Fibrazioni e straightening | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Aggiunzioni e sottocategorie riflessive | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Equivalenze, limiti e troncamento | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Fattorizzazione, frazioni e topos | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Fondamenti, tattiche e gate di audit | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Stato di conformità {#conformance-status}

| Sottomodulo | Stato | Suite di conformità e note |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — aggiunta/ricerca/rimozione/azzeramento/idempotenza di `GoalHash`, `ProofCertificate`, `ProofBundle` |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` e `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — `ContractsSnapshot` pre-stato (`None` vs `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` e `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Otto sottomoduli standard di tattiche |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — alias portatori K-Refine (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); gli assiomi `@framework` di ponte verso il kernel sono separati |

## Vedi anche {#see-also}

- **[Verifica → riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)** — guida utente alla riflessione `@logic`.
- **[Verifica → prove](/it/docs/verification/proofs)** — sintassi di teoremi e lemmi che producono certificati di prova.
- **[Verifica → DSL delle tattiche](/it/docs/verification/tactic-dsl)** — scrittura di tattiche e combinatori personalizzati.
- **[Verifica → contratti](/it/docs/verification/contracts)** — `requires`, `ensures` e postcondizioni `old(...)`.
- **[Verifica → kernel fidato](/it/docs/verification/trusted-kernel)** — architettura del checker nativo delle prove.
- **[Architettura → integrazione SMT](/it/docs/architecture/smt-integration)** — come il solver consuma assiomi riflessi e certificati.
- **[Architettura → bytecode VBC](/it/docs/architecture/vbc-bytecode)** — la sezione `proof_certificates` di un archivio VBC.
- **[Stdlib → verify](/it/docs/stdlib/verify)** — livelli di verifica, policy dei tentativi, certificati e inventari di correttezza.
- **[Stdlib → meta](/it/docs/stdlib/meta)** — `core.meta.tactic` e metaprogrammazione a tempo di compilazione.
