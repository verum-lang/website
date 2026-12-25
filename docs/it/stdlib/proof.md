---
sidebar_position: 2
title: proof
description: "Bundle di proof-carrying code e riflessione dei raffinamenti — tutti i tipi pubblici."
status: regression-only
locale: "it"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/it/docs/stdlib/proof"
---

# `core.proof` — Infrastruttura di prova {#core-proof-proof-infrastructure}

Supporto a runtime per l'archiviazione dei bundle di prova, la riflessione
dei raffinamenti, i combinatori di tattiche e il bridging verso il kernel di
prova. Questi contenitori conservano artefatti; costruire un bundle o
applicare `@verify(certified)` non costituisce accettazione logica. Il
checker portabile e l'elaboratore di sorgente con scope sono distinti da
questi vettori di runtime; consulta il
[profilo di verifica](../verification/knowledge-systems.md).

Anche il precedente modello `core.verify.kernel_v0` della libreria è distinto
dal kernel nativo. Le sue routine incomplete di sostituzione/riduzione non
devono essere interpretate come un'implementazione verificata o come una prova
di correttezza del kernel di produzione.

| File | Contenuto |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, operazioni sui bundle |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, validazione e rendering SMT-LIB |
| `kernel_bridge.vr` | Primitive di traduzione dei termini di prova da AST a kernel |
| `tactics/` | Combinatori di tattiche, tattiche predefinite e registrazione di tattiche personalizzate |
| `contracts_old.vr` | Helper per i contratti snapshot `old(...)` |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

Il bundle di prova in stile Necula: un modulo VBC può trasportare certificati
per gli obiettivi SMT soddisfatti durante la compilazione, in modo che i
consumatori a valle possano riverificare le prove senza invocare l'intero
compilatore.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 dell'obiettivo SMT-LIB

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // obiettivo SMT-LIB renderizzato
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // termine di prova nativo del solver (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Le statistiche cumulative sono disponibili sul bundle stesso tramite
`b.metadata.certificate_count` e `b.metadata.total_duration_ms`:
`empty_bundle` le inizializza a zero, `bundle_add` le aggiorna in modo
idempotente in caso di collisioni sull'hash dell'obiettivo (sostituendo
eventuali voci precedenti e adeguando `total_duration_ms` della differenza
senza contare due volte `certificate_count`), `bundle_remove` decrementa
entrambi quando un digest è presente e `bundle_clear` azzera tutte le voci
preservando `compiler_version` e `source_path`. `GoalHash` e `ProofCertificate`
implementano `PartialEq`, `Eq`, `Display` e `Debug` (`GoalHash` implementa
inoltre `Hash` e `Clone`). Per combinare due bundle, esegui un fold di
`bundle_add` sulle voci della mappa `certificates` del secondo bundle.

### Esempio {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### Incorporamento in VBC {#embedding-into-vbc}

`verum_vbc` serializza un `ProofBundle` nella sezione `proof_certificates`
dell'archivio VBC quando è attivo `@verify(certified)`. Un consumatore può:

- **fidarsi** del certificato e saltare la verifica;
- **riverificare** offline passando nuovamente `cert.goal_text` +
  `cert.proof_object` al `solver` indicato;
- **rifiutare** se il bundle è mancante o non valido.

---

## Riflessione dei raffinamenti — `reflection.vr` {#refinement-reflection-reflection-vr}

Consente ai predicati puri definiti dall'utente di comparire come definizioni
nel solver SMT. Il **gate di correttezza (soundness)** impone che solo le
funzioni pure, a espressione singola e chiuse siano riflettibili; le altre
vengono lasciate non interpretate dal compilatore.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn` verifica la parità di lunghezza tra parametri e sort e
rifiuta identificatori o sort SMT-LIB non sicuri (restituendo `Maybe.None`
invece di andare in panic su input non attendibili).

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Una funzione è riflettibile se e solo se tutte e tre le condizioni sono
soddisfatte. Motivi tipici di fallimento: chiamate a I/O, ricorsione non
strutturale senza misura decrescente, variabili libere catturate dall'ambiente.

### Rendering SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emette `(declare-fun NAME (S₁ … Sₙ) S)` — una dichiarazione
  di funzione non interpretata.
- `to_smtlib_axiom` emette `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — oppure `(assert (= (NAME) BODY))` per funzioni
  nullarie. È un'equazione quantificata universalmente anziché una definizione
  ricorsiva, così il solver rimane nei frammenti del primo ordine senza
  richiedere il supporto a `define-fun-rec`.

### Esempio {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Il compilatore genera la ReflectedFunction equivalente:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// La forma assiomatica è ciò che vede il solver:
let ax = to_smtlib_axiom(r);
```

Ora `Sorted<Int> is List<Int> { is_sorted(self) }` è un tipo di raffinamento
utilizzabile, con `is_sorted` come predicato nominato che il solver SMT può
espandere su richiesta.

---

## Riferimenti incrociati {#cross-references}

- **[Verifica → riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)** — superficie utente.
- **[Verifica → prove](/it/docs/verification/proofs)** — DSL di teoremi e lemmi che produce questi certificati.
- **[Architettura → integrazione SMT](/it/docs/architecture/smt-integration)** — come il solver consuma questi tipi.
- **[Architettura → bytecode VBC](/it/docs/architecture/vbc-bytecode)** — la sezione `proof_certificates` di un archivio VBC.
