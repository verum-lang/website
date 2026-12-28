---
sidebar_position: 5
title: "Lifecycle — tassonomia CVE a 7 simboli"
description: "Come Verum codifica la maturità di ogni artefatto architetturale: nove varianti mappate sui sette glifi canonici CVE."
slug: "/it/docs/architecture-types/primitives/lifecycle"
locale: "it"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — tassonomia CVE a 7 simboli {#lifecycle-cve-7-symbol-taxonomy}

Ogni cog Verum dichiara il proprio `ModuleShape.lifecycle` (nel kernel
`Shape.lifecycle`) — la posizione dell'artefatto nella
[tassonomia CVE a sette simboli](../cve/seven-symbols.md). La
dichiarazione viene letta dal meccanismo di audit, dal linter, dal
catalogo degli anti-pattern del compilatore e dalla superficie a doppio
pubblico che genera sia le viste per gli sviluppatori sia quelle per gli
auditor.

Questa pagina costituisce il riferimento operativo. Per il contesto
concettuale alla base dei sette simboli, leggere
[CVE — Costruttivo / Verificabile / Eseguibile](../cve/overview.md);
per la tabella canonica dei glifi, leggere
[CVE — sette simboli canonici](../cve/seven-symbols.md). Questa
pagina presuppone la conoscenza di entrambi.

## 1. La variante Lifecycle {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Nove varianti — sette di esse corrispondono ai glifi canonici CVE;
due (`Plan` e `Obsolete`) sono varianti legacy di ATS-V mantenute per
retrocompatibilità.

| Variante | Glifo CVE (`lifecycle_cve_glyph`) | Tag (`lifecycle_tag`) | Rango (`lifecycle_rank`) | Ammissibile in corpus maturo? |
|---------|-----------------------------------|-----------------------|-------------------------|---------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | sì (richiede chiusura CVE completa) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | sì |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | sì |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | sì |
| `Plan(target_completion)` | `"Plan"` (legacy) | `"plan"` | 3 | predefinito legacy se non annotato |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | il kernel richiede `@plan(...)` (`AP-034`, attualmente scatta incondizionatamente nel compilatore/CLI) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | no — vietato in `strict: true` (`AP-035`; flag del corpus non collegato) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | no — la citazione produce `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, legacy) | `"obsolete"` | 0 | no — sostituire prima della rimozione |

## 2. Sedi di dichiarazione {#2-declaration-sites}

Un cog dichiara Lifecycle una sola volta, nell'attributo `@arch_module(...)`
sulla propria istruzione `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Due corollari:

1. **Un solo Lifecycle per cog.** Lifecycle è un'asserzione a livello di
   modulo, non un attributo per singola funzione. La granularità della
   verifica a livello di funzione si esprime tramite `@verify(strategy)` (la
   scala di verifica).
   (In `verum_kernel::arch_parse::parse_lifecycle`, `Hypothesis(...)`
   normalizza attualmente a `ConfidenceLevel.Medium`, `Conditional(...)`
   normalizza la propria lista di condizioni a vuota e `Retracted(...)`
   normalizza `replacement` a `Maybe.None`; `@plan(...)` non viene ancora
   analizzato in `DiagnosticContext.has_plan_attribute`.)
2. **Valori predefiniti e rigore.** Quando `lifecycle` viene omesso da
   `@arch_module(...)`, `shape_default_for_unannotated()` lo imposta in modo
   predefinito su `Lifecycle.Plan("unspecified")`. Quando `strict: true` è
   attivo, il parser richiede la chiusura CVE completa (`cve_closure` o i tre
   campi piatti `cve_closure_*`), `AP-035` rifiuta `Lifecycle.Interpretation`,
   `AP-037` richiede `declarations.purpose` e per `Lifecycle.Theorem(...)`
   `AP-038` richiede `declarations.substrate`.

## 3. Ordinamento Lifecycle e disciplina delle citazioni {#3-lifecycle-ordering-and-citation-discipline}

Il poset su `Lifecycle` è *strutturalmente portante* nel verificatore
architetturale. [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
impone una sola disuguaglianza di rango rigorosa su ogni citazione diretta:

> Un cog con Lifecycle di rango `R` può citare solo cog con Lifecycle di
> rango `≥ R` (la violazione scatta ogni volta che
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

L'ordinamento dei ranghi è:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Conseguenze del poset dei ranghi:

- Un cog `[T]` `Theorem` (rango 6) può citare cog `[T]` (rango 6); citare
  qualsiasi cog di rango strettamente inferiore (come `[D]`/`[C]` a 5,
  `[P]` a 4 o `[H]` a 2) attiva `AP-009`.
- Un cog `[D]` `Definition` o `[C]` `Conditional` (rango 5) può citare
  `[T]` (6), `[D]` (5) o `[C]` (5), ma non `[P]` (4), `Plan` (3),
  `[H]` (2), `[I]` (1) o `[✗]`/`[O]` (0).
- Un cog `[P]` `Postulate` (rango 4) può citare rango `≥ 4`, e così via
  lungo il poset.

Un'insidia comune è la regressione *transitiva* del lifecycle: il cog `A`
(rango 6) cita il cog `B` (rango 6), il quale a sua volta cita il cog `C`
(rango 2 `[H]`). L'arco diretto `A → B` soddisfa `AP-009`, ma la catena
a 2 salti `A → B → C` attiva
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
tramite `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Guida operativa variante per variante {#4-variant-by-variant-operational-guide}

Ogni variante dispone di una disciplina consigliata per *quando usarla*,
*quali attributi aggiuntivi inserire* e *come farla maturare*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Quando:** il cog è completamente dimostrato, le sue asserzioni di verifica
si scaricano alla `VerifyStrategy` dichiarata e tutti e tre gli assi CVE
(Costruttivo, Verificabile, Eseguibile) sono chiusi.

**Attributi di accompagnamento:** `@verify(certified)` (o un'altra strategia
forte) sulle funzioni pubbliche, `cve_closure` completo (come record
`cve_closure: CveClosure { ... }` oppure nei campi piatti `cve_closure_C` /
`cve_closure_V_strategy` / `cve_closure_E`) e facoltativamente marcatori
`@framework(...)` per i risultati esterni citati. In **modalità strict**, il
cog deve inoltre dichiarare:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — soglie dichiarate
  che delimitano l'audit
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  dichiarazione del substrato cognitivo
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — richiesto ogni volta che
  `Foundation` si trova **al di fuori** dei sei profili di dominio CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**L'accezione dell'asse E.** Un Theorem `[T]` richiede E nell'accezione
**`StructuralReadiness`**, secondo
[Tre assi CVE §3.0](../cve/three-axes.md#three-senses). «Attualmente in
esecuzione in produzione» (`CurrentExecution`) ed «eseguito in passato»
(`PostFactumChronicle`) sono concetti distinti; confonderli con la prontezza
strutturale costituisce una collisione di registro.

**Applicazione.** Dichiarare `Lifecycle.Theorem(...)` senza una tripla CVE
completamente chiusa attiva
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) con severità
`Error` in `verum_kernel::arch_anti_pattern` **indipendentemente dal flag
`strict`** (chiusura AT-2 `check_theorem_cve_required_v`). Poiché
`CveIncomplete` è classificato come obbligo non soddisfatto
(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), la compilazione ordinaria lo
segnala come avviso recante `ATS-V-AP-010` così che il debito di prova non
si propaghi a cascata sui dipendenti, mentre `verum arch check --strict` e
`verum audit` lo trattano come un errore bloccante (e `strict: true`
richiede tutti e tre i campi CVE in fase di parsing). È questo il motivo per
cui le intestazioni della libreria standard usano come predefinito
`Lifecycle.Definition`: un modulo che definisce la propria superficie senza
rivendicare un teorema lo dichiara onestamente e passa a `Theorem` insieme
alla propria chiusura CVE.

**Percorso di maturazione:** nessuno — `[T]` è lo stato terminale. Per
*ritirare* un `[T]`, effettuare la transizione verso
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Esempio:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Quando:** il cog stabilisce un *confine* — tipi, voci dell'ontologia delle
capability, costanti di configurazione. Non c'è alcun teorema da dimostrare;
le definizioni costituiscono il contenuto.

**Attributi di accompagnamento:** `@derive(...)` per le derivazioni di
protocollo, `@repr(C)` per i record rilevanti ai fini FFI.

**Percorso di maturazione:** nessuno — `Definition` è terminale. Se il
confine acquisisce teoremi che richiedono uno scarico formale, passare a
`Conditional` o `Theorem` insieme alla chiusura CVE completa.

**Esempio:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Quando:** il cog è dimostrato *sotto ipotesi elencate*. Al di fuori delle
ipotesi, le asserzioni del cog non si applicano. Utile quando le prove si
basano su invarianti esterni (garanzie del sistema operativo, comportamenti
hardware o precondizioni esplicite di protocollo).

**Attributi di accompagnamento:** `@verify(formal)` (o superiore) sulle
funzioni che scaricano le proprietà condizionali.

**Percorso di maturazione:** scaricare le condizioni (passare a `[T]`)
oppure retrocedere a `[H]` se le condizioni non possono essere soddisfatte.

**Esempio:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(Nota: `parse_lifecycle` accetta attualmente `Lifecycle.Conditional(...)`
e memorizza una lista di condizioni vuota nella `Shape` risultante dal
parsing.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Quando:** il cog è accettato *senza* prova interna, in forza di una
citazione esterna: un articolo sottoposto a revisione paritaria, un corpus
di prove pubblicato o un assioma di scarico del kernel.

**Attributi di accompagnamento:** `@framework(name, "citation")` o
`@kernel_discharge("...")` sugli assiomi postulati in modo che
`verum audit --framework-axioms` e `verum audit --arch-discharges` li
enumerino.

**Percorso di maturazione:** tipicamente terminale. Per internalizzare un
postulato (sostituendo la fiducia esterna con una prova interna), passare a
`[C]` o `[T]` e rimuovere la citazione dell'assioma del framework.

**Esempio:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(legacy)* {#4-5-plan-targetcompletion-text-legacy}

**Quando:** lavoro pianificato, non ancora implementato. Distinto da `[P]`
Postulate (che porta con sé il supporto di una citazione esterna). Utilizzato
inoltre come `lifecycle` predefinito in `shape_default_for_unannotated()`
(`Lifecycle.Plan("unspecified")`).

**Perché mantenuto.** Le dichiarazioni esistenti
`@arch_module(lifecycle: Lifecycle.Plan(...))` rimangono supportate per
retrocompatibilità.

**Guida alla sostituzione.** Il nuovo codice dovrebbe preferire
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` abbinato a un piano di
maturazione esplicito (tenendo presente che `@plan(...)` non è ancora
collegato in `DiagnosticContext.has_plan_attribute`), `Postulate` per le
assunzioni citate e `Conditional` per le prove condizionali.

**Trattamento in audit.** `Plan` ha rango `3` (sopra `Hypothesis` a 2 e sotto
`Postulate` a 4) e tag `"plan"` / glifo `"Plan"`. Non attiva un errore di
per sé, sebbene i cog di rango superiore (`Theorem`, `Definition`,
`Conditional`, `Postulate`) non possano citare un cog `Plan` senza attivare
`AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Quando:** speculazione o progettazione attiva ancora priva di prove o test.
Nel predicato del kernel `check_hypothesis_without_maturation_plan`, un
cog `[H]` privo di `ctx.has_plan_attribute` attiva
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` in modalità strict, `Warning` in modalità soft). Nell'attuale
passaggio del compilatore e della CLI, `@plan(...)` non viene ancora
analizzato in `has_plan_attribute`, quindi `AP-034` scatta su ogni cog
`Lifecycle.Hypothesis` (e `parse_lifecycle` normalizza il livello di
confidenza risultante dal parsing a `ConfidenceLevel.Medium`).

**Attributi di accompagnamento:** `@plan(target: "...", milestones: [...])`
(convenzione documentale finché non sarà collegato in `has_plan_attribute`).

**Percorso di maturazione:** man mano che il cog matura, effettuare la
transizione verso:

- `Conditional(...)` una volta disponibile una prova sotto ipotesi esplicite,
- `Theorem(...)` una volta disponibile una prova incondizionata con chiusura CVE completa, oppure
- `Retracted(...)` se l'ipotesi viene abbandonata o confutata.

**Esempio:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Quando:** il cog è stato steso con tutti e tre gli assi CVE assenti e
senza piano di maturazione. *Solo transitorio*. Un corpus maturo contiene
zero voci `[I]` — ogni Interpretation deve maturare verso uno stato
superiore oppure essere rimossa prima del rilascio.

In modalità `strict: true` (oppure quando `ctx.in_mature_corpus` è
impostato nei controlli del kernel — `phase_ats_v` e
`verum audit --arch-corpus` lasciano attualmente `in_mature_corpus` a
`false`, quindi sul percorso compilatore/CLI lo attiva solo `strict: true`),
dichiarare `Lifecycle.Interpretation(...)` attiva
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), e `lifecycle_is_mature_corpus_forbidden` restituisce `true`
esclusivamente per `Interpretation`.

**Percorso di maturazione:** dimostrare (`→ [T]` / `[C]`), declassare con
un piano (`→ [H]` + `@plan(...)`) oppure eliminare.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Quando:** l'artefatto è stato deliberatamente ritirato — confutato,
deprecato o escluso dall'ambito. La registrazione viene conservata come
*esempio negativo* nella cronaca dell'audit.

Citare un cog `[✗]` da qualsiasi lifecycle non ritirato attiva
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
con severità `Error`, indipendentemente dal rango del cog citante. (Un cog
`[✗]` che cita un altro cog `[✗]` è consentito per il collegamento nella
cronaca.)

**Esempio:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Nota: `parse_lifecycle` acquisisce attualmente il primo argomento stringa
come `reason` e imposta `replacement` a `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(legacy)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Quando:** deprecato e pianificato per la rimozione. Meno rigoroso rispetto
a `[✗]` Retracted: l'artefatto continua a funzionare mentre i chiamanti
migrano e citarlo non attiva `AP-033` (tuttavia i cog di rango superiore che
citano un cog `Obsolete` di rango 0 attivano comunque
`AP-009 LifecycleRegression`).

**Guida alla sostituzione.** Il nuovo codice dovrebbe preferire
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` per i ritiri
espliciti e `Lifecycle.Definition` per i moduli di confine `[D]`.

## 5. Riepilogo dei controlli a tempo di compilazione {#5-compile-time-checks-summary}

Il type checker architetturale applica i seguenti controlli relativi a
Lifecycle in `verum_kernel::arch_anti_pattern` e `verum_kernel::arch_parse`:

| Controllo | Codice / Errore | Quando scatta |
|-------|--------------|---------------|
| Il cog citante ha rango strettamente superiore al cog citato | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | citazione diretta |
| Catena transitiva (`depth ≥ 2`) raggiunge un cog di rango inferiore | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | esplorazione transitiva dei pari |
| `Lifecycle.Theorem(...)` senza chiusura CVE completa (o `strict: true` privo di assi CVE) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | dichiarazione / arch-check |
| Cog attivo cita un cog `[✗]` `Retracted` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | citazione diretta |
| `[H]` `Hypothesis` senza `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | sede di dichiarazione (`@plan` non collegato, quindi scatta attualmente su tutti i cog `Hypothesis`) |
| `[I]` `Interpretation` in `strict: true` (o `in_mature_corpus` del kernel) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | sede di dichiarazione (`strict: true` nel compilatore/CLI) |
| `[T]` `Theorem` rigoroso senza `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | sede di dichiarazione |
| `[T]` `Theorem` sotto fondazione non-CHL senza `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | sede di dichiarazione |

Tutti questi controlli vengono eseguiti staticamente a tempo di
compilazione o di audit con overhead a runtime pari a zero.

## 6. Enumerazione in fase di audit {#6-audit-time-enumeration}

`verum audit --arch-corpus` attraversa ogni cog annotato, esegue tutti i 46
controlli anti-pattern sull'intero corpus, stampa una tabella per cog e
scrive `target/audit-reports/arch-corpus.json` (che registra per ciascun
cog `lifecycle_tag`, `foundation`, `stratum`, `mount_count` e `violations`):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Passare `--format json` per emettere il payload JSON strutturato
direttamente su stdout per l'archiviazione a valle o per query sulla
distribuzione dei lifecycle.

## 7. Accesso programmatico {#7-programmatic-access}

Entrambi i lati espongono funzioni di accesso pure allineate e fissate da
[`cross-side-pin`](../cross-side-pin.md):

**Lato Verum (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — tag a singolo token
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — glifo canonico
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — rango intero `0..=6` usato da
  `AP-009` e `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `true` sse `Interpretation(_)`.

**Lato kernel (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — unica fonte di verità che restituisce
  `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` e
  `lifecycle.is_mature_corpus_forbidden()` — proiezioni su `meta()`.

## 8. Riferimenti incrociati {#8-cross-references}

- [Panoramica CVE](../cve/overview.md) — il quadro universale di
  correttezza.
- [CVE — sette simboli canonici](../cve/seven-symbols.md) — il riferimento
  dei glifi.
- [CVE — sette livelli](../cve/seven-layers.md) — dove si colloca Lifecycle
  nell'applicazione stratificata di CVE.
- [Shape](./shape.md) — il contenitore aggregato di cui Lifecycle è un campo.
- [Anti-pattern AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Anti-pattern AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Anti-pattern AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Anti-pattern AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Anti-pattern AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Anti-pattern AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
