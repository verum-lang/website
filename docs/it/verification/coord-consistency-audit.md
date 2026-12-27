---
title: "Audit di coerenza delle coordinate e fondatezza del framework"
sidebar_position: 19
description: "Documentazione Verum: Audit di coerenza delle coordinate e fondatezza del framework."
locale: "it"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/it/docs/verification/coord-consistency-audit"
---

# Audit di coerenza delle coordinate e fondatezza del framework {#coord-consistency-framework-soundness-audits}

Questi sottocomandi ispezionano la sintassi delle dichiarazioni e i
metadati del framework. Non dimostrano proposizioni, non stabiliscono la
coerenza e non sostituiscono il controllo delle prove.

| Audit | Input | Cosa evidenzia |
|---|---|---|
| `verum audit --framework-soundness` | Sintassi della proposizione degli assiomi e onestà dei contratti | Segnaposto letterali `true`, echi `requires == ensures` o con precondizioni contraddittorie ed errori di parsing |
| `verum audit --coord-consistency` | Citazioni del framework e annotazioni di verifica | Annotazioni di verifica prive di lignaggio registrato del framework, oltre alle classificazioni delle coordinate |

Entrambi i comandi supportano l'output testuale e JSON su standard
output. Reindirizza il JSON quando è necessario un file di report.
L'audit delle coordinate fallisce in presenza di righe prive di
framework; l'audit del framework fallisce sugli errori di parsing (i file
`.vr` non analizzabili non vengono mai saltati silenziosamente) e segnala
le classificazioni degli assiomi senza fallire sui segnaposto.

## Avvio rapido {#quick-start}

Verifica un invariante transitivo di ordinamento del rango rappresentativo delle proprietà di coerenza controllate da `verum audit --coord-consistency`:

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Esamina ogni dichiarazione `axiom` nel progetto e ne classifica la
proposizione e le clausole contrattuali tramite `check_axiom_honesty` ed
`expr_is_trivially_true`:

| Classificazione | Chiave JSON `totals` | Definizione | Significato |
|---|---|---|---|
| `sound` | `sound` | Proposizione non banale priva di eco delle assunzioni o precondizioni contraddittorie | Classificazione sintattica; verità e coerenza non sono stabilite |
| `trivial-placeholder` | `trivial_placeholder` | La proposizione è `true` (o una catena `&&` di letterali `true`) oppure contrassegnata come contratto banale | La proposizione non esprime alcuna asserzione oltre `true`; rivedi il suo significato previsto |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (eco delle assunzioni) oppure clausole `requires` contraddittorie | L'assioma è vacuamente vero per forma contrattuale; rafforzalo o riformulalo |

L'implementazione risiede in `crates/verum_cli/src/commands/audit.rs`
(`audit_framework_soundness_with_format` ed `expr_is_trivially_true`), che
invoca `verum_verification::contract_honesty::check_axiom_honesty`. Non
invoca i controlli `AxiomRegistry::register` del kernel. Anche il
letterale `false` riceve la classificazione `sound` perché non è né
un'espressione `true` banale né un eco delle assunzioni; quell'etichetta
non è un verdetto di prova.

### Output illustrativo {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Schema JSON (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Interpretazione delle righe segnaposto {#interpreting-placeholder-rows}

Un segnaposto può contrassegnare una definizione, una citazione della
fonte o un confine di fiducia previsto. Il suo nome o la sua citazione
non stabilisce la legge matematica associata. Un marcatore la cui
proposizione è `true` dimostra soltanto `true`. Prima di rivendicare la
legge, formulane la proposizione effettiva e fornisci evidenza
controllata oppure un'assunzione esplicita e sottoposta a revisione.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

Nell’output di `verum audit --coord --format json` (schema 3), `frameworks[].origin` indica l’origine di ogni etichetta. Se tutti i riferimenti hanno valore `catalogue`, `per_theorem[].dependency_max` contiene il massimo ν citato sotto forma di stringa. `inferred_nu` include nel massimo anche `@verify`. `inferred_tau` è la congiunzione dei valori τ citati.

Basta un riferimento con `unregistered` o `meta_classifier` per impostare i tre campi a `null`, anche in presenza di `@verify`. In `--coord-consistency` ogni riga incrementa un solo contatore.

| Classificazione | Definizione | Significato |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | La strategia mantiene il massimo |
| `verify_lift` | `inferred_nu > dependency_max` | La strategia aumenta il massimo |
| `unclassified` | `unregistered` / `meta_classifier` | Solo informativo. Controllare le etichette citate |
| `missing_framework` | Il teorema ha `@verify(...)` ma **nessuna** citazione `@framework(...)` | **Violazione** — l'asserzione del teorema non ha un lignaggio registrato del framework |

L'audit dei metadati rimane separato dal controllo delle prove.
`infer_with_full_context` in `crates/verum_kernel/src/infer.rs` trasporta
la coordinata del teorema attraverso gli obblighi ricorsivi di tipizzazione
e verifica ciascun riferimento ad assioma quando entrambe le coordinate
sono disponibili. Le definizioni trasparenti mantengono il requisito di
citazione più forte tra il loro tipo e il loro corpo, così che un alias
non possa cancellarlo. Gli assiomi non annotati e i chiamanti privi di
una coordinata di teorema non ricevono questo controllo di politica sulle
coordinate; una classificazione di audit da sola non stabilisce la
validità di una prova.

### Output illustrativo {#coord-consistency-output}

Campi selezionati dei due rapporti

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

Il walker termina con codice di uscita 1 se viene trovata una qualsiasi
riga `missing_framework`.

### Lettura delle classificazioni {#reading-the-classifications}

Ogni riga di `per_theorem` riporta `minimum_depth: null` e `minimum_status: "unproven"`. Per certificare il minimo servono un testimone comune a quella profondità e una prova che nessuna profondità inferiore ne ammetta uno.

Siano `k` un numero naturale qualsiasi, `n` la profondità e `w` un booleano. Poniamo `P(n,w) = (w = false ∨ k ≤ n)` e `Q(n,w) = (w = true)`. A profondità zero, `false` soddisfa P e `true` soddisfa Q. L’unico testimone comune possibile è `true`, quindi la profondità minima comune è `k`, anche per `k = 0`.

## Schema di gate CI {#ci-gate-pattern}

Entrambi gli audit si integrano nel `Makefile` lato corpus:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` restituisce un codice di uscita diverso da zero
in presenza di qualsiasi violazione — `make audit-coord-consistency` fa
fallire la build. `audit-framework-soundness` emette il report ma non
fallisce (ci si attende che l'insieme `trivial-placeholder` sia non vuoto
su un corpus contenente tali marcatori).

## Superfici correlate {#related-surfaces}

* **[Audit di onestà delle prove](./proof-honesty.md)** — walker
  `verum audit --proof-honesty` per la classificazione della forma del
  corpo delle prove.
* **[`verum audit --coord`](./msfs-coord.md)** — coordinata MSFS per
  singolo teorema `(Framework, ν, τ)` (il substrato che questo audit
  valida).
* **[`verum audit --coherent`](./coherence.md)** — coerenza operativa
  (corrispondenza α-cert ⟺ ε-cert).
* **[Kernel fidato](./trusted-kernel.md)** — il nucleo LCF + gate di
  ammissione `K-FwAx` nel modulo `axiom`.
