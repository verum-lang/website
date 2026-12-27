---
sidebar_position: 7
title: Registro dei bridge Diakrisis
description: "Superficie del confine fidato — admit espliciti e denominati che espongono nel kernel Verum risultati di teoria dei tipi dipendenti da preprint."
locale: "it"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/it/docs/verification/diakrisis-bridge-roster"
---

# Registro dei bridge Diakrisis {#diakrisis-bridge-roster}

Il meccanismo dei **bridge Diakrisis** rende le dipendenze da preprint
nel kernel Verum **esplicite alla superficie del kernel** anziché
silenziose nei corpi delle prove. Ciascun admit di bridge nomina uno
specifico risultato Diakrisis (paragrafo + numero di teorema) ed è
esposto attraverso la traccia di audit [`BridgeAudit`](#bridgeaudit-api).

## Avvio rapido {#quick-start}

Modella un record del registro dei bridge che associa ciascun identificatore di bridge al relativo verdetto di scarico:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Perché i bridge? {#why-bridges}

Quando un kernel di prova incontra un obbligo di teoria dei tipi al di
fuori del proprio frammento decidibile, una scelta binaria tra
**rifiutare** (la prova fallisce) e **ammettere silenziosamente**
(un'assunzione implicita scarica l'obiettivo) è insoddisfacente per un
assistente alla dimostrazione verificabile.

Gli admit di bridge denominati offrono una terza opzione: il kernel
registra QUALE risultato Diakrisis viene ammesso, classifica il suo
regime algoritmico di decidibilità, produce una traccia di audit
strutturata ed espone la dipendenza ai revisori a valle tramite
`verum audit --bridge-admits`.

## Registro {#roster}

L'inventario completo degli admit di bridge in
`verum_kernel::diakrisis_bridge::BridgeId` rispetta la tricotomia di
decidibilità di Diakrisis §16 (`DecidableOnDConv`,
`UndecidableRequiresWitness` e `ConditionalAxiom`):

| `BridgeId` | Stringa di audit | Regime di decidibilità | Risultato Diakrisis | Consumatore nel kernel |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Teoremi 16.5 e 16.10 (confluenza della riscrittura modale su `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Teoremi 16.5 e 16.10 (rappresentante canonico del quoziente vincolato a `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Teorema 16.7 (indecidibilità generale di `~_gauge`) + Teorema 16.6 (controllo del testimone `Σ₁`) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Teorema 14.3 (aggiunzione tripla coesiva `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Proposizione 5.1 [C] / MSFS `(O-AC2)` / Assioma A-3 (testimone `τ` per `σ_α / π_α`) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Lemma 131.L4 (riflessione di Drake estesa oltre `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Confluenza della riscrittura modale {#diakrisis-16-10-confluence-of-modal-rewrite}

**Enunciato** (preprint, parafrasato): il sistema di riscrittura sugli
operatori modali `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (modalità
coesive) è confluente e canonicalizzabile sul frammento convergente
`D_conv` (Definizione 16.3a, Teoremi 16.5 e 16.10). Due riduzioni
distinte di un termine dotato di modalità in `D_conv` convergono a un
ridotto ulteriore comune.

**Perché dipende da un preprint**: la dimostrazione si basa
sull'interazione dell'aggiunzione tripla coesiva `(∫ ⊣ ♭ ⊣ ♯)` con la
necessitazione `Box`/`Diamond`, che manca di un algoritmo strutturale
interno al kernel per il ridotto comune. Il preprint Diakrisis contiene
la dimostrazione; il kernel registra un admit di bridge esplicito finché
l'algoritmo strutturale rimane esterno.

**Dove viene invocato**: `verum_kernel::round_trip::canonical_form` —
quando il budget di iterazioni (`CANONICALIZE_ITERATION_BUDGET = 64`) è
esaurito, `admit_confluence_of_modal_rewrite` registra
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`).

**Percorso di promozione**: la sostituzione del corpo di
`admit_confluence_of_modal_rewrite` con il calcolo strutturale del
ridotto comune fa transitare i siti di chiamata precedentemente ammessi
da `audit = {diakrisis-16.10}` a `audit = {}`, restringendo
monotonicamente il confine fidato.

### Diakrisis 16.10 (`D_conv`) — Rappresentante canonico del quoziente {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Enunciato**: selezione decidibile del rappresentante canonico per
`Quotient(base, equiv)` **rigorosamente vincolata al frammento
convergente `D_conv`** (Definizione 16.3a, Teoremi 16.5 e 16.10).

**Confine importante**: questo bridge NON DEVE citare il Teorema 16.7.
Il Teorema 16.7 dimostra l'opposto — cioè che l'equivalenza generale
`~_gauge` è algoritmicamente indecidibile persino per teorie finitamente
assiomatizzate (tramite Novikov–Boone / Adian–Rabin). Le presentazioni
finitamente assiomatizzate generali e ricorsivamente enumerabili vengono
rifiutate con `QuotientSelectionError::UndecidableOutsideDConv` senza
mutare `BridgeAudit`.

**Precondizioni (`ConvergentFragmentCert`)**: `check_d_conv_membership`
e `admit_quotient_canonical_representative` verificano tutti e tre i
requisiti della Definizione 16.3a prima di registrare
`diakrisis-16.10-dconv`:

1. `presentation` è `EquationalPresentation::GroundCongruenceClosure`
   oppure un `EquationalPresentation::ConvergentTrs` certificato
   (regole orientate, certificato di confluenza non vuoto e misura di
   terminazione ben fondata) — mai `GeneralFinitelyAxiomatized` né
   `RecursivelyEnumerable`.
2. `finite_skeleton_objects` è uno scheletro finito di oggetti non vuoto
   per `Syn_fin(α)`.
3. `gauge_orbit_bound` è un limite superiore finito positivo su
   `|Orb_D(α)|`.

**Dove viene invocato**: `admit_quotient_canonical_representative` e il
punto di ingresso unificato `select_quotient_representative` sotto
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Testimone generale di equivalenza di gauge {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Enunciato**: al di fuori di `D_conv`, l'equivalenza generale `~_gauge`
è algoritmicamente indecidibile (Teorema 16.7) e al più `Σ₁`
semi-decidibile tramite la verifica di un certificato esplicito finito
di equivalenza (Teorema 16.6).

**Validazione (`GaugeEquivalenceWitness`)**: i chiamanti al di fuori di
`D_conv` forniscono un `GaugeEquivalenceWitness` che trasporta gli
estremi `(lhs, rhs)`, `forward_morphism` / `inverse_morphism` non vuoti
e i testimoni di 2-celle invertibili `left_round_trip_cell` /
`right_round_trip_cell` (rifiutando le formazioni non dimostrate
`CoreTerm::PathTy` e gli estremi `Refl(_)` non corrispondenti tramite
`QuotientSelectionError::InvalidGaugeWitness` senza mutare `BridgeAudit`).

**Dove viene invocato**: `admit_general_gauge_equivalence_with_witness`
e `select_quotient_representative` sotto
`QuotientSelectionGate::ExplicitGaugeWitness`, registrando
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Unità/counità dell'aggiunzione coesiva {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Enunciato**: naturalità di unità/counità per la tripla di aggiunzione
coesiva `(∫ ⊣ ♭ ⊣ ♯)`.

**Perché dipende da un preprint**: necessaria per il collasso di
`Flat(Sharp(x))` e `Sharp(Flat(x))` sul lato appropriato dell'aggiunzione.
Diakrisis 14.3 contiene la dimostrazione.

**Dove viene invocato**: `admit_cohesive_adjunction_unit_counit` (non
collegato in `canonical_form`; riservato alle riscritture di aggiunzione
coesiva).

### Diakrisis A-3 — Testimone τ per K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Enunciato**: costruzione del testimone `τ` per `σ_α / π_α` relativa
alla regola di naturalità `K-Eps-Mu` (Proposizione 5.1 [C] / MSFS
`(O-AC2)` / Assioma A-3). Concretamente: dati un 2-funtore `M` e
un'articolazione `α`, costruire l'equivalenza naturale
`τ : ε ∘ M ≃ A ∘ ε`.

**Perché dipende da un preprint**: il testimone è il morfismo `Code_S`
combinato con la naturalità `Perform_{ε_math}` tramite l'Assioma A-3. Il
preprint contiene la costruzione completa; la meccanizzazione interna al
kernel è in sospeso.

**Dove viene invocato**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
registra `EpsMuTauWitness` (`diakrisis-A-3`) per i quadrati di
naturalità canonici non identici dopo l'accettazione da parte dei gate
strutturali decidibili.

**Copertura dei gate decidibili**: i gate di preservazione della
profondità, preservazione delle variabili libere e invarianza rispetto
alla β-normalizzazione sono decidibili e non invocano il bridge —
coprono il frammento decidibile centrale più i sottocasi identità
`K-Adj-Unit/Counit`.

### Diakrisis 131.L4 — Riflessione di Drake estesa {#diakrisis-131-l4-extended-drake-reflection}

**Enunciato**: riflessione di Drake `κ_n → κ_n` a livelli inaccessibili
arbitrari `n ≥ 3`, oltre il limite stretto `κ_2` del Teorema 134.T.

**Perché dipende da un preprint**: il Teorema 134.T stabilisce che
l'universo `κ_2` è sufficiente per il modello a `(∞,2)`-stack; il
Lemma 131.L4 estende la chiusura per riflessione di Drake a livelli più
alti della torre `κ` mediante un argomento di ascesa multi-passo che
rimane non meccanizzato nel kernel.

**Dove viene invocato**:
`verum_kernel::universe_ascent::check_universe_ascent_v2` ammette questo
per qualsiasi ascesa che coinvolga `KappaN(n)` con `n ≥ 3` o salti
multi-passo `κ_s → κ_t` con `t > s + 1`.

## API `BridgeAudit` {#bridgeaudit-api}

La traccia di audit è `verum_kernel::diakrisis_bridge::BridgeAudit`. La
sua superficie:

`BridgeAudit` è un raccoglitore di audit opaco con le seguenti
operazioni:

| Operazione      | Effetto |
|-----------------|---------|
| `new()`         | Costruisce un audit vuoto. |
| `record(bridge, context)` | Registra che `bridge` è stato ammesso in `context`. Idempotente sulle coppie `(bridge, context)`. |
| `admits()`      | Restituisce le voci `BridgeAdmit` registrate in ordine di inserimento. |
| `is_decidable()`| Restituisce `true` sse la traccia di audit è vuota (nessun admit di bridge registrato). |
| `bridges()`     | Restituisce gli identificatori `as_audit_str()` ordinati e deduplicati registrati in questa traccia di audit. |

**Invariante di idempotenza**: `record(bridge, ctx)` è idempotente sulle
coppie `(bridge, context)`. Lo stesso bridge invocato dallo stesso punto
di chiamata viene registrato una sola volta.

**Invariante di decidibilità**: `audit.is_decidable() == audit.admits().is_empty()`.
Un'esecuzione che termina entro il frammento decidibile lascia l'audit
vuoto.

## Invariante di rafforzamento stretto {#strict-stronger-invariant}

Ogni verificatore esteso con bridge è **strettamente più forte** del
frammento decidibile centrale:

> ∀ coppia `p` accettata dal verificatore decidibile centrale, `p` è
> anche accettata dal verificatore esteso con bridge con un audit vuoto
> (`audit.is_decidable() == true`).

Le coppie che richiedono un admit di bridge producono **tracce di audit
non vuote**. Il confine fidato si restringe monotonicamente man mano che
i bridge vengono sostituiti da algoritmi strutturali interni al kernel.

## Flusso di lavoro dell'auditor {#auditor-workflow}

I revisori esterni utilizzano `verum audit --bridge-admits` (JSON con
schema versione 1) per enumerare ogni teorema in un corpus che fa
affidamento su un admit di bridge. Un'esecuzione pulita segnala:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Un'impronta non vuota:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Confine dell'esportazione di prove verso sistemi esterni {#foreign-proof-export-boundary}

`verum export` attualmente **rifiuta** i target di prova esterni (`lean`,
`coq`, `agda`, `dedukti` e `metamath`) prima di creare o modificare file di
output (codice di uscita `106`), poiché la traduzione esatta di progetti che
preservi gli enunciati non è ancora abilitata. Consulta [Esportazione delle
prove](proof-export.md) per i requisiti di ammissione e i target attualmente
abilitati (`typed-ir` e `owl2-fs`).

All'interno dei componenti interni di rendering `verum_codegen::proof_export`,
gli admit di bridge sono rappresentati come assunzioni esplicite a livello di
target anziché derivazioni nascoste:

| Renderer di destinazione | Rappresentazione di un admit di bridge |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (simbolo privo di corpo) |
| Metamath | istruzione di assioma `$a` all'etichetta corrispondente |

Finché l'esportazione di prove verso sistemi esterni non soddisferà la piena
preservazione degli enunciati e il replay del verificatore target,
`verum audit --bridge-admits` costituisce la traccia di audit autorevole per le
assunzioni di bridge.

## Promozione di un bridge ad algoritmo strutturale {#v3-promotion-roadmap}

Quando un bridge Diakrisis diventa meccanizzabile, promuoverlo a un
algoritmo interno al kernel è una modifica localizzata:

1. Sostituisci il corpo di `admit_<bridge>` con l'algoritmo strutturale.
2. Il macchinario `BridgeAudit` rimane invariato — ogni punto di
   chiamata che prima registrava un admit termina senza invocare
   `audit.record`.
3. Il walker `verum audit --bridge-admits` segnala `0` per il bridge
   scaricato.
4. Le tracce di audit a valle e qualsiasi futuro esportatore di prove verso
   sistemi esterni non trasportano più un'assunzione di bridge per quella
   regola.

Il confine fidato si restringe monotonicamente.

## Report di audit {#audit-reports}

L'audit sugli admit di bridge emette JSON analizzabile automaticamente
(`schema_version: 1`) sullo standard output quando invocato con
`--format json` (reindirizzabile su file come
`audit-reports/bridge-admits.json`). Esempio:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Utilizzo in CI:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Compare against baseline; fail if any bridge count increased.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Vedi anche {#see-also}

- [Kernel fidato](trusted-kernel.md) — riferimento alle regole K centrali
- [Onestà delle prove](proof-honesty.md) — audit dell'intero corpus sui
  corpi dei teoremi
- [Esportazione delle prove](proof-export.md) — target di esportazione abilitati,
  rifiuto dei target di prova esterni e confini dei certificati
- [Assiomi del framework](framework-axioms.md) — attribuzione
  `@framework(name, "citation")`
