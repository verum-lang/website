---
sidebar_position: 8
title: "Stratum — strato di ammissibilità logica"
description: "La primitiva MsfsStratum: il profilo di ammissibilità logica di un cog (LFnd / LCls / LClsTop / LAbs — costruttivo / classico / classico+riflessione / assoluto). LAbs è incondizionatamente inammissibile per AFN-T α (AP-011)."
slug: "/it/docs/architecture-types/primitives/stratum"
locale: "it"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — strato di ammissibilità logica {#stratum-logical-admissibility-stratum}

Uno **strato** (*stratum*) in ATS-V è il **profilo di ammissibilità
logica** di un cog: quali principi di ragionamento il suo contenuto è
autorizzato a usare e come si compone attraverso il reticolo degli strati.
La primitiva `Stratum` risponde alla domanda *«quanto impegno logico
porta con sé questo cog?»*.

:::info{title="Prestito terminologico — non la stratificazione MSFS di 𝔐"}
I nomi delle varianti `LFnd` / `LCls` / `LClsTop` / `LAbs` sono presi in
prestito da MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
ma lo strato ATS-V misura una **cosa diversa**. In MSFS propriamente
detto, gli strati classificano gli oggetti dello spazio dei moduli `𝔐`
**per ruolo** — `L_Fnd` = fondazioni ricche (R1)–(R5), `L_Cls` =
*classificatori* (M1)–(M5) (meta-framework come gli ∞-cosmi o le
Fondazioni Univalenti, non «sistemi classici»), `L_Cls^⊤` = classificatori
massimali — mentre lo strato ATS-V gradua l'*impegno di ragionamento* di
un cog: costruttivo → classico → classico + riflessione → assoluto. Le due
scale si toccano soltanto al vertice: `LAbs` è inammissibile qui
*perché* AFN-T dimostra lì che `L_Abs = ∅`. Per la coordinata MSFS fedele
all'articolo di un teorema, si veda
[Coordinata MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Quattro strati, in ordine di impegno logico crescente:

| Stratum | Tag (`stratum_tag`) | Lettura | Ammissibilità (`stratum_is_admissible`) |
|---------|---------------------|---------|-----------------------------------------|
| **`LFnd`** | `"l_fnd"` | Livello fondazionale — contenuto di base costruttivo | `true` (predefinito) |
| **`LCls`** | `"l_cls"` | Livello classico — principi di ragionamento classici | `true` |
| **`LClsTop`** | `"l_cls_top"` | Livello classico-apicale — ragionamento classico con riflessione di livello superiore | `true` |
| **`LAbs`** | `"l_abs"` | Livello assoluto — quantificazione assoluta / riflessiva | `false` — **incondizionatamente inammissibile** per AFN-T α (Teorema 5.1 di MSFS) |

## 1. Perché una stratificazione? {#1-why-a-stratification}

La disciplina MSFS affronta un nodo fondamentale nei fondamenti formali:
man mano che si sale nella forza dimostrativa, si acquisiscono principi di
ragionamento più potenti ma anche impegni meta-teorici più forti. Una
stratificazione esplicita mantiene i contenuti forti *indirizzabili*
impedendo al contempo che un'asserzione priva di qualificazioni raggiunga
il confine assoluto impossibile.

`MsfsStratum` di Verum rende questa stratificazione di prima classe. Lo
strato di un cog è dichiarato in `@arch_module(stratum: ...)` e fatto
rispettare da
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
e dall'invariante di corpus [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. I quattro strati nel dettaglio {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — fondazionale {#2-1-lfnd-foundational}

Il livello di base. Il contenuto a questo livello:

- Usa ragionamento costruttivo senza assiomi classici (LEM, AC).
- È ammissibile sotto ogni profilo `Foundation`.

È lo strato predefinito in `shape_default_for_unannotated()`. La maggior
parte dei cog applicativi e di libreria standard rimane a `LFnd`.

### 2.2 `LCls` — classico {#2-2-lcls-classical}

Il livello classico. Il contenuto a questo livello:

- Può usare principi classici (quali LEM o AC).
- Si abbina naturalmente alle fondazioni classiche (`ZfcTwoInacc`, `Cic`).
- Sotto fondazioni puramente costruttive (`Hott`, `Cubical`), le ipotesi
  classiche dovrebbero essere isolate come condizioni esplicite o ponti.

### 2.3 `LClsTop` — classico con riflessione di livello superiore {#2-3-lclstop-classical-with-top-level-reflection}

Il livello classico-apicale aggiunge la riflessione di livello superiore —
il ragionamento su principi di riflessione al vertice della scala
ammissibile:

- Combina i principi classici con lo scarico mediante torre di riflessione
  (si veda [torre di riflessione](../../verification/reflection-tower.md)).
- È lo strato ammissibile più alto in ATS-V
  (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — assoluto {#2-4-labs-absolute}

Il livello assoluto rappresenta la quantificazione assoluta senza
restrizioni, che AFN-T α (Teorema 5.1 di MSFS) dimostra essere
uniformemente vuota (`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` restituisce `false`
  incondizionatamente (fissato da `stratum_l_abs_unique_inadmissible()` in
  `core.architecture.types` e da `msfs_stratum_l_abs_is_inadmissible` in
  `verum_kernel::arch`).
- Dichiarare `stratum: MsfsStratum.LAbs` fallisce incondizionatamente
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  con severità `Error` e l'invariante di corpus
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

La variante esiste in `MsfsStratum` precisamente affinché un tentativo di
rivendicare il confine assoluto sia rappresentabile, analizzabile dal
parser e respinto deterministicamente dal checker anziché ignorato
silenziosamente.

## 3. La verifica di ammissibilità dello strato {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) scatta con
severità `Error` ogniqualvolta un cog dichiara `stratum: MsfsStratum.LAbs`:

```verum
// ERRORE: attiva ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Riepilogo diagnostico:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

Il rimedio consiste sempre nello scegliere uno strato ammissibile da
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` corrispondente
all'effettiva disciplina di ragionamento del cog.

## 4. Perché `LAbs` non ammette eccezioni — helper e composizione {#4-why-labs-has-no-override-helpers-and-composition}

A differenza delle chiamate tra livelli (`@bridge_tier`) o delle suture tra
fondazioni (`@framework(bridge_corpus, ...)`), `MsfsStratum.LAbs` non
ammette **alcun** attributo di deroga o certificato di uscita: AFN-T α
dimostra che lo strato è vuoto, quindi sia la verifica sul singolo cog
(`AP-011`) sia la verifica sull'intero corpus
(`CorpusInvariant.NoLAbsClaim`) lo respingono incondizionatamente.

Attraverso la composizione a coppie `compose(A, B)` in
`verum_kernel::arch_composition`:

- Se `A.stratum` oppure `B.stratum` è `LAbs`, la composizione viene
  respinta con `AP-011 AbsoluteBoundaryAttempt`.
- Altrimenti, la Shape composta assume il **meet** (`min`) lungo la catena
  ammissibile `LFnd < LCls < LClsTop`: ad esempio, comporre un cog `LFnd`
  con un cog `LCls` produce `LFnd`.

Helper puri su dati in `core.architecture.types` (rispecchiati su
`verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` per `LAbs`,
  `true` per `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — vincolo di correttezza
  che asserisce che `LAbs` è l'unica variante inammissibile.

## 5. Le verifiche su coordinate MSFS e allineamento delle fondazioni {#5-the-msfs-coordinate-and-foundation-alignment-audits}

La dichiarazione `(Foundation, MsfsStratum)` per singolo cog di ATS-V
opera insieme al macchinario della coordinata MSFS a livello di teorema di
Verum:

- **`verum audit --arch-corpus`** esplora ogni cog annotato, riporta i tag
  `foundation` e `stratum` di ciascun cog ed esegue le verifiche
  anti-pattern collegate al corpus — incluse
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (`LAbs` inammissibile) e
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (disallineamenti di fondazione tra cog). La verifica corpo-vs-fondazione
  dichiarata
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  viene eseguita nella fase `phase_ats_v` del compilatore (si noti che
  `verum audit --arch-corpus` lascia vuoto
  `foreign_foundation_constructs`).
- **`verum audit --coord`**, **`--coord-consistency`** e **`--no-coord`**
  calcolano e validano la coordinata MSFS a livello di teorema
  `(Framework, ν, τ)` sui termini di prova (si veda
  [Coordinata MSFS](../../verification/msfs-coord.md)).

Disciplina consigliata di accoppiamento `(Foundation, Stratum)`:

| Foundation | Stratum | Ciclo di vita tipico |
|------------|---------|----------------------|
| `ZfcTwoInacc` | `LFnd` | Qualsiasi stato ammissibile (`Definition`, `Conditional`, `Postulate`, `Theorem` con chiusura CVE) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` con assunzioni classiche esplicite |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` sotto scarico di torre di riflessione |
| `Hott` / `Cubical` | `LFnd` | Contenuto costruttivo univalente/cubico |
| Qualsiasi | `LAbs` | **Vietato** (`AP-011` e `CorpusInvariant.NoLAbsClaim`) |

## 6. Stratum e il pattern di mescolanza dei registri {#6-stratum-and-the-register-mixing-pattern}

Stratum (`MsfsStratum`) e
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) sono
verifiche distinte e complementari:

- **`MsfsStratum`** gradua l'*impegno di ragionamento logico* di un cog
  (`LFnd` / `LCls` / `LClsTop` / `LAbs` vietato), fatto rispettare da
  `AP-011` e `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** fa rispettare il divieto di registro
  antifilosofico CVE L6 (`verum_kernel::arch_anti_pattern::check_register_mixing`):
  i teoremi formali non devono citare registri epistemici vietati
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) come
  giustificazione portante, indipendentemente dallo strato ammissibile
  occupato dal cog.

Anche a `LCls` o `LClsTop`, le giustificazioni portanti devono rimanere
strutturali, scaricate dal kernel oppure citate formalmente tramite
`@framework(...)`.

## 7. Comportamento predefinito dello strato {#7-default-stratum-behaviour}

I cog privi di un campo esplicito `stratum:` assumono il valore
predefinito `MsfsStratum.LFnd` tramite `shape_default_for_unannotated()`.
Questo è il livello ammissibile più conservativo — i cog restano
costruttivi per impostazione predefinita e scelgono `LCls` o `LClsTop`
esplicitamente solo quando necessario.

## 8. Esempio pratico — progetto multi-strato {#8-worked-example-multi-stratum-project}

```verum
// Strato LFnd: codice di produzione, base costruttiva
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// Strato LCls: contenuto classico usato in teoremi classici
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// Strato LClsTop: classico con riflessione di livello superiore
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

L'audit del corpus esplora ogni cog annotato e ne stampa fondazione,
strato, mount e numero di violazioni:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

Una riga per cog, con la colonna `Stratum` che mostra il tag canonico
(`l_fnd`, `l_cls`, `l_cls_top`). Passare `--format json` per ispezionare o
aggregare programmaticamente il campo `stratum` da
`target/audit-reports/arch-corpus.json`.

Mantenere la maggior parte dei cog su `LFnd` è la linea di base sana; la
salita verso `LCls` o `LClsTop` dovrebbe essere deliberata ed esplicita.

## 9. Riferimenti incrociati {#9-cross-references}

- [Primitiva Foundation](./foundation.md) — il profilo meta-teorico
  abbinato a Stratum.
- [Primitiva Lifecycle](./lifecycle.md) — la tassonomia CVE a 7 simboli.
- [Primitiva Composition](./composition.md) — semantica di meet su
  `LFnd < LCls < LClsTop`.
- [Primitiva Corpus](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Anti-pattern AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  citazioni di registri epistemici vietati CVE L6.
- [Anti-pattern AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  la verifica canonica di ammissibilità dello strato (`stratum ≠ LAbs`).
- [Anti-pattern AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  allineamento tra corpo e fondazione dichiarata.
- [Verifica → Coordinata MSFS](../../verification/msfs-coord.md) — il
  macchinario della coordinata MSFS `(Framework, ν, τ)` a livello di
  teorema.
- [Verifica → Torre di riflessione](../../verification/reflection-tower.md) —
  le diagnostiche della torre di riflessione.
