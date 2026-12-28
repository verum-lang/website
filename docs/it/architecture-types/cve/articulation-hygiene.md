---
sidebar_position: 6
title: "CVE — igiene dell'articolazione (L6)"
description: "La disciplina che protegge il framework CVE dalle trappole antifilosofiche: divieti di registro, audit di autoapplicazione e lo strato L6 in cui il framework viene verificato rispetto a se stesso."
slug: "/it/docs/architecture-types/cve/articulation-hygiene"
locale: "it"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — igiene dell'articolazione (L6) {#cve-articulation-hygiene-l6}

## Autoapplicazione CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` Teorema di auto-sopravvivenza L6 (il framework
applicato a se stesso soddisfa i tre divieti di registro — vedi §4
sotto). Il campo `self_reference` non è `None` perché la pagina
documenta proprio il controllo che la sottopone ad audit.

Il framework CVE è ricorsivamente autoapplicabile: pone a *se
stesso* le stesse tre domande che pone a ogni altro artefatto.
L'applicazione ricorsiva è ciò che conferisce al framework il suo
status portante — una cornice che non sa articolare se stessa nel
proprio vocabolario è, per costruzione, più debole degli artefatti
che pretende di classificare.

L'**igiene dell'articolazione** è la disciplina che protegge
l'autoapplicazione da una piccola ma ben nota classe di trappole
filosofiche. L'igiene opera allo strato CVE **L6** — lo strato in
cui il framework viene verificato rispetto a se stesso.

Questa pagina documenta i divieti di registro, l'audit di
autoapplicazione e il modo in cui Verum porta alla luce le
violazioni.

## 1. Perché una disciplina dell'articolazione? {#1-why-an-articulation-discipline}

La cornice CVE è una meta-disciplina. Si applica a:

- codice ordinario (L0),
- termini di prova (L1),
- metodi di prova (L2),
- meta-teorie (L3),
- forme architetturali (L4),
- rapporti di audit (L5),
- la cornice stessa (L6).

A L6 la cornice viene applicata *alla* cornice. Questa ricorsione
ammette ben noti anti-pattern tratti dalla filosofia del linguaggio:

- **Autoreferenzialità senza operatore.** Asserire «questa frase è
  costruttiva» senza specificare *in quale registro* vive l'asserzione.
- **Collisione di registro.** Mescolare vocabolario a livello oggetto
  e a meta-livello in una singola asserzione.
- **Universalità priva di fondamento.** Asserire «ogni asserzione è
  tipizzata C» senza specificare lo strato a cui l'universalità si
  applica.

Queste trappole sono sottili. Non emergono come errori evidenti
durante lo sviluppo; emergono come *inconsistenza logica nella
cronaca di audit*. L'igiene dell'articolazione le intercetta prima
che ciò accada.

## 2. La disciplina dei divieti di registro {#2-the-register-prohibition-discipline}

L'igiene dell'articolazione di Verum impone tre divieti di registro
a L6:

### 2.1 Divieto 1 — nessuna autoreferenzialità senza operatore {#2-1-prohibition-1-no-self-reference-without-operator}

Ogni enunciato CVE nella cronaca di audit DEVE specificare lo strato
a cui si applica. Un enunciato della forma «questo artefatto è
C-V-E» è ammissibile solo quando lo strato è esplicito:

- Valido: «A CVE-L0, `add(2, 3) = 5` è C-V-E.»
- Valido: «A CVE-L4, la Shape di `payment.checkout` è C-V-E.»
- Non valido: «X è C-V-E.» (quale strato? oggetto? prova? cornice?)

La mescolanza di registri e le discrepanze osservatore/registro sono
intercettate a livello di sistema di tipi da
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
e
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036),
mentre le forme autoreferenziali prive di un testimone esplicito
dell'operatore attivano
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040).

### 2.2 Divieto 2 — nessuna mescolanza tra livello oggetto e meta-livello {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

All'interno di una singola asserzione, tutti i termini devono abitare
lo stesso strato. Una frase che combina vocabolario L0 con
vocabolario L4 è una collisione di registro:

- Valido: «La funzione `f` (L0) ha tipo di raffinamento `Int { self > 0 }`.»
- Valido: «Il cog `payment.checkout` (L4) ha Lifecycle `Theorem`.»
- Non valido: «La funzione `f` ha Lifecycle `Theorem`.» — `f` è L0;
  `Lifecycle` è L4. L'enunciato è una collisione di registro.

### 2.3 Divieto 3 — nessuna universalità priva di fondamento {#2-3-prohibition-3-no-ungrounded-universality}

Le quantificazioni universali (∀, «ogni», «sempre») devono
specificare lo strato su cui variano:

- Valido: «Ogni cog annotato (L4) porta un Lifecycle.»
- Valido: «Ogni regola del kernel (L1/L2) è ammissibile allo stadio BoundedByOneInaccessible della torre di riflessione MSFS (L3).»
- Non valido: «Ogni asserzione è tipizzata C.» (su quale strato? solo
  L0? tutti gli strati?)

L'universalità priva di fondamento è la più sottile delle tre:
l'enunciato privo di fondamento *potrebbe* essere vero a ogni strato,
ma l'audit non può verificarlo meccanicamente perché l'intervallo di
quantificazione è indefinito.

## 3. Il gate di audit L6 {#3-the-l6-audit-gate}

Questi sono criteri di revisione per le asserzioni di audit. L'attuale
`verum audit --bundle` non implementa un controllo universale di
autoapplicazione L6 su tutte le diagnostiche, citazioni e campi dei
rapporti. Emette diagnostiche di esecuzione con `l4_load_bearing:
false`; ciò non deve essere presentato come una prova che ogni
regola di articolazione sia stata verificata. Vedi il
[protocollo di audit](../audit-protocol.md).

I predicati strutturati a livello di tipo nella banda di igiene
dell'articolazione CVE (`AP-033`..`AP-040`) sono implementati in
`crates/verum_kernel/src/arch_anti_pattern.rs`. Durante la fase
ATS-V del compilatore (`phase_ats_v`), `AP-033`, `AP-035` (tramite
`strict: true`), `AP-037` e `AP-038` sono collegati direttamente alle
forme `@arch_module` analizzate; `has_plan_attribute` (`AP-034`),
`in_mature_corpus` (flag di corpus di `AP-035`),
`observer_role_register_mismatches` (`AP-036`) e `self_module_path`
(`AP-040`) non sono ancora popolati da `phase_ats_v` (e
`parse_foundation` accetta soltanto le sei fondazioni CHL, quindi
`AP-039` viene attualmente esercitato tramite contesti programmatici
del kernel e test unitari/di probe).

## 4. Autoapplicazione — il framework sopravvive? {#4-self-application-does-the-frame-survive}

Il banco di prova decisivo dell'igiene dell'articolazione è se la
cornice CVE, quando viene applicata a se stessa, *soddisfi* i tre
divieti di registro. La risposta è **sì** — per progettazione.

L'autoapplicazione del framework:

- *«Il framework CVE è costruttivo?»* — Sì, a CVE-L6. Il framework è
  realizzato come tipi Verum e dispatcher di audit.
- *«Il framework CVE è verificabile?»* — Sì, a CVE-L6. Il manifesto
  da glifo CVE a regola è enumerabile e sottoposto ad audit.
- *«Il framework CVE è eseguibile?»* — Sì, a CVE-L6. Ogni gate di
  audit è un sottocomando eseguibile.

Ogni risposta specifica il proprio strato (CVE-L6). Il vocabolario di
ogni risposta resta all'interno di L6. L'universalità è fondata sullo
strato specifico.

Il framework dunque *sopravvive* alla propria igiene
dell'articolazione. Questa è la proprietà che rende CVE adatto come
fondamento anziché come convenzione.

## 5. Perché i divieti sono necessari {#5-why-the-prohibitions-are-necessary}

Uno scetticismo naturale: *«se il framework sopravvive grazie a
un'applicazione attenta, perché far emergere i divieti in modo
esplicito?»*

La risposta: i divieti non proteggono l'uso *progettato* del
framework; proteggono l'uso *non intenzionale* del framework. Una
codebase che adotta CVE può produrre rapporti di audit la cui prosa
violi la disciplina dell'igiene. Senza criteri di revisione L6, le
violazioni di registro si propagano silenziosamente nella cronaca di
audit.

I divieti sono quindi *criteri di qualità sulla cronaca di audit* —
analoghi al modo in cui il type checker è un gate di qualità sul
codice sorgente. Entrambi impediscono che artefatti silenziosamente
errati raggiungano la produzione.

## 6. Trigger comuni dei divieti di registro L6 {#6-common-l6-register-prohibition-triggers}

Tre pattern violano più comunemente i criteri di revisione L6:

**Trigger 1.** Un messaggio diagnostico che usa vocabolario a livello
oggetto per descrivere un concetto architetturale:

- Non valido: «Questa *funzione* ha Lifecycle Theorem.»
- Valido: «Questo *cog* ha Lifecycle Theorem.»

**Trigger 2.** Un riepilogo di audit che aggrega attraverso gli
strati senza specificare lo strato:

- Non valido: «Totale artefatti costruttivi: 1024.»
- Valido: «Totale artefatti costruttivi CVE-L0: 1024. Totale
  artefatti costruttivi CVE-L4: 64.»

**Trigger 3.** Una citazione di framework che solleva un risultato
senza documentare il transito di strato:

- Non valido: «Citato sotto `@framework(joux_2009, "Theorem 4.2")`.»
- Valido: «Citato sotto `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`.»
  (la citazione specifica *quale tipo* di teorema a *quale strato*)

Le correzioni per ciascun trigger sono meccaniche durante la
revisione della cronaca e la stesura delle diagnostiche.

## 7. Il collegamento L6 ↔ CVE-AH {#7-the-l6-cve-ah-connection}

L'igiene dell'articolazione a L6 si collega alla banda di igiene
dell'articolazione CVE tramite quattro anti-pattern portanti:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — il ruolo dell'osservatore non corrisponde al registro del
  contenuto dell'asserzione. Distinto da [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029)
  di MTAC: `AP-029` scatta sulle decisioni architetturali (un
  refactoring rivendicato senza il suo aggiunto inverso); `AP-036`
  scatta sulla prosa della cronaca di audit in cui il registro
  dell'osservatore e il contenuto dell'asserzione divergono.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — cog `[T]` in modalità strict privo di un `CognitiveSubstrate`
  dichiarato. L'autodivulgazione del substrato fa parte dell'igiene
  L6; vedi [panoramica §4.1 divulgazione del substrato](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — cog `[T]` sotto fondazione non-CHL (`CustomFoundation`) privo di
  `FormalAnchoring` dichiarato. La legge architetturale si estende
  tra i domini solo quando l'ancoraggio parallelo è nominato
  esplicitamente; vedi [panoramica §4.2 confine dell'ancoraggio formale](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — pattern `Shape` autoreferenziale privo di `SelfReferenceWitness`
  dichiarato. Operazionalizza la
  [disciplina dell'autoreferenzialità](#self-reference-spec) sotto
  («mai auto-X, sempre operatore + punto fisso»). Chiude
  l'invariante aperto delle revisioni architetturali **R4**.

Insieme, le regole di revisione della cronaca L6 coprono le
collisioni di registro a livello di prosa, mentre `AP-036`, `AP-038`,
`AP-039` e `AP-040` intercettano le collisioni di registro a livello
di sistema di tipi e le costruzioni autoreferenziali prive di
testimone.

## 8. Autoreferenzialità: operatore + punto fisso come disciplina a livello di tipo {#self-reference-spec}

> **Dichiarazioni di sezione.**
> `FormalAnchoring`: `CurryHowardLawvere` — Banach / Tarski / Adamek
> vivono tutti entro l'ancoraggio CHL (teoremi categoriali di punto
> fisso). `Substrate`: `AnalyticDecompositional`. `Lifecycle`: `[T]`
> Teorema della legge architetturale (operazionalizzato tramite
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

Il principio di igiene dell'articolazione è una specializzazione
della chiusura CVE a **costrutti autoreferenziali**, enunciata a
CVE-L4 (legge architetturale) e operazionalizzata a CVE-L0 tramite
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040):

> **Principio (CVE-L4).** Per ogni costrutto autoreferenziale $X$
> ammesso a CVE-L0, l'identità del costrutto non è la nuda
> asserzione «$X$ è $X$» bensì il punto fisso
> $\mathrm{Fix}(\mathcal{T}_X)$ di un operatore nominato
> esplicitamente $\mathcal{T}_X$ sotto un teorema di punto fisso
> citato a CVE-L4.

La decomposizione CVE:

| Asse | Realizzazione |
|---|---|
| **C** | l'operatore $\mathcal{T}_X$ è dato **costruttivamente** — una regola esplicita di trasformazione sull'argomento |
| **V** | l'esistenza del punto fisso è **dimostrata** tramite un teorema di punto fisso: Banach per operatori contraenti, Tarski–Knaster per monotoni, Adamek per funtori continui su categorie cocomplete |
| **E** | il punto fisso è **calcolato** — le iterazioni $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ sono un programma |

Il principio si applica in ogni dominio in cui sorge
l'autoreferenzialità:

| Dominio | La forma auto-X | Igiene dell'articolazione |
|---|---|---|
| Matematica | «l'insieme di tutti gli insiemi che non contengono se stessi» | operatore + punto fisso in una categoria in cui tale punto esiste ed è unico |
| Ingegneria del software | codice automodificante | ambiente di metaprogrammazione type-safe; prima costruire l'operatore di trasformazione, poi trovare il punto stabile |
| Sistema giuridico | una costituzione che regola il proprio emendamento | una procedura formale di emendamento (operatore) + il punto fisso come la costituzione stabile che sopravvive alle iterazioni di emendamento |
| Architettura AI | un processo di addestramento automodificante | operatore di meta-apprendimento + punto fisso come l'architettura stabile che sopravvive al meta-addestramento |
| Struttura organizzativa | un'organizzazione che ristruttura se stessa | procedura formale di ristrutturazione (operatore) + punto fisso come la struttura stabile |

La tecnica dell'igiene dell'articolazione è l'**aggiramento
costruttivo** della famiglia di teoremi di impossibilità (Russell,
Gödel, Tarski, Lawvere e le loro generalizzazioni). Questi teoremi
mostrano: in un sistema completo, qualsiasi formulazione «auto-X»
porta a un paradosso. L'igiene fornisce un modo operativo per
lavorare con costrutti autoreferenziali **senza** cadere nel
paradosso: invece di «auto-X», un operatore e il suo punto fisso in
una categoria adeguata. Applicabile non solo in matematica, ma in
qualsiasi dominio in cui operino analoghi di questi teoremi di
impossibilità (sistemi software tramite teoria della computabilità,
sistemi giuridici tramite teoremi di impossibilità sull'autovalidazione
totale, ecc.).

La lettura operativa: **a CVE-L0 (livello oggetto), un'asserzione
autoreferenziale è ammissibile solo quando è riarticolata come punto
fisso di un operatore nominato esplicitamente sotto un teorema di
classe `FixpointClass` a CVE-L4.** Ogni dichiarazione `Shape`
autoreferenziale a CVE-L0 priva di un `SelfReferenceWitness`
esplicito è operativamente indistinguibile da una costruzione al
paradosso di Russell; la nuda asserzione «X è X» (o i suoi analoghi
a CVE-L0 — un cog che cita se stesso in `composes_with`, una
capability che ha come bersaglio lo stesso holon del cog, una
costituzione che ratifica il proprio processo di emendamento) attiva
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` in modalità strict, `Warning` altrimenti).

Verum operazionalizza questa disciplina tramite due tipi di prima
classe e un anti-pattern dedicato.

### 8.1 I due tipi di prima classe {#8-1-the-two-new-types}

#### Classificatore della proprietà universale {#fixpoint-class-universal}

Categorialmente, un teorema di punto fisso è l'asserzione che per
una categoria scelta $\mathcal{C}$ e una classe scelta di
endomorfismi $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$,
ogni $\mathcal{T} \in \mathcal{E}$ ha un punto fisso
$\mathrm{Fix}(\mathcal{T})$ — e, ove applicabile, il punto fisso è
unico. Il tipo dei testimoni di punto fisso è dunque indicizzato
dalla tripla $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Sul lato Verum, `FixpointClass`
(`core.architecture.types.FixpointClass`, rispecchiato da
`verum_kernel::arch::FixpointClass`) abita direttamente questo
classificatore universale: è il tipo record
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
in cui ciascun componente è un enum separato:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

I tre teoremi nominati — Banach, Tarski–Knaster, Adamek — sono
prodotti da **smart constructor** che fissano le triple canoniche
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

| Smart constructor | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Unicità |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | unico |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | esistenza garantita; unicità condizionata |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | unico fino a isomorfismo canonico (algebra iniziale) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | come citato |

Un testimone viene costruito ergonomicamente chiamando
`fixpoint_class_banach()` (corrispondente a
`verum_kernel::arch::FixpointClass::banach()`
sul lato kernel), esponendo al contempo la categoria e la classe di
endomorfismi come campi interrogabili di prima classe anziché
nasconderli dentro un tag piatto.

La tripla è **aperta**: altri teoremi nominati (variante reticolare
di Knaster–Tarski, punto fisso di Kleene su dcpo, Brouwer per
automappe continue di insiemi convessi compatti, Lefschetz per
mappe algebrico-topologiche, ...) sono ammessi tramite
`fixpoint_class_custom_fixpoint(citation)` recante una citazione
`@framework(...)`, enumerabile tramite `verum audit --framework-axioms`.
Man mano che nuovi teoremi di punto fisso vengono aggiunti al
registro dei framework di un progetto, il classificatore universale
si estende senza modificare alcun enum.

Parità trasversale: ogni smart constructor e ogni variante di enum
componente è sottoposto a test pin da
`pin_fixpoint_class_four_canonical` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) impacchetta la
coppia operatore + punto fisso insieme alla classe di punto fisso
citata:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // percorso del cog che implementa T_X
    fixed_point: Text,     // percorso del cog che implementa Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

Il testimone risiede in `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) accanto a
`purpose`, `substrate`, `anchoring` ed `e_sense`. Il predicato
`check_self_reference_without_operator` di `AP-040` in
`crates/verum_kernel/src/arch_anti_pattern.rs` impone che qualsiasi
cog la cui `Shape` esibisca un pattern auto-X rechi un testimone non
`None`.

### 8.2 La regola di rilevamento (AP-040) {#8-2-the-detection-rule-ap-040}

In `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(esercitato dai test unitari del kernel e da `arch_probe`;
`ctx.self_module_path` non è ancora popolato da `phase_ats_v` né da
`verum audit --arch-corpus`), la `Shape` di un cog esibisce un
**pattern auto-X** quando `self_path` non è vuoto e vale almeno una
delle seguenti condizioni:

1. Il percorso del modulo proprio del cog (`self_path`) compare in
   `composes_with` (la variante più comune).
2. Una voce `Capability.Read` o `Capability.Write` in `exposes` o
   `requires` ha come bersaglio una risorsa la cui stringa di tag
   contiene `self_path` (ad esempio `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   dal cog `synarc.governance.constitution`).
3. Una `Capability.CustomCapability(tag)` in `exposes` o `requires`
   il cui tag contiene `self_path` (ad esempio `synarc:holon/<self>`).

Quando è presente auto-X, `AP-040` scatta (`Error` in modalità
strict, `Warning` altrimenti) a meno che
`Shape.declarations.self_reference` non rechi un testimone esplicito.

### 8.3 Esempio svolto — un cog di emendamento costituzionale {#8-3-worked-example-a-constitution-amendment-cog}

**Senza testimone (attiva AP-040 quando viene fornito `self_module_path`):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations omesse: la modalità strict attiva AP-037/AP-038 e AP-040
    // rigetta l'autoreferenzialità priva di testimone quando viene verificato self_module_path
)
module synarc.governance.constitution;
```

Il cog cita se stesso in `composes_with` (la forma al paradosso di
Russell: «la costituzione è composta dalla costituzione»). Sotto
`check_self_reference_without_operator`, la modalità strict rigetta la
dichiarazione a gravità `Error`.

**Con testimone (ammesso da AP-037, AP-038 e AP-040):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, con testimone
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Il testimone riarticola il nudo auto-X come: *la costituzione è
l'unico punto fisso dell'operatore di emendamento sotto il teorema di
Banach*. `AP-040` ammette il cog perché `self_reference` è presente;
qualsiasi teorema di punto fisso personalizzato fornito tramite
`fixpoint_class_custom_fixpoint(citation)` è abbinato a un marcatore
`@framework(...)` così che `verum audit --framework-axioms` enumeri
la base citata.

### 8.4 La disciplina applicata alle funzionalità di catena esistenti {#8-4-the-discipline-applied-to-existing-chain-features}

Diversi concetti a livello di catena che sembrano autoreferenziali
sono articolati come operatore + punto fisso. I percorsi sotto
nominano moduli nel progetto **chain**, non nell'albero del
compilatore/stdlib Verum — nessuno di essi si risolve sotto `core/` o
`crates/`, e sono esempi esterni illustrativi:

| Concetto | Operatore | Punto fisso | Classe |
|---|---|---|---|
| Rotazione del set di validatori (§A2.6) | `synarc.consensus.rotation_operator` | set di validatori attivi | `fixpoint_class_tarski()` (monotono su reticolo pesato per stake) |
| Guardia coinduttiva dell'holon (§L6) | `synarc.cognition.holon_operator` | holon autosimilare a profondità N | `fixpoint_class_adamek()` (funtore continuo su coalgebra) |
| Articolazione canonica Diakrisis (§A1.1) | `core.math.diakrisis.canonicalize` | forma canonica unica | `fixpoint_class_banach()` (contraente sulla metrica di Bures) |
| Autoapplicazione del bundle di audit (§L4) | `chain.audit.self_audit` | cog di audit in stato `[T]` | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Ciascuno di questi casi è un'autoreferenzialità legittima perché il
cog dichiara esplicitamente l'operatore e il punto fisso. `AP-040`
intercetta i cog che esibiscono autoreferenzialità senza dichiarare
un testimone.

## 9. La disciplina applicata — un esempio di revisione della cronaca {#8-the-discipline-applied-a-real-example}

Un breve esempio svolto di revisione L6 sulla prosa della cronaca.
Si supponga che una nota della cronaca di audit contenga:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

La revisione rispetto al Divieto 3 segnala *universalità priva di
fondamento* — su quali scenari? Tutti gli scenari possibili, la
batteria predefinita a cinque voci o coppie personalizzate?

Riscritta con ambito esplicito:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

L'enunciato delimitato nomina la voce esatta e il ramo del verdetto,
così che un revisore possa verificare l'asserzione direttamente
rispetto a `target/audit-reports/counterfactual.json`.

## 10. Riferimenti incrociati {#9-cross-references}

Marcatori di relazione secondo la convenzione introdotta in
[tre assi §5](./three-axes.md#5-cross-references):

- *frame:* [Panoramica CVE](./overview.md) — legge architetturale CVE
  universale (questa pagina operazionalizza L6).
- *frame:* [Tre assi](./three-axes.md) — assi C/V/E la cui
  autoapplicazione L6 è sottoposta ad audit in questa pagina.
- *frame:* [Sette strati](./seven-layers.md) — dove L6 si colloca
  nella stratificazione.
- *operationalisation:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  e [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — controparti nel sistema di tipi per le collisioni di registro.
- *operationalisation:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — autodivulgazione del substrato (vedi
  [panoramica §4.1](./overview.md#substrate-disclosure)).
- *operationalisation:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — confine dell'ancoraggio formale (vedi
  [panoramica §4.2](./overview.md#anchoring-disclosure)).
- *operationalisation:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — disciplina operatore+punto fisso dell'autoreferenzialità (vedi
  [§8 sopra](#self-reference-spec)).
- *operationalisation:* [Protocollo di audit](../audit-protocol.md)
  — esecutore dei gate e ambito delle diagnostiche `--bundle`.
