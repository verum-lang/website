---
sidebar_position: 11
title: "Attestazione della generazione di codice — compilazione verificata in stile CompCert"
description: "Attestazione per singolo passo dello scarico nel kernel per i sei passi di generazione del codice, con tracciamento degli stati Discharged, DischargedByFramework, AdmittedWithIou e NotYetAttested."
slug: "/it/docs/verification/codegen-attestation"
locale: "it"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Attestazione della generazione di codice — compilazione verificata in stile CompCert {#codegen-attestation-compcert-style-verified-compilation}

Una dimostrazione di `theorem T` è corretta solo nella misura in cui è corretto il
*compilatore* che ha prodotto il binario eseguibile. La pipeline di verifica di
Verum fa passare le dimostrazioni attraverso `verum_kernel`; la pipeline di generazione del codice
(VBC → LLVM → codice macchina) le fa passare attraverso sei
passi canonici. L'**attestazione della generazione di codice** è la superficie di audit
che traccia, *per singolo passo*, se l'invariante di preservazione semantica del passo
sia scaricato dal kernel, ammesso con un IOU pubblicato oppure
non attestato (`NotYetAttested`).

La disciplina ricalca **CompCert** (Leroy 2009), che associa a ciascun passo
*teoremi di simulazione* che dimostrano come ogni fase del compilatore preservi il
comportamento osservabile. Il manifesto di attestazione di Verum in `verum_kernel::codegen_attestation`
registra l'invariante, l'obbligo di prova e lo stato di scarico di ciascun passo, così che
i passi possano avanzare singolarmente da IOU ammessi a prove citate da framework
o prove scaricate dal kernel.

Questa pagina documenta i sei identificatori di passo, i quattro stati di
attestazione, il record `PassAttestation` con il relativo schema JSON e il gate di audit.

## Avvio rapido {#quick-start}

Modella lo stato di attestazione per singolo passo registrato nei passi canonici di generazione del codice di Verum:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. I sei passi canonici di generazione del codice {#1-the-six-canonical-codegen-passes}

La pipeline AOT di generazione del codice di Verum attraversa sei passi canonici:

```text
   Bytecode VBC
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  invariante generico di regalloc
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  allocatore linear-scan
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  forma finale di LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  confine a scatola nera di LLVM
   └──────────────────────────┘
        ↓
   binario nativo
```

Ogni voce in `CodegenPassId` porta un *invariante di simulazione* che afferma
che il passo preserva il comportamento osservabile, abbinato a un'intrinseca
di scarico nel kernel denominata `kernel_<pass_tag>_preserves_semantics` e a un modulo di citazione
sotto `core/verify/codegen_soundness/<pass_tag>.vr`.

| Passo | Tag | Implementazione | Intrinseca del kernel |
|------|-----|----------------|------------------|
| VBC Lowering | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA Construction | `ssa_construction` | LLVM `mem2reg` (delegato) | `kernel_ssa_construction_preserves_semantics` |
| Register Allocation | `register_allocation` | invariante generico | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan Regalloc | `linear_scan_regalloc` | l'allocatore predefinito | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR Emission | `llvm_emission` | coda della pipeline AOT | `kernel_llvm_emission_preserves_semantics` |
| Machine-Code Emission | `machine_code_emission` | backend LLVM (scatola nera) | `kernel_machine_code_emission_preserves_semantics` |

Il confine `MachineCodeEmission` è la *transizione di fiducia* —
oltre questo punto il lavoro avviene dentro LLVM, che è al di fuori
della TCB di Verum. L'attestazione a questo passo è quindi un
*marcatore di confine* (il cui payload afferma «ci fidiamo di LLVM a questo
punto») anziché una prova di scarico interno.

## 2. I quattro stati di attestazione {#2-the-four-attestation-statuses}

`AttestationStatus` è un alias di tipo per l'enum canonico
[`DischargeStatus`](./trusted-kernel.md) condiviso con il
manifesto `kernel_v0`. Unica fonte di verità in ogni manifesto di Verum
che traccia lo scarico della correttezza.

`DischargeStatus` ha quattro costruttori:

| Stato                  | Payload | Significato |
|-------------------------|---------|---------|
| `Discharged`            | —       | Dimostrato internamente dal kernel. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — ad es. `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Risolto da un framework a monte registrato. |
| `AdmittedWithIou`       | `{ iou }` — l'identificatore dell'obbligo nominato ma non risolto. | Lacuna esplicitamente ammessa; non pulito all'audit. |
| `NotYetAttested`        | —       | Nessuna attestazione registrata; fidato solo tramite revisione del codice. |

| Stato | Pulito all'audit | Significato |
|--------|:-----------:|---------|
| `Discharged` | Sì | Il passo possiede una prova di simulazione *scaricata dal kernel*. L'obbligo di prova associato è stato meccanizzato e riverificato attraverso la base fidata. |
| `DischargedByFramework` | Sì | L'IOU del passo è **risolto** da una prova a monte vagliata in un framework registrato (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). La tripla di citazione `(lemma_path, framework, citation)` fissa uno specifico artefatto a monte che un revisore può verificare in modo indipendente. **Accettabile per L4.** |
| `AdmittedWithIou { iou }` | No | Il passo è ammesso con un IOU di proprietà strutturale *nominato ma non risolto*. Il payload `iou` nomina il lemma mancante — esplicito riguardo alla lacuna, e non accettabile per L4 senza una citazione a monte fissata o una prova nel kernel. |
| `NotYetAttested` | No | Il passo non ha *alcuna* attestazione — fidato solo tramite revisione del codice. |

### 2.1 Il ciclo di vita dello scarico {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (nessuna prova)    (IOU nominato ma    (risolto da prova a        (dimostrato,
                       non risolto)        monte citata)              verificato dal kernel)
   fidato tramite     lacuna onesta con   delega della fiducia       parità portante
   revisione codice   lemma mancante      accettabile per L4         con CompCert
```

Ciascuna transizione riduce di un livello la superficie di estensione della
fiducia. Il predicato `is_audit_clean()` restituisce `true` per i
due stati più a destra; entrambi sono accettabili per L4 ai fini del
verdetto *pulito* del gate di audit.

Ogni passo in `verum_kernel::codegen_attestation::manifest()` reca
`AdmittedWithIou` con un IOU concreto di letteratura (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5 e Wang-Wilke-Leroy
POPL 2020 §6) e una corrispondente dichiarazione `core/verify/codegen_soundness/<tag>.vr`.
La promozione a `DischargedByFramework` richiede di fissare ciascuna
citazione a monte come tripla strutturata `(lemma_path, framework, citation)`.

Per un esempio svolto di voci `DischargedByFramework`, il manifesto
`kernel_v0` registra le sue sei regole scaricate da framework — `K-Pi-Form`,
`K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` e `K-Sub` — con
citazioni `mathlib4` / `lean4_stdlib`. Vedere [kernel_v0](./kernel-v0.md) §7.

## 3. Il record PassAttestation {#3-the-passattestation-record}

Ciascuna voce in `verum_kernel::codegen_attestation::manifest()` è un
`PassAttestation` con quattro campi (con `kernel_intrinsic` derivato tramite
`pass.kernel_intrinsic_name()` e incluso nel report JSON di audit):

| Campo               | Ruolo |
|---------------------|------|
| `pass`              | Identificatore `CodegenPassId` del passo di generazione del codice attestato (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant`| Enunciato su una riga del comportamento osservabile preservato dal passo. |
| `proof_obligation`  | Teorema di simulazione concreto o obbligo di confine richiesto per scaricare l'invariante. |
| `status`            | Lo stato di attestazione (`AttestationStatus`, alias per `DischargeStatus`). |

`proof_obligation` enuncia letteralmente l'obiettivo formale di simulazione nel
report di audit:

- **VBC Lowering**: per ogni termine AST ben tipizzato `e` e contesto di
  valutazione `K`, `K[e] ⇓ v` se e solo se `lower(K)[lower(e)] ⇓ lower(v)` nella
  semantica operazionale di VBC.
- **SSA Construction**: per ogni sito `alloca` `a` elevato in un valore SSA
  `v`, i caricamenti dominati dalla memorizzazione definitoria di `a` valutano a `store(v)`
  dopo `mem2reg`.
- **Register Allocation**: la copertura dell'intervallo di vita di ciascun
  registro virtuale concorda con il flusso di dati in ingresso in ogni punto del programma.

Gli invarianti e gli obblighi appaiono testualmente nell'output di audit così che
i revisori possano ispezionarli direttamente senza traduzione.

## 4. Il gate di audit — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` legge `verum_kernel::codegen_attestation::manifest()`,
verifica in modo incrociato che ogni voce non pendente abbia sia un file di citazione
`core/verify/codegen_soundness/<tag>.vr` corrispondente sia un dispatcher di intrinseca
`kernel_<tag>_preserves_semantics` registrato, stampa un riepilogo testuale o
JSON (`--format plain|json`) e scrive
`target/audit-reports/codegen-attestation.json` (`schema_version: 2`):

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

Il report JSON registra `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed` e l'array completo per singolo passo
(`pass`, `display_name`, `kernel_intrinsic`, `semantic_invariant`,
`proof_obligation`, `status`, `iou`). Citazioni `.vr` mancanti o
dispatcher del kernel mancanti fanno fallire il controllo incrociato.

## 5. Il diagramma di delega della fiducia {#5-the-trust-delegation-diagram}

Lo strato di attestazione della generazione del codice si colloca *tra* la dimostrazione lato kernel
di `theorem T` e il binario in esecuzione:

```text
   theorem T ─[ riverifica del kernel ]─► prova ammessa
                                              │
                                              │ l'utente invoca verum build
                                              ▼
   bytecode VBC del programma di T
                │
                │  sei passi di codegen, ciascuno recante
                │  un'attestazione di preservazione semantica
                ▼
                ┌──────────────────────────────────────────┐
                │  Discharged            → prova nel kernel│
                │  DischargedByFramework → prova citata    │
                │  AdmittedWithIou       → IOU nominato    │
                │  NotYetAttested        → solo revisione  │
                └──────────────────────────────────────────┘
                │
                ▼
   binario in esecuzione che soddisfa operazionalmente T
```

Un binario è completamente verificato se e solo se *ogni* passo viene scaricato. Altrimenti, la
cronaca di audit registra esplicitamente la lacuna — quali passi sono scaricati,
quali delegano a framework citati, quali portano IOU e quali si basano
solo sulla revisione — in modo che il confine fidato rimanga enumerabile.

## 6. Perché questo conta nella pratica {#6-why-this-matters-in-practice}

Senza attestazione della generazione del codice, il divario «il kernel ha ammesso `T` ma
LLVM potrebbe compilarlo male» è invisibile alla cronaca di audit.
Un bug nella costruzione SSA (ad esempio) produrrebbe silenziosamente un binario
che viola `T` anche se `verum verify` segnala successo.

CompCert ha dimostrato che questo divario può essere tracciato e chiuso passo per passo per
un compilatore C realistico. Verum applica la stessa disciplina di attestazione per singolo passo
alla pipeline VBC → LLVM → codice macchina.

Il ruolo del gate di audit è il rendiconto esplicito del confine fidato:
i revisori che leggono la cronaca di un binario compilato con Verum vedono quali passi dispongono di
prove scaricate, quali recano IOU nominati e quali si affidano alla revisione del codice.

## 7. Gate di audit di meccanizzazione correlati {#7-the-mechanisation-roadmap}

Il tracciamento della meccanizzazione per area risiede in `verum_kernel::mechanisation_roadmap`
e `verum_kernel::codegen_attestation`, esposto tramite tre flag di audit:

- `verum audit --htt-roadmap` — tabella di copertura della meccanizzazione della
  Higher Topos Theory di Lurie (`Mechanised`, `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — tabella di copertura della meccanizzazione delle
  categorie localmente presentabili di Adámek-Rosický.
- `verum audit --codegen-attestation` — tracciatore dell'attestazione di codegen per singolo passo
  (questo gate).

## 8. Riferimenti incrociati {#8-cross-references}

- [Kernel fidato](./trusted-kernel.md) — lo strato di scarico nel kernel
  su cui poggia l'attestazione della generazione del codice.
- [Architettura a tre kernel](./two-kernel-architecture.md) — il
  controllo differenziale sul kernel.
- [Torre di riflessione](./reflection-tower.md) — lo strato di
  meta-correttezza.
- [Gate di correttezza](./soundness-gates.md) — la formalizzazione
  a livello di predicati.
- [Protocollo di audit](../architecture-types/audit-protocol.md) —
  il catalogo completo dei gate di audit.
- [Architettura → codegen](../architecture/codegen.md) — la
  pipeline di generazione del codice a livello implementativo.
- [Architettura → bytecode VBC](../architecture/vbc-bytecode.md)
  — l'ingresso di `VbcLowering`.
