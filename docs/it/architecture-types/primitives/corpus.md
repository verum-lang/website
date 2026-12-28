---
sidebar_position: 10
title: "Corpus — primitive cross-cog"
description: "Il lato corpus di ATS-V: varianti di CorpusInvariant, dichiarazioni @arch_corpus, walker transitivo dei peer (AP-019 / AP-024) e ponti tra fondazioni diverse. La primitiva architetturale che risiede un livello sopra la Shape del singolo cog."
slug: "/it/docs/architecture-types/primitives/corpus"
locale: "it"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — primitive cross-cog {#corpus-cross-cog-primitives}

Le otto primitive per singolo cog ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
descrivono l'intento architetturale di un *singolo cog*. Alcuni difetti
architetturali non riguardano un singolo cog: si manifestano solo quando due o più cog
si compongono. Le **primitive corpus** costituiscono il meccanismo per tali
verifiche cross-cog.

Questa pagina completa il catalogo delle primitive. Laddove le primitive per singolo cog
rispondono a «che aspetto ha *questo* cog?», le primitive corpus
rispondono a «che aspetto ha l'*intero grafo dei cog* nel suo
insieme?»

## 1. Perché una primitiva separata {#1-why-a-separate-primitive}

Le verifiche per singolo cog di `@arch_module(...)` si attivano durante la
compilazione del cog stesso — disciplina delle capability, integrità del ciclo di vita e il
catalogo a 46 pattern (`AP-001`..`AP-046`) dei difetti architetturali. Ma
un cog non può, da solo, sapere cose come:

- Se la propria catena `composes_with` formi un ciclo multi-hop.
- Se la fondazione dichiarata sia *coerente* con ogni
  cog raggiungibile transitivamente.
- Se le capability richieste in `requires` siano *esposte* da qualche
  cog altrove nel corpus (o registrate come esterne).
- Se qualche cog distante due o più hop regredisca nel ciclo di vita al di sotto del
  rango dichiarato da questo cog.

Ciascuna di queste è una proprietà emergente dell'intero grafo di composizione.
ATS-V le modella con lo schema dell'attributo `@arch_corpus(...)` e
`verum_kernel::arch_corpus::verify_corpus` (esercitato dai test del kernel
e da `verum audit --arch-discharges` tramite `arch_probe`), insieme al
walker CLI sull'intero corpus `verum audit --arch-corpus`. (Oggi
`parse_arch_corpus` non ha ancora chiamanti nel compilatore o nella CLI, e
`verum audit --arch-corpus` esegue il motore anti-pattern per singolo cog sui
moduli annotati anziché invocare direttamente `verify_corpus`.) La
superficie lato Verum risiede in
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
l'implementazione lato kernel risiede in
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. I quattro invarianti canonici di corpus {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

La dimensione del registro è fissata esattamente a **4** (imposta da
`corpus_invariant_roster_size_invariant()` sul lato Verum e da
`architectural_pin_4_invariants_in_canonical_list` nel kernel; consulta
[cross-side-pin](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

La chiusura transitiva degli archi `composes_with` è un DAG. Ciò
riguarda il corpus piuttosto che il singolo cog perché il rilevamento dei cicli
richiede il grafo completo: la dichiarazione locale del cog `A` che si
compone con `B` non contiene informazioni sul fatto che `B` (o la chiusura
transitiva di `B`) raggiunga `A`.

Il kernel esegue un rilevamento dei cicli depth-first (`check_no_circular_dependencies`)
sul grafo `composes_with` partendo da ciascun cog e segnala una
`CorpusViolation` che elenca ogni cog partecipante a un ciclo in
`affected_cogs` (coprendo sia gli auto-anelli diretti sia gli anelli multi-hop).

**Nota**: il difetto per singolo cog [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
controlla la partecipazione ai cicli per un singolo cog rispetto al grafo
`composes_graph` fornito; `NoCircularDependencies` aggrega tutti i cog ciclici
nell'intero corpus in un unico report a livello di corpus.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Ogni coppia di cog `(A, B)` nel corpus deve risiedere in fondazioni
compatibili:

- Se `A.foundation == B.foundation`, la coppia è banalmente coerente.
- Se `A.foundation` è direttamente sussunta da `B.foundation` (o viceversa)
  secondo le inclusioni canoniche `Mltt → Cic` e
  `Hott → Cubical`, la coppia è coerente senza alcun ponte.
- Altrimenti, `check_foundation_consistency` segnala una `CorpusViolation`
  (controlla l'uguaglianza e la sussunzione diretta tra le shape del corpus
  senza consultare `foundation_bridges` o i marcatori `@framework(...)`;
  i ponti espliciti documentano il confine per gli audit umani e sugli
  assiomi di framework).

Senza un ponte, raffinamenti validi nella fondazione di `A` possono valutarsi
in modo incompatibile in quella di `B`. I disallineamenti diretti tra peer attivano
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005);
le catene multi-hop attivano
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
tramite il walker transitivo dei peer (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Nessun cog nel corpus può dichiarare `stratum: MsfsStratum.LAbs`. `LAbs` è
il confine assoluto vuoto escluso da AFN-T α (Teorema MSFS 5.1) —
mai rivendicabile da un cog produttivo. Il difetto per singolo cog
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
rileva la dichiarazione locale; `NoLAbsClaim` ne è lo specchio di rete di sicurezza
del gate di corpus su ogni cog nel registro.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Per ogni cog `A` nel corpus, ogni voce di `A.requires`
deve soddisfare almeno una delle seguenti condizioni:

- Qualche cog `B` nel corpus espone la capability corrispondente
  (`B.exposes` la contiene).
- La capability è una capability personalizzata il cui tag compare nella
  ontologia canonica di base delle capability
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 voci di base: `logger`,
  `metrics`, `tracing`, `config_read`, `config_admin`,
  `supervisor_spawn`, `kernel_intrinsic`, delle quali `config_admin` e
  `kernel_intrinsic` impostano `transfers_privilege: true`).

Senza chiusura, il corpus presenta *requisiti non soddisfatti* — un cog richiede una
capability che né alcun cog peer espone né l'ontologia di base
registra come esterna.

## 3. I tipi diagnostici strutturati {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

Sul lato del kernel Rust (`verum_kernel::arch_corpus::CorpusViolation`),
il primo campo si chiama `invariant: CorpusInvariant`. `CorpusReport` è
l'esito aggregato. Una lista `violations` vuota indica che il corpus
ha superato tutti e quattro gli invarianti:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Gli helper pure-data di accompagnamento in `core.architecture.corpus` includono
`corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`
e `corpus_report_empty`. Da CLI, `verum audit --arch-corpus` esegue
l'analisi cross-cog sull'intero corpus ed esce con stato diverso da zero quando vengono
rilevate violazioni.

## 4. L'annotazione — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Laddove `@arch_module(...)` annota un singolo cog, `@arch_corpus(...)`
è lo schema di attributo a livello di radice per un binario o una libreria multi-cog.
Il parser del kernel (`verum_kernel::arch_parse::parse_arch_corpus` —
attualmente esercitato dai test unitari del kernel e non ancora collegato nel
driver del compilatore o della CLI) analizza due campi
nominali opzionali in `verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>` che seleziona quali invarianti
  verificare (ometterlo o passare `[]` attiva per impostazione predefinita tutti e quattro
  gli invarianti di base).
- **`foundation_bridges`** — lista di tuple a due elementi `(peer_cog,
  framework_corpus_label)` che autorizzano la composizione tra fondazioni diverse
  per il peer nominato.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Passare nomi di campi non riconosciuti a `@arch_corpus(...)` produce
`ArchParseError.UnknownField`. Quando `invariants` viene omesso, si applica
per impostazione predefinita l'intero elenco canonico dei 4 invarianti.

## 5. Walker transitivo dei peer (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Due anti-pattern nel catalogo a 46 pattern eseguono un'analisi **multi-hop**
sul corpus — si attivano quando una catena `composes_with` di lunghezza `≥ 2`
raggiunge un cog che viola il predicato, completando le verifiche a singolo
hop `AP-005` e `AP-009`:

| Anti-pattern | Predicato (profondità ≥ 2) | Risolutore |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` e nessuna delle due sussume direttamente l'altra | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` lungo la catena | `resolve_transitive_lifecycle_regressions` |

La primitiva grafo-teorica condivisa risiede in
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
come walker depth-first che espone `for_each_transitive_peer`:

| Parametro | Ruolo |
|-----------|-------|
| `start`    | Il nome del cog di partenza (`&str`). |
| `registry` | Il registro delle shape dei cog (`&BTreeMap<String, Shape>`), indicizzato per nome. |
| `visit`    | Una callback invocata una volta per peer raggiungibile, che restituisce `ControlFlow<()>`. |

Il walker emette `PeerVisit { path, shape }` per ogni cog raggiungibile a
profondità `≥ 1` (`start` stesso non viene emesso), con `path` che registra la
catena da `start` fino al cog visitato incluso. I risolutori per singolo AP filtrano
per `visit.depth() >= 2` (equivalente a `path.len() >= 3`, poiché la profondità 1
è già coperta da `AP-005` e `AP-009`).

### 5.1 Perché un walker condiviso {#5-1-why-a-shared-walker}

Consolidare l'attraversamento DFS, la deduplicazione dei cicli e il limite di profondità
in un unico modulo del kernel previene derive tra le verifiche multi-hop:

- **Semantica dei cicli coerente** — ogni verificatore transitivo condivide la
  stessa deduplicazione basata su insieme dei visitati.
- **Limite di profondità condiviso** — un'unica costante `MAX_TRANSITIVE_DEPTH` limita
  tutti gli attraversamenti transitivi.
- **Unico punto di riuso** — ulteriori verifiche multi-hop (come l'analisi
  multi-hop `AP-022 CapabilityLaundering`) si basano su
  `for_each_transitive_peer` anziché duplicare la logica DFS.

### 5.2 Prevenzione dei cicli {#5-2-cycle-prevention}

I grafi `composes_with` dovrebbero essere aciclici (`AP-003` e
`NoCircularDependencies` impongono l'aciclicità). Il walker si difende comunque
dai cicli quando `AP-003` non è ancora scattato o il registro è
parzialmente popolato: ogni nome di cog visitato viene registrato in un
`BTreeSet<String>`, e rivisitare qualsiasi cog già visto interrompe subito il percorso.

### 5.3 Limite di profondità {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` limita la profondità di ricorsione su grafi avversariali o
degeneri. Quando `path.len() >= MAX_TRANSITIVE_DEPTH`, il walker
smette di scendere ulteriormente lungo quel ramo e prosegue il resto
dell'attraversamento senza emettere visite più profonde.

## 6. Ponti tra fondazioni diverse — `@framework(...)` {#6-cross-foundation-bridges-framework}

Quando un corpus mescola fondazioni che non si trovano in una relazione di
sussunzione canonica (ad esempio `Foundation.ZfcTwoInacc` e
`Foundation.Cic`), la citazione del ponte viene registrata sulla dichiarazione di
collegamento con `@framework(bridge_corpus, "...")`, mentre le transizioni tra
livelli usano l'attributo dedicato `@bridge_tier(from: ..., to: ...)`:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Attributo / variante | Scarica / contrassegna | Note |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Citazione di ponte tra fondazioni | Enumerato da `verum audit --framework-axioms`; nomina il funtore di interpretazione citato senza ridimostrarlo nel kernel (non sopprime `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Lista di ponti `(peer_cog, corpus_label)` a livello di corpus | Analizzato da `verum_kernel::arch_parse::parse_arch_corpus` (testato nei test unitari del kernel; non ancora collegato alle verifiche di compilatore/CLI) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Annotazione di chiamata cross-tier | Analizzato da `verum_kernel::arch_parse::parse_bridge_tier` (non ancora consultato da `check_tier_mixing`) |
| `@framework(ats_v, "...")` | Citazione di kernel-discharge ATS-V | Documenta il contratto di discharge lato kernel |

I marcatori `@framework(...)` registrano in modo trasparente il confine fidato affinché
gli auditor (o gli artefatti di prova esterni in
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
possano esaminare ogni impegno tra fondazioni tramite
`verum audit --framework-axioms` e `verum audit --foundation-profiles`.

## 7. Disciplina per singolo cog che chiude il corpus {#7-per-cog-discipline-that-closes-the-corpus}

Diverse annotazioni ATS-V per singolo cog sono portanti per le verifiche di
corpus anche se dichiarano fatti relativi al singolo cog:

| Dichiarazione per singolo cog | Chiusura di corpus che la consuma |
|---|---|
| `composes_with: [...]` | Arco del grafo `NoCircularDependencies` + walker transitivo dei peer |
| `foundation: F` | Verifica per coppia di `FoundationConsistency` + `AP-019` |
| `stratum: S` | Filtro `NoLAbsClaim` (rifiuta `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Accoppiamento produttore/consumatore di `CapabilityClosure` |
| `lifecycle: L` | Analisi della catena di regressione transitiva del ciclo di vita `AP-024` |

Questa è la leva di ATS-V: ogni affermazione per singolo cog alimenta direttamente
gli invarianti a livello di corpus. I singoli cog dichiarano soltanto la propria
`ModuleShape` locale; il verificatore di corpus deriva le proprietà cross-cog dal
registro.

## 8. Composizione con @arch_module {#8-composition-with-archmodule}

Ogni cog in un corpus multi-cog dichiara il proprio intento per singolo cog tramite
`@arch_module(...)`; la radice del corpus dichiara la disciplina cross-cog tramite
`@arch_corpus(...)`. I due si compongono *per aggregazione*:

```verum
// per singolo cog (ogni cog nel corpus ne ha uno)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// radice del corpus (una per binario/libreria)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Durante la compilazione, la fase ATS-V esegue
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` per modulo,
producendo diagnostiche `AntiPatternViolation` dotate di codici stabili
`ATS-V-AP-NNN`. A livello di kernel-corpus,
`verum_kernel::arch_corpus::verify_corpus(...)` (esercitato da
`arch_probe` sotto `verum audit --arch-discharges` e dai test unitari del
kernel) valuta tutte e quattro le verifiche `CorpusInvariant` su un registro
delle shape ed emette record strutturati `CorpusViolation` che riportano il
tag dell'invariante (`"no_circular_dependencies"`, `"foundation_consistency"`,
`"no_l_abs_claim"` o `"capability_closure"`).

## 9. Integrazione con l'audit bundle {#9-audit-bundle-integration}

Sia le verifiche per singolo cog sia quelle cross-cog emergono tramite `verum audit`:

- **`verum audit --arch-corpus`** scorre ogni file `.vr` annotato,
  aggrega gli archi `mount` risolti in `composes_graph`, esegue il
  verificatore anti-pattern con peer montati, livelli/fondazioni/cicli di vita dei peer
  e risoluzione transitiva dei peer (non invoca `verify_corpus` né
  popola i campi di attraversamento del corpo non ancora collegati) e scrive
  `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** esegue il dispatch delle 20 intrinsic ATS-V di
  kernel-discharge (inclusa `kernel_arch_corpus_verify`,
  che esegue `verify_corpus` tramite `arch_probe`) e scrive
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** esegue la suite di audit gate e registra
  le diagnostiche legate all'esecuzione in `target/audit-reports/bundle.json`.

Un `CorpusReport` pulito (`corpus_report_is_load_bearing(r) == true`) e
zero violazioni in `verum audit --arch-corpus` stabiliscono le proprietà
architetturali cross-cog verificate.

## 10. Auto-applicazione — il corpus tipizza se stesso {#10-self-application-the-corpus-types-itself}

Il cog `core.architecture.corpus` *stesso* dichiara
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. Il corpus che
include il verificatore di corpus è verificato dal verificatore di corpus. Questa è
la disciplina di [auto-applicazione](../self-application.md): ATS-V tipizza
la propria implementazione con lo stesso meccanismo che offre al codice utente. I
quattro invarianti canonici si applicano a `core.architecture.corpus` tanto quanto
a qualsiasi cog utente:

- **`NoCircularDependencies`** — `core.architecture.corpus` non si
  compone con nulla che lo reimporti transitivamente.
- **`FoundationConsistency`** — ogni peer transitivo di
  `core.architecture.corpus` usa `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` dichiara `LFnd`, non
  `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` non richiede alcuna
  capability non prodotta.

## 11. Riferimenti incrociati {#11-cross-reference}

- [Panoramica del catalogo anti-pattern](../anti-patterns/overview.md)
- [Primitiva Capability — ontologia AT-1](./capability.md)
- [Test di pin incrociati](../cross-side-pin.md)
- [Superficie di operazionalizzazione](../operationalisation.md)
- [Auto-applicazione](../self-application.md)
- [Modellazione avversariale delle minacce](../red-team.md)
