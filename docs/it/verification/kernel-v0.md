---
sidebar_position: 6
title: "kernel_v0 — meta-teoria di bootstrap di Verum"
description: "Descrizioni delle regole di bootstrap lato Verum, il relativo manifesto e il confine tra la policy di audit e un verificatore eseguibile self-hosted."
slug: "/it/docs/verification/kernel-v0"
locale: "it"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — meta-teoria di bootstrap di Verum {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` è lo specchio **in linguaggio Verum** del verificatore di termini
di prova della base fidata nell'implementazione host. Risiede in
`core/verify/kernel_v0/` e fornisce una descrizione a 10 regole verificabile
a mano, utilizzata dal manifesto di bootstrap e dai relativi audit. La sua
esistenza non stabilisce ogni altra regola del kernel né un'implementazione
di verifica self-hosted.

L'obiettivo architetturale è un verificatore Verum eseguibile con una catena
di bootstrap verificabile. Lo slot attuale del registro è un wrapper Rust: richiama
il verificatore diretto e poi ispeziona i manifesti delle regole e la policy. Il self-hosting
richiede un'implementazione aggiuntiva e un argomento di fiducia sulla compilazione.

Per l'architettura a tre livelli di regole si veda
[Kernel fidato](./trusted-kernel.md). Per il testing differenziale a tre
kernel — incluso `kernel_v0` come terzo slot algoritmico — si veda
[Architettura a tre kernel](./two-kernel-architecture.md).

## Avvio rapido {#quick-start}

Verifica un lemma minimale di preservazione dell'ordine controllato in modo pulito sotto il confine di fiducia del kernel:

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. Il quadro architetturale {#1-the-architectural-picture}

```text
Descrizioni delle regole lato Verum → manifesto di bootstrap e citazioni
                                           ↓
.vproof → Certificate::verify diretto → controlli di manifesto/policy
                                           ↓
                              verdetto dello slot di registro kernel_v0
```

Il manifesto classifica le regole come scaricate strutturalmente, attribuite a un
framework oppure portatrici di un obbligo pendente. Un elenco vuoto di IOU
pendenti è una proprietà di tale classificazione. Non significa che ogni risultato
citato abbia subito un replay come prova locale né che la correttezza dell'implementazione
derivi dall'elenco.

## 2. Le 10 regole minimali {#2-the-10-minimal-rules}

| Regola | File | Stato | Descrizione |
|------|------|--------|-------------|
| K-Var | `rules/k_var.vr` | Proved | Ricerca di variabile nel contesto: `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — stratificazione degli universi, polimorfa sulle espressioni di livello (`Concrete`/`Var`/`Succ`/`Max`) |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Formazione di tipi Π: `(A:U(n)) → (B:U(m))` in `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | Introduzione λ: il tipo del corpo sotto legante fornisce il tipo Π |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | Eliminazione dell'applicazione + sostituzione |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | La β-riduzione `(λx.M) N ⤳ M[N/x]` preserva il tipo |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | η-equivalenza `λx.(f x) ≡ f` quando `x ∉ FV(f)` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | Sottotipizzazione (cumulatività degli universi) |
| K-FwAx | `rules/k_fwax.vr` | Proved | Ammissione di assiomi consapevole del fondamento (solo Prop) |
| K-Pos | `rules/k_pos.vr` | Proved | Controllo di positività (Berardi 1998 — non positivo ⇒ ⊥) |

Il manifesto di bootstrap a dieci regole utilizza un proprio `DischargeStatus`.
Classifica quattro regole come scaricate strutturalmente e sei come
`DischargedByFramework`. Tale etichetta registra una citazione. L'inventario separato
degli schemi delle regole del kernel utilizza `UnverifiedFrameworkReference` per le
citazioni non verificate e traccia esplicitamente i giudizi di modello mancanti.
[Assiomi di framework](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Il gate di audit `verum audit --kernel-v0-roster` attraversa il
manifesto e conferma che ogni regola abbia il corrispondente file
`.vr`. Una deriva tra manifesto e filesystem costituisce un fallimento della build.

## 3. Base di fiducia — ciò che legge l'auditor {#3-trust-base-what-the-auditor-reads}

La base fidata è abbastanza piccola da poter essere letta dall'inizio alla fine
da un auditor:

| Componente | Contributo alla fiducia |
|---|---|
| Modulo `proof_checker` | verificatore CoC esteso (Π/Σ/Id, tipi induttivi indicizzati del primo ordine e definizioni locali trasparenti con polimorfismo degli universi) — 17 regole, `infer` + `check` bidirezionali |
| Sorgente Verum `kernel_v0/` | specchio a 10 regole verificabile a mano; un file per regola più lemmi di correttezza |
| Verificatore di manifesto | type-check strutturale + pulizia dell'audit del manifesto + footprint di meta-correttezza + dispatch intrinseco rigoroso per singola regola |

Le descrizioni lato Verum rendono ispezionabili i giudizi e gli obblighi nel
linguaggio stesso. Un'asserzione completa di self-hosting richiede inoltre l'esecuzione
del verificatore, la preservazione attraverso il relativo compilatore e una catena esplicita
di fiducia del bootstrap. Cambiare soltanto il linguaggio di implementazione non scarica
tali obblighi.

## 4. Il ruolo nel kernel differenziale {#4-the-differential-kernel-role}

`kernel_v0` è il **terzo slot** in
`verum audit --differential-kernel`:

| Slot | Implementazione | Stato |
|------|----------------|--------|
| 1 | `proof_checker` (Algoritmo A — bidirezionale + WHNF) | attivo |
| 2 | `proof_checker_nbe` (Algoritmo B — NbE) | attivo |
| 3 | `KernelV0Kernel` (Algoritmo C — verificatore guidato da manifesto che consuma il manifesto `kernel_v0/` nei sorgenti Verum) | attivo |

L'invariante del gate differenziale si rafforza: ogni certificato
viene confrontato attraverso gli slot selezionati del registro. Il terzo slot dipende
dal primo; eventuali disaccordi richiedono l'ispezione sia della verifica dei termini
sia degli esiti della policy.

## 5. La struttura dei file {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← panoramica dell'architettura
├── mod.vr                    ← aggregatore di modulo
├── core_term.vr              ← induttivo CoreTerm (specchia proof_checker::Term)
├── context.vr                ← Context (stack di tipi indicizzato alla de Bruijn)
├── judgment.vr               ← giudizio Γ ⊢ t : T (buona tipizzazione)
├── soundness.vr              ← lemma di correttezza di primo livello
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← panoramica dei lemmi
    ├── mod.vr                ← aggregatore dei lemmi
    ├── beta.vr               ← β-confluenza (lemma di Newman)
    ├── eta.vr                ← η-confluenza
    ├── sub.vr                ← riflessività/transitività della sottotipizzazione
    ├── subst.vr              ← lemma di sostituzione
    └── cartesian.vr          ← chiusura cartesiana dei contesti
```

Ogni file è codice sorgente Verum leggibile a mano.

## 6. Verbosità per singola regola — esempio svolto `K-Var` {#6-per-rule-verbosity-k-var-worked-example}

Un file rappresentativo (`rules/k_var.vr`) fornisce:

- Il giudizio: `Γ ⊢ Var(n) : Γ[n]` per un contesto ben formato.
- La codifica Verum `introduce_var` (definita in `judgment.vr` e
  riesportata da `rules/k_var.vr`), che restituisce `Maybe<Derivation>` —
  una derivazione di variabile quando la ricerca ha successo, e `None` altrimenti.
- Il teorema aritmetico di correttezza dei limiti di indice `k_var_sound`
  (`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`),
  annotato con `@verify(formal)` e `@kernel_discharge("kernel_var_strict")`
  e scaricato tramite `proof by auto;`.

Ciascuno dei 10 file di regole ha la stessa struttura — giudizio +
codifica + lemma + scarico o admit. Gli auditor leggono il file
dall'inizio alla fine senza dipendenze esterne.

## 7. Lettura del registro di bootstrap {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` elenca per ogni voce del manifesto
nome della regola, simbolo del lemma, file sorgente e stato di bootstrap. Le righe classificate
come `discharged_by_framework` includono inoltre il percorso locale del lemma, l'identificativo
del framework e la citazione upstream. L'audit controlla il registro rispetto ai
file sorgente. Verificare la prova citata e la sua corrispondenza con la
regola di bootstrap richiede evidenze separate.

## 8. Perché uno specchio separato lato Verum {#8-why-a-separate-verum-side-mirror}

Lo specchio espone i giudizi intesi, le loro dipendenze e la loro
presentazione a livello di sorgente. Supporta i controlli di deriva del manifesto e fornisce
un'interfaccia per un futuro verificatore Verum eseguibile.

Il gate differenziale esistente confronta gli algoritmi diretto e NbE;
il suo slot di bootstrap aggiunge controlli sul manifesto dello specchio riutilizzando il
verdetto diretto. Si tratta di un'utile infrastruttura di audit con un confine chiaro,
non della prova che una seconda implementazione sia già in esecuzione in Verum.

## 9. Riferimenti incrociati {#9-cross-references}

- [Kernel fidato](./trusted-kernel.md) — l'architettura delle regole
  a tre livelli.
- [Architettura a tre kernel](./two-kernel-architecture.md) —
  il livello differenziale in cui `kernel_v0` è registrato come
  terzo slot algoritmico (Algoritmo C).
- [Torre di riflessione](./reflection-tower.md) — il livello di
  meta-correttezza sopra i kernel.
- [Gate di correttezza](./soundness-gates.md) — la formalizzazione
  a livello di predicato.
- [Protocollo di audit](../architecture-types/audit-protocol.md) —
  i gate `--kernel-v0-roster` e `--soundness-iou`.
