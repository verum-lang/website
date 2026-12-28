---
sidebar_position: 4
title: "CVE — Sette simboli canonici"
description: "La tassonomia a sette glifi che classifica ogni artefatto Verum: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/it/docs/architecture-types/cve/seven-symbols"
locale: "it"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — Sette simboli canonici {#cve-seven-canonical-symbols}

## Auto-applicazione CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definizione (i sette glifi sono definiti qui; i siti
a valle usano le definizioni). Pin trasversale:
`pin_lifecycle_variants_aligned` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

Ogni artefatto Verum reca esattamente uno dei sette stati canonici CVE,
esposto come glifo compatto. I glifi vengono utilizzati nei report di
audit, nella primitiva ATS-V [`Lifecycle`](../primitives/lifecycle.md) e
nella diagnostica emessa dal compilatore, dal linter e dall'LSP.

I sette simboli coprono *ogni* cella produttiva della
[tavola di verità CVE](./seven-configurations.md). Le configurazioni non
presenti nella tabella non sono omesse — sono transitorie oppure
irraggiungibili nella pratica (un'asserzione «verificabile ma non
costruttiva» non è stabile).

## 1. La tassonomia in sintesi {#1-the-taxonomy-at-a-glance}

| Glifo | Nome variante | C | V | E | Riepilogo in una riga |
|---|---|---|---|---|---|
| `[T]` | Teorema | presente | presente | presente | Chiusura completa — dimostrato, eseguibile, l'asserzione più forte. |
| `[D]` | Definizione | presente | banale | presente | Confine fissato per stipulazione; nulla da dimostrare. |
| `[C]` | Condizionale | cond. | cond. | cond. | Dimostrato sotto le ipotesi elencate. |
| `[P]` | Postulato | presente | esterna | presente | Accettato tramite citazione esterna. |
| `[H]` | Ipotesi | parziale | assente | assente | Speculativa, con un piano di maturazione. |
| `[I]` | Interpretazione | assente | assente | assente | Solo descrittiva; stato transitorio. |
| `[✗]` | Ritrattato | n/d | n/d | n/d | Ritirato; record conservato come esempio negativo. |

Un distinto stato legacy — `Obsolete` (reso come `"O"` da
`lifecycle_cve_glyph`) — è mantenuto per «deprecato, pianificato per la
rimozione». È *meno* restrittivo di `[✗]` Ritrattato: l'artefatto
continua a funzionare ma ne è prevista la sostituzione. Il nuovo codice
dovrebbe preferire `[✗]` per i ritiri deliberati.

### 1.1. I tre sensi di E (eseguibilità) {#three-senses-of-e}

L'asse CVE-E disambigua tre sensi operativamente distinti di
«eseguibile» — si veda [tre assi §3.0](./three-axes.md#three-senses)
per la disambiguazione canonica:

| Senso | Significato | Canonico per E? |
|---|---|---|
| **Prontezza strutturale** | L'artefatto ammette una rappresentazione funzionante distribuibile in un ambiente idoneo | Sì — QUESTO È l'asse E |
| **Esecuzione corrente** | L'artefatto è attualmente in esecuzione in produzione | Più forte — caratterizza la maturità L0, NON l'asse E |
| **Cronaca a posteriori** | Storia accumulata delle esecuzioni passate | Materiale per la cronaca di antifragilità §15, NON l'asse E |

L'enum `ExecutabilitySense` lato Verum
(`core.architecture.types.ExecutabilitySense`) li espone tutti e
tre; il pin di correttezza `executability_sense_canonical_unique`
(`core/architecture/types.vr`) impone che esattamente uno di essi
(`StructuralReadiness`) ancori CVE-E. Confondere i sensi costituisce
una collisione di registro e produce difetti silenziosi nella cronaca
di audit (l'audit legge «eseguibile» ma l'artefatto non è distribuibile,
o viceversa).

La tassonomia a sette simboli tratta E nel **senso della prontezza
strutturale**: un Teorema `[T]` richiede che l'artefatto sia
distribuibile, non semplicemente «in esecuzione oggi» o «eseguito ieri».

## 2. Il poset di Lifecycle {#2-the-lifecycle-poset}

I sette simboli (più i legacy `Plan` e `Obsolete`) formano un ordine
parziale rispetto a `rank`. L'anti-pattern
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
utilizza questo ordinamento per respingere le citazioni che procedono da
un artefatto di rango elevato a un artefatto citato di rango
strettamente inferiore.

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (peers)     │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V legacy — committed but not built)    │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (peers)         │
                                                            │
   ↑ a high-rank artefact MAY cite a high-rank artefact ───┘
   ↓ a high-rank artefact MUST NOT cite a low-rank artefact
```

Il poset non è un ordine totale — `[D]` e `[C]` sono pari grado (rango 5),
così come `[✗]` e `[O]` sono pari grado (rango 0). Il poset è preservato
attraverso import, `mount` e archi `composes_with`. Un cog `[T]` che
cita un cog `[H]` produce una diagnostica a tempo di compilazione
`LifecycleRegression` con il nome del cog citante, il nome del cog citato
e la differenza di rango.

## 3. Specifica glifo per glifo {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Teorema — chiusura CVE completa {#3-1-t-theorem-full-cve-closure}

**Variante:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — tutti e tre gli assi positivi.

**Costruttore:** esplicito, computabile, di prima classe.
**Controllo:** algoritmico, limitato, verificabile dal kernel.
**Eseguibile:** si estrae in codice eseguibile senza alcun fallback di
verifica a runtime.

**Quando usarlo:** l'artefatto è interamente dimostrato, la prova è
ri-verificata dal kernel fidato e il comportamento a runtime corrisponde
alla specifica. L'asserzione più forte che Verum possa esprimere. Un cog
`Theorem` *può* essere citato da qualsiasi altro ciclo di vita, può
essere estratto verso qualsiasi target ed è l'unico ciclo di vita idoneo
per la marcatura «safety-critical».

**Esempio svolto:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

La decorazione `@verify(certified)` scarica la post-condizione mediante
motori di verifica a convalida incrociata, esporta un certificato di
prova e lo ri-verifica attraverso il kernel. L'annotazione
`Lifecycle.Theorem("v1.0")` (insieme ai relativi campi obbligatori di
chiusura CVE per AT-2 / `AP-010`) fissa questo fatto al livello
architetturale.

### 3.2 `[D]` Definizione — confine per stipulazione {#3-2-d-definition-boundary-by-fiat}

**Variante:** `Lifecycle.Definition`

**CVE:** C ∧ banale ∧ E — costruttore presente, controllo banale (le
definizioni non hanno contenuto da verificare), eseguibile in senso
banale (le definizioni si riducono a se stesse).

**Quando usarlo:** l'artefatto stabilisce un *confine* — una
dichiarazione di tipo, una voce dell'ontologia delle capacità, una
costante fondazionale. Non vi è alcun teorema da dimostrare; la
definizione *è* il contenuto.

**Esempio svolto:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` definisce che cosa significhi essere un URL di database in
questa codebase. Non vi è alcun teorema da dimostrare sulla definizione
stessa; il codice a valle che produce un `DatabaseUrl` deve soddisfare
il tipo di raffinamento, ma lo stato CVE della definizione è `[D]`.

### 3.3 `[C]` Condizionale — dimostrato sotto ipotesi {#3-3-c-conditional-proven-under-hypotheses}

**Variante:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *relativamente alle condizioni elencate*. Al di
fuori delle condizioni, l'artefatto è indefinito; al loro interno, si
legge come un Teorema `[T]`.

**Quando usarlo:** la prova si fonda su assunzioni che l'artefatto non
scarica autonomamente — tipicamente restrizioni di capacità, invarianti
dell'ambiente o asserzioni esterne di correttezza. Le condizioni sono
elencate testualmente affinché gli auditor a valle possano verificarle al
sito di chiamata.

**Esempio svolto:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

La correttezza della funzione è condizionata al fatto che `fs.realpath`
restituisca un percorso canonico — una proprietà che il sistema operativo
circostante deve al programma. Gli auditor verificano esternamente le
condizioni; l'artefatto stesso è `[C]`.

### 3.4 `[P]` Postulato — accettato tramite citazione {#3-4-p-postulate-accepted-via-citation}

**Variante:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ esterna ∧ E — costruttore presente, controllo delegato a
una base fidata esterna, eseguibile.

**Quando usarlo:** l'artefatto è accettato *senza* una prova interna,
sulla base di una citazione esterna: un articolo sottoposto a peer
review, un corpus di prove pubblicato, un assioma di scarico del kernel.
La citazione è obbligatoria e leggibile dalle macchine.

**Esempio svolto:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

Il cog dichiara che il proprio contenuto poggia sulla regola
`K-Universe-Ascent` del kernel, a sua volta accettata dalla base fidata.
Nota che `@framework(...)` si applica alle dichiarazioni `axiom` /
`theorem` / `lemma` / `corollary` all'interno del modulo (non
all'intestazione `module` stessa) in modo che
`verum audit --framework-axioms` enumeri ciascun elemento citato.

### 3.5 `[H]` Ipotesi — speculativa con un piano {#3-5-h-hypothesis-speculative-with-a-plan}

**Variante:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-parziale ∧ V-assente ∧ E-assente — la formulazione può essere
presente, ma senza controllo e senza forma eseguibile.

**Quando usarlo:** l'artefatto è una *scommessa* che il team sta facendo
— formulato, graduato per confidenza (`Low` / `Medium` / `High`), ma né
dimostrato né implementato. Un artefatto `[H]` è affiancato da un piano
di maturazione; nel catalogo del kernel, un'ipotesi senza piano attiva
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(Nell'attuale passo di parser/compilatore, `@plan(...)` non è ancora
collegato a `DiagnosticContext.has_plan_attribute`, quindi `AP-034` si
attiva attualmente su ogni cog `Lifecycle.Hypothesis`; inoltre
`parse_lifecycle` normalizza `Hypothesis(...)` a `ConfidenceLevel.Medium`,
`Conditional(...)` a un elenco vuoto di condizioni e `Retracted(...)` a
`replacement: Maybe.None`.)

**Esempio svolto:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

Il cog è in fase di progettazione attiva. Il codice di produzione NON DEVE
citarlo: citare `[H]` (rango 2) da un Teorema `[T]` (rango 6) o da
qualsiasi cog di rango superiore attiva `AP-009 LifecycleRegression` (e
catene multi-salto attivano `AP-024 TransitiveLifecycleRegression`).

### 3.6 `[I]` Interpretazione — solo descrittiva {#3-6-i-interpretation-descriptive-only}

**Variante:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-assente ∧ V-assente ∧ E-assente — nessuno dei tre assi è
presente. L'artefatto esiste *soltanto* come prosa descrittiva.

**Quando usarla:** *transitoria* — l'artefatto è stato messo per iscritto
ma non è ancora stato ri-articolato in alcuno degli stati superiori. I
corpus maturi DEVONO contenere zero voci `[I]`.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
segnala qualsiasi annotazione `[I]` su un cog dichiarato in modalità
`strict: true` o all'interno di un corpus maturo; la diagnostica costringe
l'autore a promuovere l'artefatto (`[H]` con un piano, `[C]` con
condizioni, o superiore) oppure a rimuovere l'annotazione.

**Perché esista:** durante l'esplorazione architetturale iniziale, alcuni
artefatti vengono annotati prima che qualsiasi componente del meccanismo
C/V/E sia realizzato. Chiamare lo stato `[I]` anziché «todo» costringe
il team a farlo maturare esplicitamente o a ritrattarlo esplicitamente —
non esiste alcun percorso silenzioso da `[I]` a «in produzione».

### 3.7 `[✗]` Ritrattato — ritirato {#37-retracted--withdrawn}

**Variante:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** non applicabile — l'artefatto è stato ritirato.

**Quando usarlo:** un artefatto precedentemente dichiarato è stato
confutato, deprecato o sostituito. Il record viene conservato come
*esempio negativo* nella cronaca di audit, ma nessun cog attivo può
citare un `[✗]`.

Un'annotazione `[✗]` DEVE recare:

1. Una `reason` — perché è stato ritrattato? (confutato, sostituito,
   ambito rimosso, ecc.)
2. Un `replacement` opzionale — il nome canonico dell'artefatto che lo
   sostituisce, se presente.

Citare un cog `[✗]` da un ciclo di vita attivo produce un errore a tempo
di compilazione
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. Le varianti legacy `Plan` e `Obsolete` {#4-the-legacy-plan-and-obsolete-variants}

Esistono due ulteriori varianti di `Lifecycle` per retrocompatibilità:

- **`Plan(target_completion: Text)`** — la variante legacy ATS-V per
  «impegnato ma non ancora implementato». Distinta da `[P]` Postulato;
  `lifecycle_cve_glyph` restituisce il letterale `"Plan"` (al di fuori
  dell'alfabeto a sette simboli). Il nuovo codice DOVREBBE preferire
  `[H]` Ipotesi (accompagnata da un piano di maturazione; si noti che
  `@plan(...)` non è ancora collegato a `has_plan_attribute`), oppure
  `[D]` Definizione
  con implementazioni stub.
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — la variante
  legacy per «deprecato, pianificato per la rimozione» (resa come `"O"`
  da `lifecycle_cve_glyph`; campo del kernel `deprecation_reason`).
  Distinta da `[✗]` Ritrattato: l'artefatto continua a funzionare ma ne
  è prevista la sostituzione. Gli artefatti storici conservano la
  variante; le nuove deprecazioni dovrebbero preferire `[✗]`.

I sette glifi canonici costituiscono la tassonomia *primaria*; le
varianti legacy esistono a fini di migrazione.

## 5. Resa dei glifi sulle diverse superfici {#5-glyph-rendering-across-surfaces}

| Superficie | Resa di `[T]` Teorema |
|---|---|
| Codice sorgente (Verum) | `Lifecycle.Theorem("v1.0")` |
| Messaggio diagnostico | `[T]` |
| Kernel `verum_kernel::arch::Lifecycle::meta()` | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| JSON del corpus di audit (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| Hover LSP (`verum_lsp/src/hover.rs`) | Non ancora reso (l'hover LSP mostra attualmente tipi/doc degli elementi, non i glifi `@arch_module` / `Lifecycle`) |

`verum export` supporta soltanto `typed-ir` e `owl2-fs` e rifiuta
con errore fail-closed (codice di uscita `106`) l'esportazione di teoremi
verso assistenti di prova esterni (`coq`, `lean`, `agda`, `dedukti`,
`metamath`) (solo il catalogo astratto delle regole del kernel viene emesso
separatamente da `verum audit --kernel-soundness`).

Le rese sono stabili tra le versioni. I token canonici dei glifi sono
`"T"`, `"D"`, `"C"`, `"P"`, `"H"`, `"I"`, `"✗"` (segno di spunta X
Unicode, U+2717), più `"O"` per la variante legacy `Obsolete` e `"Plan"`
per la variante legacy `Plan`.

## 6. Accesso programmatico al glifo CVE di un cog {#6-programmatic-access-to-a-cog-s-cve-glyph}

Sul **lato kernel Rust**, `verum_kernel::arch::Lifecycle` espone
`.cve_glyph() -> &'static str`, `.tag() -> &'static str` e
`.rank() -> u8` (tutte proiezioni sottili su
`verum_kernel::arch::Lifecycle::meta()`).

Sul **lato stdlib Verum**, `core.architecture.types` espone le funzioni
pure sui dati corrispondenti `lifecycle_cve_glyph`, `lifecycle_tag` e
`lifecycle_rank` su `ModuleShape.lifecycle`:

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

Gli strumenti e i consumatori lato Verum dovrebbero invocare questi
metodi di accesso canonici anziché ri-derivare i glifi dai nomi delle
varianti. Per la dichiarazione completa del tipo `Lifecycle` e l'elenco
degli helper si veda
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md).

## 7. Riferimenti incrociati {#7-cross-references}

Marcatori di relazione secondo la convenzione introdotta in
[tre assi §5](./three-axes.md#5-cross-references):

- *frame:* [Tre assi](./three-axes.md) — assi ortogonali C/V/E le cui
  configurazioni producono questi sette glifi.
- *frame:* [Sette configurazioni](./seven-configurations.md) — semantica
  della tavola di verità alla base di ciascun glifo.
- *refinement:* [Sette livelli](./seven-layers.md) — applicazione
  stratificata del quadro CVE attraverso oggetto / prova / metodo /
  fondamento / forma / comunicazione / quadro.
- *refinement:* [Igiene dell'articolazione](./articulation-hygiene.md) —
  divieti di registro CVE-L6 sull'auto-applicazione.
- *operationalisation:* [primitives/lifecycle](../primitives/lifecycle.md) —
  la primitiva ATS-V `Lifecycle` che trasporta questi glifi.
- *operationalisation:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  e [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — anti-pattern che consumano l'ordinamento del ciclo di vita.
