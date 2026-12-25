---
sidebar_position: 5
title: "Mappa dei moduli del kernel — inventario dell'infrastruttura fidata"
description: "Ogni modulo del crate `kernel`, cosa fa, quale fiducia comporta e come i gate di audit lo utilizzano."
slug: "/it/docs/verification/kernel-module-map"
locale: "it"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "2c99eefaea56449e"
---

# Mappa dei moduli del kernel {#kernel-module-map}

Il crate `verum_kernel` contiene verificatori di prove, meccanismi di inferenza,
registri di metadati e audit diagnostici. L'appartenenza a questo crate non
conferisce a ogni modulo autorità di prova. Questa mappa ne distingue i ruoli;
una revisione della fiducia deve seguire lo specifico percorso di ammissione utilizzato
da un certificato.

Per la panoramica sull'architettura a livelli si veda
[Kernel fidato](./trusted-kernel.md). Per i gate di audit che
utilizzano questi moduli si veda
[Protocollo di audit](../architecture-types/audit-protocol.md).

---

## Ispezionare un contesto di tipizzazione in Verum {#inspecting-a-typing-context-in-verum}

Nella libreria standard, `core.verify.kernel_soundness.judgment.Context` possiede una sequenza ordinata di associazioni nome-tipo. Si crea un contesto vuoto con `Context.new()` e lo si estende con `bind`. Quando due associazioni condividono un nome, `context_lookup` prende in prestito il tipo più recente. Un nome mancante restituisce `Maybe.None`. `context_length` conta ogni associazione, incluse quelle oscurate (shadowed). Si usi `core_term_head` per ispezionare la forma esterna di un termine preso in prestito mentre il contesto conserva il proprio payload.

## 1. Livello di fiducia A — il nucleo irriducibile {#1-trust-layer-a-the-irreducible-core}

Il minimo che deve essere ritenuto fidato per la correttezza:

| Modulo | Ruolo |
|--------|------|
| `proof_checker` | Verificatore Π/Σ/Id basato su sostituzione: `infer` / `check` bidirezionali, gestione degli universi, `whnf` limitato da fuel e sostituzione con evitamento della cattura. |
| `proof_checker_nbe` | Verificatore tramite normalization-by-evaluation che utilizza chiusure e quotation indicizzata per livello. Si veda [testing differenziale](./two-kernel-architecture.md) per le verifiche di accordo sui giudizi forniti. |
| `kernel_registry::KernelV0Kernel` | Verificatore di bootstrap guidato da manifesto. Controlli strutturali, footprint dichiarati e diagnostica intrinseca non sostituiscono il replay di un termine di prova nativo. |
| `proof_checker_meta` | Operazioni di innalzamento degli universi, incluse `shift_universes` e `shift_universes_in_context`. Una trasformazione di termini non stabilisce un teorema di autoconsistenza. |
| `support` | La famiglia condivisa di normalizzatori `CoreTerm` (`normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives` su un driver limitato da `NORMALIZE_STEP_LIMIT`), `substitute` con evitamento della cattura, `definitional_eq` / `definitional_eq_with_axioms`, i marcatori cubici di faccia/intervallo (`is_face_top` / `is_face_bot` / `is_interval_one`) e la superficie di replay SMT-cert (`replay_smt_cert` / `replay_smt_cert_with_obligation`). Non fidato a Livello A nel senso Π/Σ/Id — ma fidato a Livello A per **ogni** regola del kernel più ampia che consuma un normalizzatore. |
| `term` | Il tipo di dati `CoreTerm` — rappresentazione dei termini di prova. 31 costruttori che coprono Π/Σ + cubico (PathTy/Refl/PathOver/HComp/Transport/Glue) + raffinamento + quoziente (Quotient/QuotIntro/QuotElim) + induttivo (Inductive/Elim) + prova SMT + assioma di framework + Diakrisis (EpsilonOf/AlphaOf/ModalBox/ModalDiamond/ModalBigAnd/Shape/Flat/Sharp). |
| `ctx` | Contesto di tipizzazione (`Context`) + attribuzione di assiomi di framework (`FrameworkId`). Superficie: `extend` / `lookup` / `depth`; ogni assioma registrato porta un `FrameworkId` in modo che `verum audit --framework-axioms` possa enumerare l'intero insieme di fiducia esterna. |
| `errors` | `CheckError` / `KernelError` — la superficie di errore del kernel. |
| `verdict` | `VerificationVerdict` canonico, incluso `StructuralOnly`. L'aggregazione preserva gli obblighi strutturali; essi non possono diventare prove scaricate mediante combinazione con giudizi accettati non correlati. |
| `canonical_battery` | La batteria canonica di 24 certificati — singola fonte di verità condivisa da `verum audit --differential-kernel` (N-kernel in-process) e `--differential-lean-checker` (Rust ↔ Lean). Ogni `CanonicalCert` porta il proprio `expected_outcome` (nessuna tabella di lookup parallela). |

Il percorso di ammissione nativo portatile in `verum_proof` utilizza i verificatori
a sostituzione e a normalizzazione per un giudizio esatto. La certificazione dei sorgenti
aggiunge a tale percorso il parser e l'elaboratore con scoping. Altre regole `CoreTerm`,
adattatori di solutori e manifesti di bootstrap hanno obblighi di fiducia separati;
citare un verificatore nativo non stabilisce la correttezza di tali adattatori.

---

## 2. Livello di fiducia B — il livello differenziale e di registro {#2-trust-layer-b-the-differential-and-registry-layer}

| Modulo | Ruolo |
|--------|------|
| `differential` | Harness di testing per kernel differenziali — esegue ogni certificato attraverso ogni kernel registrato. |
| `differential_fuzz` | Fuzzer di mutazione basato su proprietà sul registro dei kernel (grammatica di mutazione a 11 varianti). |
| `kernel_registry` | Trait del registro N-kernel `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Algoritmo C) + aggregatore `verify_all` che produce un `AgreementVerdict`. |

Questi moduli fanno emergere la fiducia nell'*implementazione del kernel* al momento
dell'audit (`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Livello di fiducia C — registro di audit e meta-correttezza {#3-trust-layer-c-the-audit-registry-meta-soundness}

| Modulo | Ruolo |
|--------|------|
| `zfc_self_recognition` | Il registro di audit `KernelRuleId` a 7 regole + decomposizione ZFC + inaccessibile per singola regola. |
| `reflection_tower` | Footprint dichiarati e diagnostica di riflessione finita; `StructuralOnly`, nessuno scarico di prova ([torre di riflessione](./reflection-tower.md)). |
| `reflection` | Primitive di riflessione a meta-livello (codifica di Gödel, riflessione sui termini). |
| `godel_coding` | Numerazione di Gödel per la manipolazione di prove a meta-livello. |
| `proof_checker_meta` | Wrapper di spostamento degli universi; le sue trasformazioni esatte di termini e contesti richiedono verifiche proprie. |

Questi moduli organizzano la meta-teoria intesa e la relativa diagnostica. Un
campione finito, un footprint cardinale dichiarato o una voce bibliografica non è una
prova del teorema matematico citato. In particolare, questo registro non
stabilisce un modo per aggirare i teoremi di incompletezza di Gödel.

---

## 4. Sistema di tipi architetturali (ATS-V) {#4-architectural-type-system-ats-v}

| Modulo | Ruolo |
|--------|------|
| `arch` | Sei primitive architetturali di primo livello — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (le relazioni di composizione risiedono in `arch_composition`, la classificazione per strati MSFS in `MsfsStratum`). |
| `arch_parse` | Parser `@arch_module(...)` argomenti con nome → `Shape`. |
| `arch_phase` | La fase di verifica dei tipi architetturali — la fase di verifica dei tipi architetturali collegata alla pipeline del compilatore. |
| `arch_anti_pattern` | Il catalogo di anti-pattern a 40 pattern (AP-001..AP-040) con codici di errore RFC stabili. |
| `arch_composition` | Algebra di composizione `Shape ⊗ Shape`. |
| `arch_corpus` | Invarianti del corpus cross-cog (rilevamento di cicli, regressione transitiva del ciclo di vita). |
| `arch_mtac` | Primitive del calcolo architetturale modale-temporale (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_counterfactual` | Motore di ragionamento controfattuale + estrazione delle metriche. |
| `arch_adjunction` | Analizzatore di aggiunzioni per il refactoring (4 aggiunzioni canoniche). |
| `arch_yoneda` | Verificatore di equivalenza di Yoneda secondo la specifica ATS-V §20.7. |
| `arch_capability_inference` | Ontologia delle capability — risolutore chiamata-primitiva → `Capability` che alimenta `PhaseInputs.inferred_used_capabilities` (AP-001 CapabilityEscalation). |
| `arch_transitive` | Attraversamento transitivo del grafo dei peer per controlli ATS-V multi-hop (AP-019 FoundationDowngrade, ecc.). |

Per la documentazione di superficie si veda
[Architettura come tipi](../architecture-types/index.md).

---

## 5. Obiettivi di verifica e dispatcher {#5-verification-goals-dispatchers}

| Modulo | Ruolo |
|--------|------|
| `verification_goal` | Tipo unificato `VerificationGoal` — l'unica superficie di verifica che copre contratti di funzione, proposizioni di teoremi e predicati di tipi di raffinamento. |
| `separation_logic` | Primitive di logica di separazione heap-aware — la superficie di verifica per programmi con stato ([logica di separazione](./separation-logic.md)). |
| `cert` | Busta `SmtCertificate` (con versione dello schema) contenente una traccia di prova più hash dell'obbligo; il meccanismo che porta i solutori automatici e i ricercatori di prove **fuori dalla TCB** — la prova spuria di un motore difettoso fallisce al replay invece di trapelare nei teoremi accettati. |
| `intrinsic_dispatch` | Dispatch diagnostico intrinseco. Flag calcolati e citazioni producono evidenze strutturali; non provano il teorema nominato da un'annotazione. |
| `inductive` | Registrazione di tipi induttivi + walker di stretta positività (`K-Pos`). |
| `infer` | Meccanismi di inferenza di tipo per la superficie più ampia del kernel. |

---

## 6. Infrastruttura categoriale {#6-categorical-infrastructure}

Una parte sostanziale del kernel fornisce primitive ∞-categoriali
utilizzate dai corpora di prove. Ogni modulo corrisponde a una struttura
matematica nominata:

| Modulo | Struttura matematica |
|--------|----------------------|
| `adjoint_functor` | Teorema del funtore aggiunto (HTT 5.5.2.9 / Special AFT) — regola algoritmica del kernel V0 che costruisce coppie aggiunte L ⊣ R da condizioni sull'insieme soluzione. |
| `cartesian_fibration` | Fibrazioni cartesiane / cocartesiane (HTT 3.1) + Straightening / Unstraightening (HTT 3.2.0.1) — regole algoritmiche del kernel. |
| `cofibration` | Calcolo cubico delle cofibrazioni — sussunzione di intervallo + algebra delle formule di faccia (M-VVA-FU Sub-2.4-cubical). |
| `factorisation` | Sistemi di fattorizzazione su (∞,1)-categorie — regola algoritmica del kernel V0 (HTT 5.2.8). |
| `grothendieck` | Costruzione di ∞-Grothendieck (HTT 5.1.4) — regola algoritmica del kernel. |
| `infinity_category` | Infrastruttura nativa (∞,n)-categoriale del kernel. |
| `infinity_topos` | Infrastruttura (∞,1)-topos — regola algoritmica del kernel (Lurie HTT 6.1). |
| `limits_colimits` | Limiti e colimiti in (∞,1)-categorie — regola algoritmica del kernel (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Bicategoria delle frazioni di Pronk (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Sottocategorie riflessive (HTT 5.2.7) — regola algoritmica del kernel. |
| `truncation` | n-troncamento τ_{≤n} per (∞,1)-categorie — regola algoritmica del kernel V0 (HTT 5.5.6). |
| `universe_ascent` | Regola del kernel `K-Universe-Ascent` per la coerenza categoriale + `UniverseTier` — verifica che le applicazioni del meta-classificatore `M_stack(α)` salgano correttamente nella gerarchia degli universi. |
| `whitehead` | Criterio di Whitehead per (∞,n)-equivalenza — regola algoritmica del kernel V0 (HTT 1.2.4.3 generalizzato). |
| `yoneda` | Immersione di Yoneda + ∞-estensioni di Kan — regole algoritmiche del kernel. |

Questi moduli citano la letteratura matematica pubblicata; il loro
contenuto è ammesso sotto marcatori `@framework(...)` visibili
all'[audit degli assiomi di framework](./framework-axioms.md).

---

## 7. Adattatori di correttezza {#7-soundness-adapters}

| Modulo | Ruolo |
|--------|------|
| `axiom` | Costruttore `CoreTerm::Axiom` — l'unico percorso da una citazione esterna verso un termine verificabile dal kernel. |
| `framework_citation` | `@framework(name, "...")` → livello dati `FrameworkCitation` + raccoglitore di manifesto. |
| `accessibility` | Adámek-Rosický 1.26 — chiusura algoritmica per colimiti λ-filtrati di categorie κ-accessibili (il secondo perno portante di MSFS dopo la costruzione di Grothendieck HTT 5.1.4; sblocca MSFS §6.1 β-part Step 4 e la costruzione del Lemma 10.3 (ι, r) basata su AR-AFT). |
| `foundation_profile` | L'enum `FoundationProfile` — 10 varianti che coprono la famiglia ZFC (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), la famiglia MLTT (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical` e `Cic`. Guida la classificazione per corpus dei fondamenti + il filtraggio di audit. |
| `foreign_system` | L'enum `ForeignSystem` — unica fonte di verità per i 7 sistemi di prova esterni verso cui Verum esporta / rispetto a cui riesegue la verifica (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Registra i risultati ponte esplicitamente assunti in un `BridgeAudit` per i consumatori degli helper di round-trip e coerenza. |
| `eps_mu` | Verifica le condizioni sui termini di articolazione e messa in atto (enactment) forniti. Il testimone τ generale rimane un'assunzione ponte. L'inventario degli schemi omette pertanto la regola di tipizzazione generale `K_Eps_Mu`. |
| `depth` | Testimoni di profondità di M-iterazione per la famiglia di raffinamento — sia `m_depth` (a valori finiti, Diakrisis T-2f*, usato da `K-Refine` di base) sia `m_depth_omega` (a valori ordinali tramite prefisso in forma normale di Cantor sotto ε₀, Teorema 136.T di stratificazione transfinita, usato da `K-Refine-omega`). |

### 7a. Il sottomodulo `soundness/` {#7a-the-soundness-submodule}

Il sottomodulo `soundness/` contiene emettitori di modelli di regole per assistenti
alla dimostrazione esterni. Questi sono separati dalla certificazione nativa dei sorgenti. Un
modello generato può assumere le proprie regole di tipizzazione, postulare un risultato o provare un'asserzione
su una rappresentazione semplificata; l'accettazione da parte di un dimostratore esterno da sola
non stabilisce la correttezza dell'implementazione Verum né la corrispondenza
con un teorema originale del corpus. I moduli includono:

| Modulo | Ruolo |
|--------|------|
| `soundness::mod` | Possiede l'inventario canonico dello stato delle regole, le assunzioni IOU registrate e i controlli di deriva (drift). Registra separatamente i rifiuti nativi e i giudizi di modello mancanti. |
| `soundness::lean` | Emette in Lean gli schemi astratti `Typing` supportati e le relative prove dei costruttori. |
| `soundness::coq` | Emette in Coq gli schemi astratti `Typing` supportati e le relative prove dei costruttori. |
| `soundness::isabelle` | Emette una prova per il frammento strutturale che copre variabili, universi, funzioni dipendenti e coppie dipendenti. |
| `soundness::agda` | Emette un inventario di regole in Cubical Agda. L'artefatto registra citazioni e omissioni e non fornisce alcuna prova di tipizzazione. |
| `soundness::discharge_status` | Definisce il `DischargeStatus` separato utilizzato dai manifesti di bootstrap e di attestazione di codegen. |
| `soundness::kernel_v0_manifest` | La tabella del verificatore di manifesto `kernel_v0` (10 regole di bootstrap: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Walker di risoluzione delle dipendenze. Riporta `dependencies_resolved` separatamente da `proof_status` e `unverified_theorems`; non esegue il type-checking delle applicazioni di prova. |
| `soundness::corpus_export` | Serializzatore di corpus per singolo fondamento. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | Traduttori AST → espressione / script di tattica per singolo fondamento. |

`verum audit --trust-extension-report` classifica le regole in
`canonical_rules()` come `Proved`, `UnverifiedFrameworkReference`,
`Admitted`, `Unsupported` o `ModelUnavailable`. La classificazione `Proved`
riguarda lo schema astratto della regola. [Assiomi di framework](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Attestazione di codegen {#8-codegen-attestation}

| Modulo | Ruolo |
|--------|------|
| `codegen_attestation` | Manifesto di scarico del kernel per singolo passo di codegen (teoremi di simulazione in stile CompCert). |

Il gate di audit `verum audit --codegen-attestation` attraversa l'invariante
per singolo passo di ogni passo di codegen.

---

## 9. Infrastruttura di tattiche e prove {#9-tactic-proof-infrastructure}

| Modulo | Ruolo |
|--------|------|
| `tactic_elaborator` | Elaborazione da tattica a termine di prova — collega i corpi di prova Verum (blocchi `proof { ... }`) ai valori `Certificate` verificabili dal kernel tramite `CoreTerm`. |
| `tactics_industrial` | Infrastruttura di tattiche di livello industriale — tattiche di produzione (`lia` / `decide` / `induction` / `congruence` / `eauto` / …) che chiudono i sotto-obiettivi tramite procedure di decisione o ricorsione strutturale, **non** tramite delega SMT. |
| `proof_tree` | `KernelProofNode` + base di replay ad albero di prova per il consumo di formati nativi Verum, canonici e ALETHE. |
| `proof_view` | Esploratore interattivo dello stato di prova — superficie attuale per avanzare passo dopo passo nell'albero di inferenza del kernel. |
| `mechanisation_roadmap` | I manifesti della roadmap di meccanizzazione HTT + Adámek-Rosický — regola algoritmica del kernel V0 che fissa la traiettoria dagli admit citati agli scarichi completamente verificati dal kernel. |

---

## 10. Round-trip e cross-formato {#10-round-trip-cross-format}

| Modulo | Ruolo |
|--------|------|
| `round_trip` | Confronta i termini forniti tramite operazioni strutturali e di forma canonica. `check_round_trip_v2` registra le assunzioni ponte che utilizza. L'inventario degli schemi omette la regola di tipizzazione generale `K_Round_Trip`. |
| `cross_format_gate` | Gate CI rigoroso cross-formato — matrice di copertura che traccia quali prove vengono esportate verso quale dimostratore, facendo emergere le lacune alla pipeline di audit. |

Questi moduli registrano i controlli di traduzione e di copertura. Il confine
pubblico di ammissione per l'[esportazione delle prove](./proof-export.md) rimane separato: l'esportazione
con perdita di teoremi esterni viene rifiutata anziché emessa come certificato.

---

## 11. Prestazioni e caching {#11-performance-caching}

| Modulo | Ruolo |
|--------|------|
| `normalize_cache` | `NormalizeCache` — memoizzazione DashMap per `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` indicizzata su un hash strutturale stabile; il fast-path di `definitional_eq`. |
| `ordinal` | Aritmetica ordinale nativa per il kernel — forma normale di Cantor con estensioni ai grandi cardinali; consumata dal meccanismo di profondità modale (`depth::m_depth_omega`) e dalla torre di riflessione. |

(`support` era precedentemente elencato qui; ora si trova nel Livello A —
il driver unificato `normalize_core` lo rende portante per
ogni regola del kernel che consuma un normalizzatore.)

---

## 12. Il punto di ingresso della libreria {#12-the-library-entry-point}

| Modulo | Ruolo |
|--------|------|
| `lib` | Il file `lib.rs` del crate — riesporta l'API pubblica più il codice di integrazione (la costante `KERNEL_RULE_NAMES`, la riesportazione nell'API pubblica `KernelProofNode`, l'helper `record_inference`, ecc.). |

---

## 13. Riepilogo del conteggio dei moduli {#13-module-count-summary}

```
Livello A — nucleo irriducibile         : 10 moduli
Livello B — differenziale / registro    :  3 moduli
Livello C — meta-correttezza            :  4 moduli (include proof_checker_meta)
ATS-V                                   : 12 moduli (incl. arch_capability_inference + arch_transitive)
Obiettivi di verifica / dispatcher      :  6 moduli
Infrastruttura categoriale              : 14 moduli
Adattatori di correttezza               :  8 moduli + sottomodulo soundness/ (12 file)
Attestazione di codegen                 :  1 modulo
Tattiche / albero di prova              :  5 moduli
Round-trip / cross-formato              :  2 moduli
Prestazioni / caching                   :  2 moduli
Punto di ingresso della libreria        :  1 modulo (lib.rs)
                                        ─────
                                          79 file totali
```

Il nucleo irriducibile di Livello A (`proof_checker.rs` + il driver
di supporto `support.rs` che ogni regola del kernel consuma per
la normalizzazione e l'uguaglianza definizionale) è la base fidata
leggibile dall'auditor. Tutto il resto cita il Livello A oppure ne consuma
l'output. `cargo test -p verum_kernel --lib` fissa un'ampia suite di test
lib più test di integrazione rispetto a questo confine.

---

## 14. Riferimenti incrociati {#14-cross-references}

- [Kernel fidato](./trusted-kernel.md) — l'architettura delle regole
  a tre livelli.
- [Architettura a tre kernel](./two-kernel-architecture.md) — Livello B.
- [Torre di riflessione](./reflection-tower.md) — Livello C.
- [Logica di separazione](./separation-logic.md) — la superficie
  utente del modulo `separation_logic`.
- [Assiomi di framework](./framework-axioms.md) — l'inventario delle
  citazioni che consuma `framework_citation`.
- [Architettura come tipi](../architecture-types/index.md) — i
  moduli `arch_*`.
- [Protocollo di audit](../architecture-types/audit-protocol.md) —
  i gate che consumano tutto quanto sopra.
