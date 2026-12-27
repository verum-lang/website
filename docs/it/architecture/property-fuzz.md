---
sidebar_position: 13
title: Property Fuzz
description: "Fuzzing basato su proprietà mutazionale + generativo sull'elenco dei seed della batteria canonica. Ogni iterazione sceglie un seed, campiona una catena di mutazione di 1–3 elementi, la applica ed esegue il mutante attraverso il registro predefinito dei kernel (Slot A / B / C). Le discordanze vengono ridotte automaticamente a un caso minimo di fallimento; i bias di campionamento sono osservabili tramite strumentazione di copertura per mutazione, per seed e distribuzione della lunghezza delle catene."
locale: "it"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/it/docs/architecture/property-fuzz"
---

# Property Fuzz {#property-fuzz}

> Stato: gate CI portante. 500 iterazioni di fuzzing a ogni
> rilascio. Le discordanze si riducono automaticamente al caso minimo di
> fallimento per il triage; la strumentazione di copertura evidenzia i bias
> di campionamento quando il gate ha esito positivo.

## Avvio rapido {#quick-start}

Esegui una proprietà algebrica deterministica di involuzione (`reverse(reverse(xs)) == xs`) rappresentativa degli invarianti di property testing e fuzzing di Verum:

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. Perché esiste questo gate {#1-why-this-gate-exists}

La batteria canonica da 24 certificati esercita la superficie curata — le
forme che l'autore del kernel ha pensato di testare. Ma un kernel può
coincidere su ogni certificato curato e tuttavia divergere su un caso limite
che il curatore non ha mai considerato. Due kernel algoritmicamente distinti che
condividono un percorso rapido di rifiuto rappresentano il classico punto
cieco: entrambi rifiutano precocemente sulla stessa famiglia di termini malformati
e appaiono identici, pur differendo sottilmente su forme quasi ben tipate.

Il **property fuzz** è il complemento a coda lunga: prende i certificati
canonici sul percorso di accettazione come **seed**, applica mutazioni
strutturali (1–3 per iterazione) ed esegue ciascun mutante attraverso ogni
kernel registrato. L'invariante della proprietà è:

> *Per ogni mutante, ogni kernel registrato raggiunge lo stesso
> verdetto (accettazione o rifiuto).*

La discordanza è il segnale di fallimento dell'audit — un bug
nell'implementazione del kernel coincide esattamente con questo caso. Tutte le
500 iterazioni vengono eseguite interamente in-process senza dipendenze esterne,
mantenendo il gate leggero in CI.

Il gate completa
[`--differential-kernel`](./three-kernel-differential.md) (che
esegue la batteria canonica *curata* attraverso lo stesso registro)
e [`--differential-lean-checker`](./differential-lean-checker.md)
(che esegue la batteria curata tra linguaggi diversi Rust↔Lean).

## 2. Architettura {#2-architecture}

```
        seed_certificates() (15 cert canonici sul percorso di accettazione +
                             1 seed più profondo del combinatore K costruito a mano = 16 seed)
                       ↓
     [iterazione N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 mutazioni dalla grammatica di 11
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (verdetti + report di shrinking + copertura)
```

## 3. Elenco dei seed {#3-seed-roster}

L'insieme dei seed proviene dai **certificati sul percorso di accettazione
della batteria canonica** — i 15 certificati che ogni kernel registrato
accetta. Ciò condivide l'elenco dei seed con `--differential-kernel`: una
regressione in uno dei due gate esercita la stessa superficie di termini.

È integrato con un seed aggiuntivo costruito a mano — il **combinatore K**
(`λA. λB. λa. λ_. a` al tipo `ΠA. ΠB. Πa. Π_. A`) — che presenta un
annidamento di 4 binder, più profondo di qualsiasi elemento della batteria
canonica. Ciò dà alle catene di mutazione spazio per raggiungere forme nuove
che i seed canonici superficiali non potrebbero produrre da soli.

Totale: 16 seed. L'aggiunta di un nuovo certificato sul percorso di accettazione
alla batteria canonica lo aggiunge automaticamente all'elenco dei seed del fuzz.

## 4. Grammatica delle mutazioni {#4-mutation-grammar}

11 mutazioni coprono i margini portanti del kernel:

| Mutazione | Cosa fa | Effetto tipico |
|-----------|---------|----------------|
| `LiftAllUniverses { delta }` | Aggiunge `delta` a ogni `Universe(level)` sia nel termine sia nel tipo, attraversando gli addendi `Concrete` di `Level::Succ`/`Max` | Di solito preserva la tipabilità (test di cumulatività) |
| `LiftTermUniversesOnly { delta }` | Innalza solo gli universi lato termine | Di solito fallisce — entrambi i kernel DEVONO rifiutare in modo identico |
| `LiftClaimedTypeUniversesOnly { delta }` | Innalza solo gli universi lato tipo | Di solito fallisce — idem |
| `ReplaceTermWithUniverseZero` | Sostituisce il termine con `Universe(Concrete(0))` | Di solito fallisce |
| `ReplaceClaimedTypeWithUniverseZero` | Sostituisce il tipo con `Universe(Concrete(0))` | Di solito fallisce |
| `ReplaceTermWithFreeVariable { idx }` | Sostituisce il termine con `Var(idx)` (libera nel contesto vuoto) | DEVE rifiutare come `UnboundVariable` |
| `AppToNonFunction` | Avvolge il termine in `App(term, Universe(0))` | DEVE rifiutare (`App` su non-funzione) |
| `WrapTermInExtraLam { domain }` | Avvolge il termine in uno strato lambda aggiuntivo | Di solito fallisce (il tipo del termine cambia) |
| `SwapTermAndType` | Scambia i campi `term` e `claimed_type` | Di solito fallisce |
| `PiDomainToUniverseZero` | Sostituisce il dominio del Pi-binder più esterno con `Universe(0)` | Spesso compromette la compatibilità del corpo |
| `LamDomainToUniverseZero` | Sostituisce il dominio del Lam-binder più esterno con `Universe(0)` | Spesso fallisce |

Una **catena di mutazione** è composta da 1–3 mutazioni applicate in sequenza.
Catene > 3 saturano (le mutazioni smettono di produrre forme nuove) e sprecano
budget CI. `MAX_MUTATION_CHAIN_LEN = 3` è la costante.

## 5. Determinismo + riproducibilità {#5-determinism-reproducibility}

Il PRNG è xorshift64* inizializzato dalla costante `base_seed` della campagna
(`0xA174_F022_5EE7_DEAD`). Nessuna dipendenza dal crate `rand` — il kernel
mantiene minima la propria superficie di dipendenze.

**Stesso seed → stessa sequenza di mutanti.** Una discordanza individuata in CI
è sezionabile rieseguendo localmente con il seed registrato; la tripla esatta
`(iteration, seed_index, chain_tags)` nel report di audit identifica in modo
univoco il mutante che fallisce.

## 6. Shrinking {#6-shrinking}

Quando viene trovata una discordanza, l'harness **riduce automaticamente**
(*shrink*) la catena a un caso minimo di fallimento.

Algoritmo: rimozione greedy di 1 elemento, ripetuta fino al punto fisso. A
ogni passo si prova a rimuovere una mutazione dalla catena (in ogni posizione)
e si riesegue attraverso il registro. La prima rimozione che *preserva* la
discordanza diventa la nuova catena; si itera. Termina quando nessuna rimozione
di un singolo elemento preserva la discordanza.

Per `MAX_MUTATION_CHAIN_LEN = 3` questo richiede al massimo 6 chiamate al
registro per shrink — costo trascurabile rispetto al budget di esecuzione CI.

Una catena ridotta a vuota costituisce la classe di bug a massima priorità: il
seed da solo presenta discordanza, il che significa che la deriva
nell'implementazione del kernel esiste sulla superficie curata *non mutata*.
Ciò viene segnalato in modo distinto nell'output di audit.

## 7. Strumentazione di copertura {#7-coverage-instrumentation}

Tre assi di copertura vengono registrati per ogni campagna:

* **`per_mutation_hits`** — conteggio per tag di mutazione. Una mutazione con
  zero occorrenze su 500 iterazioni è sospetta (probabile bug in
  `sample_mutation` o rinomina del tag).
* **`per_seed_hits`** — conteggio per indice di seed. In una campagna da 500
  iterazioni su 16 seed, ogni seed dovrebbe avere ≈ 31 occorrenze
  (pianificazione round-robin).
* **`chain_length_distribution`** — istogramma delle lunghezze di catena
  osservate. L'indice `i` contiene il conteggio delle iterazioni la cui catena
  aveva lunghezza `i+1`. La distribuzione dovrebbe essere approssimativamente
  uniforme su 1..=`MAX_MUTATION_CHAIN_LEN`.

Mostrato nell'output in formato semplice quando il gate **supera** il controllo
— intercetta i bias di campionamento prima che nascondano un bug del kernel.

## 8. Difetti progettati per essere intercettati da questo gate {#8-defects-this-gate-is-designed-to-catch}

Le classi di bug che questo gate intercetta e che `--differential-kernel`
(batteria curata) non può rilevare:

* **Spostamento di de Bruijn errato in un kernel** — uno shift che concorda con
  sé stesso ma diverge rispetto a un kernel basato su closure. Catene di
  mutazione che innalzano profondamente gli universi esercitano la cascata di
  shift.
* **Errore off-by-one nell'aritmetica degli universi** — ogni catena guidata da
  `LiftAllUniverses` sonda la scala degli universi.
* **Deriva di η-equivalenza** — `WrapTermInExtraLam` produce forme di
  η-redex; un kernel privo di η-equivalenza diverge.
* **Cattura di sostituzione su binder oscurati** — riscritture concatenate del
  dominio (`PiDomainToUniverseZero` poi `WrapTermInExtraLam`) costruiscono il
  pattern di shadowing.

## 9. Esecuzione locale {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# Output JSON (dettagli completi delle discordanze + matrice di copertura).
verum audit --differential-kernel-fuzz --format json
```

Output (estratto — gate superato):

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. Integrazione in CI {#10-wiring-in-ci}

Parte di `verum audit --bundle`. Nessuna dipendenza esterna — interamente in
Rust in-process.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Manutenzione {#11-maintenance}

**Aggiungere un seed**: accoda un certificato sul percorso di accettazione alla
batteria canonica. L'elenco dei seed del fuzz lo acquisisce automaticamente.

**Aggiungere una mutazione**:

1. Aggiungi una variante all'enum `Mutation` nel modulo di fuzzing
   differenziale.
2. Implementa il relativo ramo di `apply_mutation`.
3. Estendi il tag diagnostico stabile della variante.
4. Estendi `sample_mutation` per estrarla.
5. Esegui `verum audit --differential-kernel-fuzz`; il nuovo tag dovrà apparire
   nella matrice di copertura con occorrenze diverse da zero.

**Triage di una discordanza**:

1. Leggi i dettagli della discordanza + la catena minima ridotta dal report di
   audit.
2. Ricostruisci il mutante applicando la catena minima a
   `seed_certificates()[seed_index]`.
3. Esegui passo-passo i kernel in disaccordo in modo indipendente — il kernel
   che produce il verdetto errato secondo le regole di tipizzazione in
   `crates/verum_kernel/src/proof_tree.rs` e
   `crates/verum_proof/src/proof_checker.rs` è quello con il bug.
4. Aggiungi un certificato di regressione che rispecchi il mutante minimo alla
   batteria canonica affinché il bug non riemerga silenziosamente.

## 12. Riferimenti incrociati {#12-cross-references}

- [Kernel fidato](./trusted-kernel.md) — Slot A.
- [Differenziale a tre kernel](./three-kernel-differential.md) —
  il gate gemello sulla batteria curata (stesso registro, diversa
  distribuzione degli input).
- [Checker Lean differenziale](./differential-lean-checker.md) —
  complemento tra linguaggi diversi.
- [Superficie CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabella completa dei flag di audit.
