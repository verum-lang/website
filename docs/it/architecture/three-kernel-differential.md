---
sidebar_position: 12
title: "Verifica differenziale a tre kernel"
description: "Gate di concordanza a N vie sulla batteria canonica da 24 certificati: Slot A (proof_checker bidirezionale + WHNF), Slot B (proof_checker_nbe Normalisation by Evaluation), Slot C (verificatore guidato da manifest kernel_v0). Due algoritmi di controllo dei termini e un wrapper di policy sul verificatore diretto vengono confrontati certificato per certificato; qualsiasi disaccordo fa fallire l'audit."
locale: "it"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "de39b92c1c53c450"
slug: "/it/docs/architecture/three-kernel-differential"
---

# Verifica differenziale a tre kernel {#three-kernel-differential}

> Stato: gate CI portante. La batteria canonica da 24 certificati viene
> eseguita attraverso i tre slot di verifica registrati in-process a ogni
> rilascio; il disaccordo sui verdetti a coppie fa fallire l'audit.

## Avvio rapido {#quick-start}

Verifica un'identità aritmetica distributiva pulita che tutti e tre i kernel differenziali controllano in modo uniforme:

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. Perché esiste questo gate {#1-why-this-gate-exists}

L'audit dello schema del kernel inventaria 38 regole. Il replay esterno verifica il
sottoinsieme codificato da ciascun dimostratore selezionato. [Verifica con dimostratori esterni](./external-prover-verification.md)

Il gate differenziale del verificatore Lean controlla **i verdetti del kernel a runtime
rispetto a una re-implementazione Lean indipendente
cross-linguaggio**
([differential-lean-checker](./differential-lean-checker.md)).

Nessuno di questi due controlli risponde alla domanda:

> *Le molteplici implementazioni del kernel in-process sono coerenti
> tra loro?*

La base fidata (`crates/verum_proof/src/proof_checker.rs`, riesportata
da `verum_kernel`, vedi [Confini di fiducia del kernel](./trusted-kernel.md)) esegue
un type-checking bidirezionale con sostituzione esplicita + WHNF.
Il registro contiene anche due slot di verifica:

* **`proof_checker_nbe.rs`** (`crates/verum_proof/src/proof_checker_nbe.rs`) —
  Normalisation by Evaluation. Valutazione semantica basata su closure +
  quoting indicizzato per livello. Algoritmo diverso; stessa relazione input/output.
* **Verificatore di manifest `kernel_v0`** — si ancora al verdetto strutturale
  della base fidata, poi esegue controlli **ortogonali** di meta-correttezza:
  ogni regola `kernel_v0` deve essere esente da rilievi di audit, l'impronta
  di meta-correttezza deve rientrare in `ZFC + 2 strongly-inaccessibles`,
  e ogni strict-intrinsic per regola deve effettuare il dispatch positivamente attraverso
  il registro canonico.

Lo Slot B può far emergere difetti nel controllo dei termini nello Slot A perché il suo algoritmo
di valutazione differisce. Lo Slot C invoca lo Slot A e poi aggiunge controlli di policy; condivide
qualsiasi verdetto sui termini derivante da tale chiamata. La concordanza tra i tre slot
non equivale pertanto a tre derivazioni indipendenti. Gli algoritmi sui termini
condividono inoltre la sintassi e gli helper per i livelli di universo.

Vedi il [§4](#4-bug-class-this-gate-is-designed-to-catch) per la classe
di bug rappresentativa che questa progettazione porta alla luce.

## 2. I tre kernel {#2-the-three-kernels}

| Slot | Algoritmo |
|------|-----------|
| **A** | Type-checking bidirezionale con sostituzione esplicita + WHNF (`proof_checker.rs`). La base fidata. |
| **B** | Normalisation by Evaluation con closure + quoting indicizzato per livello (`proof_checker_nbe.rs`). Strutturalmente distinto dallo Slot A. |
| **C** | Verificatore di meta-correttezza guidato da manifest (`kernel_v0`). Si ancora al verdetto strutturale dello Slot A, poi scorre il registro delle regole di bootstrap verificando pulizia all'audit + impronta di meta-correttezza + dispatch degli strict-intrinsic. |

Il `KernelRegistry` predefinito li registra tutti e tre. Un nuovo slot deve specificare il proprio calcolo, le proprie dipendenze di fiducia e il proprio comportamento di completamento
prima di poter partecipare in modo significativo al confronto.

## 3. La batteria canonica {#3-the-canonical-battery}

Un'unica libreria da 24 certificati — il registro della batteria canonica — è
la fonte di verità per **ogni** audit differenziale del kernel.
Sia questo gate sia `--differential-lean-checker` la utilizzano; il
primo la esegue attraverso gli Slot A / B / C, il secondo attraverso il kernel Rust
+ l'eseguibile Lean ReferenceChecker. Una sola batteria, due
gate, copertura complementare.

La batteria copre:

| Sezione | ID certificati | Regole del kernel esercitate |
|---------|----------------|------------------------------|
| Formazione degli universi | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + confine superiore della torre degli universi |
| Ricerca delle variabili | `var0-empty-ctx-fails` | T-Var (negativo) |
| Identità | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Identità polimorfa | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (profondità 2) |
| Formazione di Pi | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Applicazione | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Confine di overflow degli universi | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | Rifiuto di `Universe(u32::MAX)` + via d'uscita alla sommità della torre |
| Validazione del tipo dichiarato | `defect-4-claimed-is-value` | `claimed_type` deve essere esso stesso un tipo |
| Funzione costante | `const-fn` | T-Lam-Intro profondità 2 |
| Binder profondo | `deep-var` | T-Var profondità 3 |
| Redex η | `eta-via-id-application` | T-Conv tramite η |
| Mancata corrispondenza di tipo | `id-claimed-as-universe` | T-Conv (negativo) |

Totale: 24 certificati. Aggiungere una nuova voce fissa una regressione per ogni
kernel — il certificato attraversa automaticamente gli Slot A / B / C e il
Lean ReferenceChecker.

## 4. Classe di bug che questo gate è progettato per intercettare {#4-bug-class-this-gate-is-designed-to-catch}

Lo schema differenziale intercetta bug algoritmici visibili solo quando
due kernel strutturalmente diversi discordano sullo stesso input.
Due casi rappresentativi individuati dal gate:

1. **Overflow di universo alla sommità della torre.** Il kernel NbE (Slot B)
   accettava `Universe(u32::MAX) : Universe(0)` perché il suo ramo
   `Term::Universe(n)` usava un'aritmetica ingenua `n + 1`, avvolgendosi
   a 0 nelle build di release — mentre il kernel bidirezionale (Slot A)
   rifiutava correttamente. Entrambi i kernel ora passano attraverso
   `Level::checked_succ`, restituendo `None` (→ `UniverseOverflow`)
   quando il portatore concreto raggiunge `u32::MAX`. I portatori simbolici
   (`Var`/`Succ`/`Max`) sono illimitati, quindi l'overflow è impossibile per
   costruzione.

2. **App su una testa non-funzione.** Il kernel NbE accettava
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)` perché il caso di fallback
   di `apply_value` scartava silenziosamente l'applicazione. Lo Slot A
   rifiutava tramite `NotAFunction`; il collasso silenzioso dello Slot B produceva
   una falsa accettazione. Risolto introducendo `Neutral::NStuck(Box<Value>)`:
   le teste non-funzione vengono incapsulate come `NApp(NStuck(f), x)` affinché `def_eq` veda
   l'applicazione strutturalmente e non equipari mai `App(stuck, x)`
   al semplice `stuck`. Lo stesso meccanismo ora incapsula `Fst`/`Snd` e
   `J(_, _, scrutinee)` sugli scrutinee non canonici.

In entrambi i casi il bug sarebbe stato distribuito silenziosamente nella build di release
di NbE. Il gate differenziale li ha intercettati alla prima esecuzione contro
la batteria canonica; entrambi i casi limite sono ora fissati da test di regressione
+ invarianti di property-fuzz.

## 5. Esecuzione locale {#5-running-locally}

```bash
# Predefinito — esegue tutti e tre i kernel, stampa la matrice dei verdetti per certificato.
verum audit --differential-kernel

# Output JSON per elaborazione automatica. Rapporto scritto in
# target/audit-reports/differential-kernel.json.
verum audit --differential-kernel --format json
```

Nessuna dipendenza esterna — tutti e tre i kernel vengono eseguiti in-process in Rust.

## 6. Integrazione in CI {#6-wiring-in-ci}

Fa parte di `verum audit --bundle` (l'audit complessivo).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

Modalità di fallimento in CI: il rapporto elenca ciascun certificato in disaccordo indicando
quali kernel hanno accettato e quali hanno rifiutato. Indagine di debug:

1. Leggere `term` e `claimed_type` del certificato da
   `crates/verum_kernel/src/canonical_battery.rs`.
2. Eseguire passo-passo indipendentemente i kernel in disaccordo. Ciascun kernel ha
   il proprio punto di ingresso `verify`; segnare il passo di riduzione che fallisce.
3. Il kernel che produce il verdetto *errato* secondo le regole di tipizzazione
   in `crates/verum_kernel/src/proof_tree.rs` e
   `crates/verum_proof/src/proof_checker.rs` è quello contenente il bug.

## 7. Manutenzione {#7-maintenance}

Quando **si aggiunge un certificato** alla batteria canonica:

1. Aggiungere un `CanonicalCert::accept(id, term, claimed_type)` (oppure
   `::reject(...)`) a `canonical_battery()` in
   `crates/verum_kernel/src/canonical_battery.rs`. Ogni certificato porta con sé il proprio
   esito atteso tramite il campo `expected_outcome: ReplayOutcome`
   (`ReplayOutcome::Accepted`, `ReplayOutcome::Rejected`, ecc.), quindi
   non vi è alcuna tabella parallela dei verdetti da mantenere sincronizzata.
2. Eseguire `verum audit --differential-kernel` e
   `verum audit --differential-lean-checker`. Entrambi i gate devono
   raggiungere l'unanimità e i test di integrità per kernel
   devono concordare con `cert.expected_outcome` prima del merge.

Quando **si rileva un disaccordo tra kernel**:

1. Esaminare il rapporto per vedere *quale* slot diverge.
2. Confrontare il verdetto dello Slot A con le regole di tipizzazione —
   lo Slot A è la base fidata, quindi dovrebbe avere ragione a meno che non siano
   cambiate le regole di tipizzazione stesse.
3. Correggere lo slot che si comporta in modo errato e documentare la classe di difetto nei
   commenti della batteria canonica e nei test unitari del kernel.
4. Confermare che il disaccordo si risolva nell'unanimità.

## 8. Riferimenti incrociati {#8-cross-references}

- [Kernel fidato](./trusted-kernel.md) — Slot A.
- [Verificatore differenziale Lean](./differential-lean-checker.md) —
  il complemento cross-linguaggio (kernel della base fidata ↔ Lean
  ReferenceChecker sulla stessa batteria canonica).
- Per la copertura per backend degli schemi di regole esportati, vedi [Verifica con dimostratori esterni](./external-prover-verification.md).
- [Superficie CLI di `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabella completa dei flag di audit.
