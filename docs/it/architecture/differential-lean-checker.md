---
sidebar_position: 11
title: Checker differenziale in Lean
description: "Gate di concordanza certificato per certificato tra il kernel con base fidata di Verum e un eseguibile Lean indipendente (verum_replay_checker). Una batteria canonica di 24 certificati viene eseguita su entrambi; i verdetti per ciascun certificato devono coincidere. Laddove il replay tri-prover verifica la forma metateorica dell'esportazione di correttezza, questo gate verifica il kernel operativo: gli stessi giudizi di accettazione/rifiuto di una reimplementazione."
locale: "it"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/it/docs/architecture/differential-lean-checker"
---

# Checker differenziale in Lean {#differential-lean-checker}

> Stato: gate di CI portante. La batteria canonica di 24 certificati viene
> eseguita attraverso il kernel con base fidata e il ReferenceChecker Lean a
> ogni rilascio; una discordanza di verdetto su un certificato fa fallire
> l'audit.

## Avvio rapido {#quick-start}

Esegui una legge di associatività limitata che i proof checker indipendenti verificano in modo identico insieme al relativo controllo a runtime:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Perché esiste questo gate {#1-why-this-gate-exists}

L'audit dello schema controlla l'inventario delle regole dichiarate ed
esporta giudizi di tipizzazione astratti. Lean e Coq possono eseguire il
replay degli schemi di regole supportati. Isabelle verifica il frammento
strutturale. Agda registra l'inventario.
[Verifica con prover esterni](./external-prover-verification.md)

Il checker differenziale verifica se il checker nativo e la sua controparte
in Lean accettano o rifiutano lo stesso certificato.

Un bug in uno dei due kernel che non emerge come discrepanza nella forma
della metateoria — uno spostamento di de Bruijn errato, un caso eta
mancante, una sostituzione scorretta, un errore di uno nell'aritmetica
degli universi — è esattamente il tipo di bug che il checker metateorico
non può intercettare. La soluzione portante consiste nell'**eseguire lo
stesso certificato attraverso entrambe le implementazioni e confrontare i
verdetti**.

Questo è `--differential-lean-checker`. Vedi il
[§5](#5-bug-class-this-gate-is-designed-to-catch) per la classe di bug
rappresentativa che questo schema progettuale porta alla luce.

## 2. I due kernel {#2-the-two-kernels}

| Kernel | Implementazione |
|--------|-----------------|
| **Base fidata** | Il type checker bidirezionale del kernel su un calcolo `Term` alla de Bruijn. L'autorità del verdetto. |
| **Riferimento Lean** | Reimplementazione indipendente in Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) su un ADT `Term` strutturalmente identico. Rispecchia i quattro invarianti rafforzati del kernel: completezza η, guardia contro l'overflow degli universi, tetto di fuel per WHNF e validazione del tipo rivendicato. |

Le due implementazioni sono state sviluppate separatamente rispetto alla
stessa specifica delle regole di tipizzazione (`crates/verum_kernel/src/proof_tree.rs`
e `crates/verum_proof/src/proof_checker.rs`): sono progettate per
discordare soltanto quando una delle due contiene un bug.

## 3. La batteria canonica di 24 certificati {#3-the-24-cert-canonical-battery}

La batteria
(`canonical_battery()` in `crates/verum_kernel/src/canonical_battery.rs`)
è costruita manualmente per esercitare ogni percorso portante del kernel e
risiede nel crate del kernel come unica fonte di verità: gli stessi 24
certificati attraversano questo gate (interlinguaggio Rust↔Lean) **e** il
gate in-process a N kernel
([differenziale a tre kernel](./three-kernel-differential.md)).
La modifica della batteria avviene in un unico punto; entrambi i gate
acquisiscono automaticamente la nuova copertura.

### Certificati del percorso di accettazione (15 certificati — entrambi i kernel devono accettare) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| ID certificato | Termine | Tipo rivendicato | Regole del kernel esercitate |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ all'universo più basso |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | T-Univ a metà torre |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | T-Lam-Intro + T-Var a `U(0)` |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | T-Lam-Intro + T-Var a `U(3)` |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Identità polimorfa (profondità 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (`max` tra dominio e codominio) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Limite superiore della torre degli universi |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + ricerca del binder esterno |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | T-Pi-Form a un universo superiore |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | Freccia identità a `U(0)` |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Ricerca di binder profondo (profondità 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | T-Conv tramite riduzione β/η |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form annidato (profondità 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | T-Lam-Intro annidato (profondità 2) |

### Certificati del percorso di rifiuto (9 certificati — entrambi i kernel devono rifiutare) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| ID certificato | Termine | Tipo rivendicato | Motivo del rifiuto |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | Violazione di T-Univ (salta un livello di universo) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | T-Var variabile non legata in contesto vuoto |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | Discrepanza T-Conv (funzione rivendicata come `U(0)`) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | Discrepanza di dominio T-App-Elim (`U(5)` vs `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim applicato a una non-funzione |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | Il successore esatto di universo non deve mai fare wrap a `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | Validazione di `claimed_type`: deve essere esso stesso un tipo |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | Discrepanza di dominio T-App-Elim annidata |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | Discrepanza T-Conv (funzione rivendicata come `U(1)`) |

Totale: 24 certificati (15 accettati + 9 rifiutati). La batteria è chiusa
rispetto alle regressioni: ogni nuovo difetto scoperto nel kernel aggiunge
una voce di regressione in `canonical_battery()`.

## 4. Il protocollo {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 voci CanonicalCert         │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ kernel base fidata │           │ Serializza batteria│
  │                    │           │ → file JSON        │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ per ciascun cert   │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (exe Lean) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Esegui exe Lean    │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → verdetti JSON    │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Controllo incrociato │
                 │ parità campo ok      │
                 │ per ogni certificato │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Agreements:   │
               │ 24, Disagreements: 0     │
               └──────────────────────────┘
```

L'eseguibile Lean (`verum_replay_checker`) è un target Lake definito in
`verification/external/lean/lakefile.toml`. L'harness di audit Rust
(`load_differential_battery()` in `crates/verum_cli/src/commands/audit.rs`)
lo compila su richiesta (memorizzato in cache dopo la prima compilazione),
quindi lo invoca passando il percorso del file JSON della batteria come primo
argomento da riga di comando. L'output viene letto da stdout, analizzato e
confrontato con i verdetti di Rust.

I verdetti vengono confrontati esclusivamente tramite il campo `ok : Bool`:
i tag di errore vengono salvati per lettura diagnostica ma **non** devono
necessariamente coincidere tra le implementazioni (categorie di errore
diverse sono una scelta implementativa, non un'affermazione di correttezza).

## 5. Classe di bug che questo gate è progettato per intercettare {#5-bug-class-this-gate-is-designed-to-catch}

Il pattern differenziale intercetta divergenze algoritmiche visibili solo
quando due kernel strutturalmente diversi discordano sullo stesso input.
Un caso rappresentativo nella batteria di regressione è il limite superiore
della torre degli universi. Quando il verificatore di certificati del kernel
inferisce il kind di `claimed_type`, un `Universe(u32::MAX)` attiva
`UniverseOverflow` sul proprio successore — anche se `claimed_type` *è* un
tipo valido in cima alla torre degli universi. Il tipo `Nat` di Lean è
illimitato, quindi un'implementazione ingenua in Lean accetta il certificato
mentre il kernel con base fidata lo rifiuta correttamente.

La soluzione di Verum: la verifica dei certificati tratta `UniverseOverflow`
dal passo di kind-checking come «`claimed_type` risiede in cima alla torre
degli universi — resta un tipo». Il successivo controllo di uguaglianza
definizionale tra tipo inferito e tipo rivendicato intercetta qualsiasi
reale discrepanza di tipo a valle. Il certificato di confine
(`defect-2-univ-max-minus-one-ok`) fa parte in modo permanente della
batteria di regressione.

## Certificati di traccia generali {#general-trace-certificates}

Il checker portatile supporta dichiarazioni complete di tipi di dati del
primo ordine, costruttori di proprietà, campi dipendenti nei costruttori,
famiglie indicizzate, induzione dipendente e definizioni locali verificate.
I domini degli indici formano un telescopio dipendente; gli indici di
risultato dei costruttori e gli indici dei campi ricorsivi devono superare
il controllo rispetto a esso.
`verification/certificates/check_indexed_induction.py` esegue il replay di
un teorema generale indicizzato sulla lunghezza dei vettori e rifiuta indici
o prove induttive modificati. Il checker di riferimento indipendente in Lean
consuma lo stesso certificato serializzato; non seleziona una regola di
prova dal nome del teorema o dai metadati.

`verification/certificates/generate_conservative_refinement.py` costruisce
prove generali chiuse di esecuzione finita e preservazione dell'osservazione.
Esse quantificano sui tipi di stato e di azione, sulle funzioni di
transizione, sul sollevamento delle azioni dipendente dallo stato e sulla
proiezione. La commutazione di passo è richiesta a ogni azione ammissibile
eseguita. La conclusione preserva gli stati visitati e gli esiti distinti
continue, stop e refuse, inclusi i payload terminali e di rifiuto. La
preservazione dell'osservazione richiede inoltre la commutazione puntuale
dell'osservazione.

Eseguire il controllo di accettazione dalla radice del repository Verum:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

Il runner utilizza il processo nativo effettivo con risorse delimitate e il
replay indipendente in Lean. I controlli negativi alterano lo stato di
continuazione, la classificazione dell'esito, i payload, l'ammissibilità
ricorsiva e l'evidenza di osservazione mantenendo l'enunciato formale
originale. Il rifiuto deve raggiungere la verifica della prova; un errore
di decodifica o l'esaurimento del budget delle risorse non conta come
controllo negativo riuscito.

Queste prove sono leggi di esecuzione condizionali. Non stabiliscono la
qualità dell'apprendimento, della ricerca o della selezione, la disponibilità
universale di uno stato iniziale sollevato, né l'implementazione da parte di
un particolare runtime delle premesse di transizione e consegna. Inoltre, la
concordanza del checker di riferimento indipendente non costituisce una
dimostrazione della correttezza implementativa del checker Rust.

## 6. Esecuzione in locale {#6-running-locally}

Eseguire i comandi dalla radice del repository Verum.
`verification/external/lean/lean-toolchain` seleziona la versione esatta di
Lean; utilizzare tale versione fissata per i controlli locali e la CI invece
di mantenere una seconda versione.

```bash
# Predefinito — esegue il kernel con base fidata + exe Lean, riporta i verdetti per certificato.
verum audit --differential-lean-checker

# Output JSON per elaborazione automatica. Batteria + verdetti Rust
# salvati in target/audit-reports/differential-lean/battery.json;
# verdetti Lean e verdetto finale su stdout.
verum audit --differential-lean-checker --format json
```

Prerequisiti:
- Lean 4 tramite elan: <https://leanprover.github.io/get_started/>
- Il passo di build Lake è incrementale: la build iniziale compila
  `verum_replay_checker` e le esecuzioni successive riutilizzano il binario
  memorizzato nella cache.

## 7. Integrazione nella CI {#7-wiring-in-ci}

Il gate fa parte di `verum audit --bundle` (l'audit complessivo).
Aggiungerlo alla matrice di GitHub Actions insieme al replay tri-prover:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (necessari per entrambi i gate)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

Modalità di fallimento in CI: se un certificato discorda, l'harness esce con
codice diverso da zero e stampa gli ID dei certificati discordanti insieme a
entrambi i verdetti. Lo schema di indagine per il debug è:

1. Leggere `term` e `claimed_type` del certificato dal JSON della batteria.
2. Eseguire passo-passo entrambe le implementazioni (il checker nativo
   tramite `cargo test -p verum_proof` e `cargo test -p verum_kernel canonical_battery -- --nocapture`;
   Lean tramite `lake env lean` su `ReferenceChecker.lean`).
3. Il kernel che produce il verdetto *errato* secondo le regole di
   tipizzazione in `crates/verum_kernel/src/proof_tree.rs` e
   `crates/verum_proof/src/proof_checker.rs` è quello che contiene il bug.

## 8. Manutenzione {#8-maintenance}

Quando si **aggiunge un nuovo certificato** alla batteria:

1. Aggiungere una voce `CanonicalCert::accept(...)` o `CanonicalCert::reject(...)`
   a `canonical_battery()` in
   `crates/verum_kernel/src/canonical_battery.rs`. Usare un ID stabile in
   kebab-case per futuri riferimenti di regressione; `load_differential_battery()`
   in `crates/verum_cli/src/commands/audit.rs` proietta direttamente da
   questa unica fonte di verità.
2. Eseguire `verum audit --differential-lean-checker` e
   `verum audit --differential-kernel`. La batteria aggiornata deve
   raggiungere la concordanza unanime prima del merge.

Quando si **rileva una discordanza tra kernel** (cioè il gate è fallito):

1. Aggiungere un certificato di regressione minimo che fallisce in `canonical_battery()`.
2. Correggere i kernel difettosi e documentare la classe di difetto nei
   commenti della batteria canonica e nei test unitari del kernel.
3. Confermare che il certificato passi alla concordanza unanime tra tutti i
   checker.

## 9. Riferimenti incrociati {#9-cross-references}

- L'ambito e le assunzioni degli schemi di regole generati sono descritti in [Verifica con prover esterni](./external-prover-verification.md).
- [Kernel fidato](./trusted-kernel.md) — la TCB su cui questo gate fornisce
  un livello differenziale di seconda verifica.
- [Superficie CLI di `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabella completa dei flag di audit.
