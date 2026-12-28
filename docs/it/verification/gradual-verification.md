---
sidebar_position: 1
title: Verifica graduale
description: "Documentazione di Verum: Verifica graduale."
locale: "it"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/it/docs/verification/gradual-verification"
---

# Verifica graduale {#gradual-verification}

> Un singolo programma abbraccia l'intero spettro della verifica — controlli
> a runtime per i prototipi, analisi statica per il codice ordinario, prove
> formali per gli invarianti critici, prove certificate e controvalidate per il
> kernel.

La verifica in Verum è **semantica, non legata a un backend specifico**. Scegli
quanto vuoi dimostrare (l'*intento*); il compilatore sceglie la tecnica
(l'*implementazione*). Ciò consente al risolutore interno di migliorare senza
modificare il codice utente e permette a un singolo progetto di combinare
strategie diverse file per file.

## Avvio rapido {#quick-start}

Combina `@verify(static)` per gli helper ordinari con `@verify(formal)`
dove una funzione deve dimostrare una postcondizione
(`ensures result >= 0`) tramite SMT:

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## Scegliere una strategia iniziale {#choosing-a-starting-strategy}

La maggior parte dei progetti sale quattro gradini della scala man mano che il codice matura:

| Fase | Attributo | Che cosa ottieni | Uso tipico |
|---|---|---|---|
| 1. Prototipo | `@verify(runtime)` | Controlli dinamici delle asserzioni, zero overhead SMT in compilazione | Script esplorativi e branch sperimentali |
| 2. Codice ordinario | `@verify(static)` | Controllo dei tipi, analisi CBGR e controlli strutturali rapidi | Impostazione predefinita per la logica applicativa |
| 3. Invarianti principali | `@verify(formal)` | Prova SMT instradata per capability di `requires`/`ensures` e raffinamenti | Invarianti di dominio, parser, macchine a stati |
| 4. Garanzia critica | `@verify(thorough)` / `reliable` / `certified` | Corsa di portafoglio dei risolutori, concordanza incrociata e certificati riverificati dal kernel | Primitive crittografiche, allocatori, kernel critici per la sicurezza |

## Architettura a due livelli {#two-layer-architecture}

L'intento di verifica in Verum attraversa **due livelli distinti**.
Comprenderli entrambi fa la differenza tra scrivere annotazioni che
semplicemente compilano e scrivere annotazioni che instradano l'obbligo
esattamente dove desideri.

### Livello 1 — gradiente a tempo di compilazione (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

È il selettore a tre vie ad alto livello `Runtime | Static | Proof` che
guida le decisioni della *pipeline*: se invocare il livello SMT, se emettere
controlli di asserzione a runtime, se produrre un certificato di prova.
È definito in `verum_verification::level`.

### Livello 2 — strategia operativa (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

È l'enum a tredici strategie per singolo obbligo
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`
che guida le decisioni *del risolutore e della verifica*: quale backend usare,
quanto essere aggressivi con il timeout, se lanciare un portafoglio in
competizione, se richiedere la controvalidazione, se imporre la coerenza
operativa oppure se trattare l'obiettivo come sintesi.
È definito in `verum_smt::verify_strategy`; gli helper dello switcher
consapevoli della strategia risiedono in
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`.

Ogni attributo `@verify(strategy)` che scrivi viene proiettato su *entrambi* i
livelli: il gradiente grossolano controlla la pipeline, la strategia fine
controlla il risolutore.

## Le tredici strategie {#the-thirteen-strategies}

La produzione grammaticale `verify_strategy` (vedi
[Riferimento alla grammatica — Funzioni](../reference/grammar-ebnf.md#2-5-functions))
ammette tredici parole chiave canoniche, che coprono le nove strategie principali,
tre strategie di *coerenza* e una strategia *a complessità tipizzata*. Ciascuna ha
un comportamento operativo **distinto** (senza alcun collasso di alias di `proof`
in `formal` o di `reliable` in `thorough`):

| Strategia           | Ordinale ν     | Gradiente | Cosa fa | Quando usarla |
|---------------------|:--------------:|-----------|---------|---------------|
| `runtime`           | 0              | Runtime   | solo controllo di asserzione a runtime; nessun SMT | prototipazione, build di sviluppo |
| `static`            | 1              | Static    | verifica statica a livello di tipo; nessuna chiamata al risolutore sul percorso rapido | il percorso rapido predefinito |
| `fast`              | 2              | Proof     | router delle capability con timeout 0.3×; gli esiti `unknown` non bloccano | sviluppo iterativo |
| `complexity_typed`  | 3              | Proof     | verifica in aritmetica limitata (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); tempo polinomiale; budget CI ≤ 30 s | protocolli crittografici, real-time, embedded |
| `formal`            | ω              | Proof     | verifica SMT completa, il router delle capability sceglie il backend | valore predefinito consigliato in produzione |
| `proof`             | ω + 1          | Proof     | blocco di tattiche fornito dall'utente; il kernel riesegue la verifica. Domina SMT e ammette l'induzione. | teoremi, lemmi fondazionali |
| `thorough`          | ω · 2          | Proof     | corsa di portafoglio con timeout 2× — vince il primo successo; `decreases` / `invariant` / `frame` obbligatori | obblighi difficili |
| `reliable`          | ω · 2 + 1      | Proof     | `thorough` + due adattatori di risolutore devono entrambi restituire UNSAT; qualsiasi disaccordo → UNKNOWN | codice critico, audit di sicurezza |
| `certified`         | ω · 2 + 2      | Proof     | `reliable` + controvalidazione e controlli di formazione nel kernel (i certificati nativi usano `.vproof` / `verum-native/1`) | codice critico per la sicurezza, audit controvalidati |
| `coherent_static`   | ω · 2 + 3      | Proof     | cert-α + asserzione simbolica ε; polinomiale in `\|P\|·\|φ\|`; CI ≤ 60 s | coerenza debole; ripiego in produzione |
| `coherent_runtime`  | ω · 2 + 4      | Proof     | cert-α + monitor ε a runtime; limitato alla traccia; CI ≤ 5 min | coerenza ibrida; monitoraggio a runtime |
| `coherent`          | ω · 2 + 5      | Proof     | controllo bidirezionale α/ε tramite ponte 108.T; esponenziale singolo; CI ≤ 30 min | codice critico per la sicurezza che richiede piena coerenza operativa |
| `synthesize`        | ≤ ω · 3 + 1    | Proof     | tratta l'obiettivo come problema di sintesi; il router delle capability instrada verso un adattatore capace di sintesi (basato su SyGuS) | sintesi di programmi, riempimento di buchi, generazione di invarianti |

**Monotonicità stretta.** Gli ordinali ν sono fissati in modo da rendere la
scala strettamente monotona:

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Tripletta di coerenza.** La famiglia `coherent_*` realizza il Teorema
18.T1 (coerenza operativa): per un programma `P` con proprietà `φ`,
la strategia stretta `coherent` verifica SIA il certificato statico α
SIA il monitor a runtime ε per il duale `T_108(φ)` e rifiuta il verdetto
se e solo se uno dei due lati fallisce oppure sono in disaccordo. Le varianti
polinomiale e limitata alla traccia offrono ripieghi pratici. Vedi
[Coerenza operativa](./coherence.md) per i tipi portanti della stdlib e la
semantica.

**Strategia `complexity_typed`.** Instrada l'obiettivo attraverso lo strato
dell'aritmetica limitata (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0 secondo
`core.math.frameworks.bounded_arithmetic`). La verifica avviene in
*tempo polinomiale* in base alla classe di complessità del sistema, e il
risultato weak-AFN-T (Teorema 137.T) garantisce che nessuna L_Abs può essere
realizzata nello strato debole — la verifica in aritmetica limitata è
strettamente più debole della verifica in aritmetica completa, ma con un budget
prestazionale trattabile.

L'invariante ν di Diakrisis vive al livello degli ordinali numerabili;
l'enum `verum_smt::verify_strategy::NuOrdinal` di Verum codifica esattamente i
tredici strati affinché un controllo CI possa asserire ranghi distinti per
ciascuna strategia. Vedi la
[pagina sulle coordinate MSFS](msfs-coord.md#2-the-ordinal-type) per la
codifica completa in forma normale di Cantor usata per le coordinate a livello di teorema.

**Ortogonalità di `synthesize`.** `synthesize` è *modalmente ortogonale*
alla scala lineare: restituisce una coppia `(GoalShape, WitnessShape)`
anziché un verdetto Bool, per cui il suo ν è un **limite superiore**,
non un valore fisso. Una sintesi riuscita collassa al ν della strategia del
testimone (secondo MSFS Thm 4.4).

`proof` è ciò che `verum verify` seleziona quando non viene passato `--mode`;
`@verify` senza argomento utilizza per impostazione predefinita `formal` (scarico SMT completo).

### Dove risiede l'instradamento {#where-the-dispatch-lives}

Quando il compilatore incontra `@verify(thorough)` su una funzione, la catena è:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   (invocato da `verum_verification::ladder_dispatch::dispatch_via_smt_solver`
   quando vengono fornite `ast_assertions` strutturate; le fasi di verifica di
   produzione del compilatore non costruiscono ancora direttamente
   `SmtBackendSwitcher`) passa temporaneamente a `BackendChoice::Portfolio`,
   esegue in parallelo ogni backend capace, accetta il primo successo e
   ripristina il backend del chiamante.

`certified` abbina inoltre l'esecuzione in portafoglio a
`verum_smt::portfolio_executor::solve_cross_validate`, che esegue due tecniche
di verifica ortogonali e solleva un errore bloccante se risultano in disaccordo
— intercettando bug del risolutore o disallineamenti di codifica anziché
incorporarli in un teorema accettato.

### Mappatura a livello di progetto {#project-level-mapping}

Per la configurazione corrispondente a livello di progetto e le sovrascritture
per singolo modulo, vedi lo schema `[verify]` / `[verify.modules."..."]` di seguito.

## Richiedere una strategia {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

Le corrispondenti invocazioni da CLI (incluse le modalità del driver CLI
`compare`, `cubical` e `dependent`):

```bash
verum verify --mode runtime      # solo asserzioni a runtime
verum verify --mode proof        # SMT completo (predefinito)
verum verify --mode thorough     # corsa di portafoglio + terminazione/invarianti obbligatori
verum verify --mode certified    # certificati controvalidati + riverificati dal kernel
verum verify --mode compare      # runtime + prova affiancati
verum verify --mode cubical      # prova focalizzata sulle tattiche cubiche
verum verify --mode dependent    # prova focalizzata sui tipi dipendenti
```

A livello di progetto, imposta i valori predefiniti nella sezione `[verify]` di `verum.toml`
(nota: le sovrascritture per modulo `[verify.modules."..."]` vengono analizzate dallo schema del manifest come chiavi predisposte per il futuro e non sono ancora collegate all'instradamento della verifica):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # scrive .verum/state/smt-stats.json
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

Si applicano moltiplicatori di timeout specifici per strategia: `fast 0.3×`,
`thorough 2×`, `certified 3×`, `synthesize 5×`.

## Cosa fa effettivamente ogni strategia {#what-each-strategy-actually-does}

### `runtime` {#runtime}

I raffinamenti diventano chiamate ad `assert`. Le clausole `ensures` diventano
controlli post-ritorno. Un fallimento manda in panico il task corrente. Utile
per l'iterazione rapida.

### `static` {#static}

- **Flusso di dati**: restringe i tipi tramite il flusso di controllo. `if x > 0 { ... }`
  rafforza `x` all'interno del ramo.
- **CBGR**: elisione dei controlli generazionali, analisi di escape, promozione
  del livello di riferimento (documentati in
  **[interni CBGR](/it/docs/architecture/cbgr-internals#compile-time-analysis-suite)**).
- **Tipizzazione con raffinamento**: predicati verificati tramite regole di
  sottotipizzazione; nessuna chiamata al risolutore sul percorso rapido.

### `formal` {#formal}

Quando un raffinamento o un contratto non può essere scaricato sintatticamente,
il compilatore lo traduce in SMT-LIB e lo instrada attraverso il
**router delle capability** (vedi **[Instradamento SMT](/it/docs/verification/smt-routing)**).
Il router sceglie un adattatore in base al mix di teorie dell'obbligo.

I risultati vengono memorizzati in cache con chiave data dall'impronta SMT-LIB:
una prova rimane valida finché la funzione o le sue dipendenze non cambiano.
Il tempo di compilazione scala linearmente con il numero di *nuovi* obblighi.

### `proof` {#proof}

Usa un blocco di tattiche esplicito `proof { … }` / `proof by …` fornito
dall'utente e verificato dal kernel delle prove, che supporta l'induzione e
passi strutturati oltre al semplice scarico automatico tramite SMT.

### `fast` {#fast}

Come `formal`, ma il timeout del risolutore è ridotto al 30 % del valore base e
le strategie non banali (portafoglio, estrazione della prova) vengono saltate.
Gli obiettivi che richiedono più di qualche centinaio di millisecondi vengono
restituiti come «unknown» anziché bloccare la build.

### `thorough` {#thorough}

Mette in gara in parallelo le strategie disponibili — SMT diretto, SMT con
suggerimenti per i quantificatori, ricerca della prova, chiusura per
congruenza — e accetta il primo successo, imponendo al contempo specifiche
obbligatorie `decreases`, `invariant` e `frame`. Il timeout è pari a 2× il
valore base.

### `reliable` {#reliable}

Esegue `thorough` e richiede che adattatori di risolutore indipendenti
concordino su `unsat`. Qualsiasi disaccordo tra backend diventa `unknown`
anziché accettare silenziosamente una delle due parti.

### `certified` {#certified}

Esegue `reliable` con controvalidazione tramite una tecnica di verifica
ortogonale (`solve_cross_validate`) e controlli di formazione nel kernel. Un
disaccordo tra le due pipeline costituisce un errore di build bloccante. I
termini di prova nativi chiusi vengono verificati tramite `verum check-proof`
(`.vproof`) e il verificatore portabile `verum-native/1`. Nota che
`verum export` supporta `typed-ir` e `owl2-fs` e rifiuta i formati di
assistenti alla dimostrazione esterni (Lean, Coq, Agda, Dedukti, Metamath) con
codice d'uscita `106` prima di scrivere qualsiasi output — vedi
[Esportazione delle prove](./proof-export.md).

### `synthesize` {#synthesize}

Tratta l'obiettivo come un *problema di sintesi*: data una specifica, genera un
termine (corpo di funzione, testimone, tattica) che la soddisfi. Utile per
completare gli obblighi di prova o generare uno scheletro di codice conforme a un
contratto.

## Obblighi di prova {#proof-obligations}

Quando il compilatore non riesce a scaricare sintatticamente un obbligo, produce
un obbligo simile al seguente:

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

L'obbligo viene instradato attraverso il router delle capability e passato a un
singolo adattatore, all'esecutore di portafoglio oppure al valutatore delle
tattiche in base alla strategia selezionata.

## Telemetria e statistiche {#telemetry-and-stats}

La telemetria è disattivabile tramite `[verify] enable_telemetry`. Dopo una
build che abbia toccato una qualsiasi verifica:

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # leggibile dalle macchine
$ verum smt-stats --reset       # azzera dopo la stampa
```

Le statistiche persistono in `.verum/state/smt-stats.json` quando
`[verify] persist_stats = true` (il valore predefinito).

## Assiomi di framework — rendere visibili i confini di fiducia {#framework-axioms-making-trusted-boundaries-visible}

Non tutti i teoremi possono — o devono — essere ridimostrati dai principi primi.
Alcuni risultati provengono dal resto della matematica: l'Higher Topos Theory di
Lurie, la Coesione Differenziale di Schreiber, il teorema di ricostruzione di
Connes, la classificazione di Petz delle metriche quantistiche monotone, le
forme normali delle catastrofi di Arnold–Mather, la coerenza delle tricategorie
di Baez–Dolan e così via. Verum consente di *postulare* questi risultati come
assiomi mantenendo il confine assolutamente esplicito.

### Dichiarare un assioma di framework {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` è un attributo tipizzato.
L'identificatore è un breve nome di framework leggibile dalle macchine (per
convenzione corrispondente a un file sotto `core/math/frameworks/<name>.vr`);
la citazione è un riferimento in formato libero leggibile dall'uomo allo
specifico risultato postulato.

### Enumerare il confine di fiducia {#enumerating-the-trusted-boundary}

Prima di accettare un corpus di prove, ogni revisore esterno vuole vedere
l'insieme esatto dei risultati fidati su cui poggia. Verum emette tale insieme
su richiesta:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

Gli attributi `@framework(...)` malformati (forma degli argomenti errata)
fanno terminare il comando con codice d'uscita diverso da zero, così la CI
impone il gate "nessun assioma nascosto".

### Tag dei teoremi stratificati {#stratified-theorem-tags}

Per i corpus che distinguono teoremi rigorosi, condizionati al framework e
stratificati (la formalizzazione di Unitary Holonomic Monism è il caso
canonico), la convenzione è indicare la motivazione di ciascun assioma sulla
riga `@framework` e usare l'output di `verum audit --framework-axioms` come
traccia di audit canonica: la base fidata di ogni teorema è a un semplice
`grep` di distanza.

## Il kernel fidato — `verum_kernel` {#the-trusted-kernel-verumkernel}

Tutto l'apparato dimostrativo visto sopra (elaborazione in `verum_types`,
tattiche in `verum_verification`, instradamento SMT in `verum_smt`, NbE cubico,
registro degli assiomi di framework) produce termini di prova in un **calcolo
tipizzato esplicito**. Un crate separato — `verum_kernel`, mantenuto entro un
budget di revisione adatto a un singolo revisore in una singola sessione — è
l'**unico verificatore fidato**. Se il kernel accetta un termine, il teorema è
considerato dimostrato; se lo rifiuta, nessun passo a valle può recuperarlo.

Il kernel espone tre punti di ingresso:

| Punto di ingresso   | Ruolo |
|---------------------|-------|
| `infer`             | Dati un `CoreTerm` e un registro di assiomi, restituisce il tipo inferito del termine oppure un `KernelError` tipizzato. |
| `verify_full`       | Dati un `CoreTerm` e un tipo *atteso*, conferma che `infer` concorda con il tipo atteso. |
| `replay_smt_cert`   | Valida un involucro `SmtCertificate` (versione dello schema, backend noto, traccia non vuota, tag della regola, hash dell'obbligo) e poi restituisce `Err(KernelError.UnsupportedSmtCertificate)` perché le tracce opache del risolutore non vengono ricostruite né ritenute fidate in modo indipendente nel kernel. (`replay_smt_cert_with_obligation` verifica inoltre l'hash atteso dell'obbligo prima di chiamare `replay_smt_cert`.) |

Ciascuno riceve il contesto di tipizzazione e il registro degli assiomi come
input di sola lettura.

Da questo confine discendono direttamente due proprietà:

1. **I certificati SMT non sono ritenuti fidati dal kernel.** Poiché
   `replay_smt_cert` rifiuta incondizionatamente le tracce opache del
   risolutore con `Err(KernelError.UnsupportedSmtCertificate)` dopo i controlli
   sull'involucro, un risultato SMT non può essere trasformato silenziosamente
   in un termine di prova verificato dal kernel. Gli obblighi scaricati
   unicamente tramite SMT (`fast`, `formal`, `thorough`, `reliable` e controlli
   `certified` supportati da SMT) mantengono la fiducia nel risolutore SMT e
   nella pipeline di traduzione; l'ammissione indipendente nel kernel richiede
   un termine di prova nativo chiuso (`.vproof` / `verum-native/1`) verificato
   tramite `infer` e `verify_full`.

2. **Le tattiche sono fuori dalla TCB.** Ogni tattica che costruisce un
   `CoreTerm` sottopone tale termine al kernel per il type checking. Una
   tattica difettosa può rifiutarsi di costruire un termine o costruire un
   termine mal tipizzato, ma non può mai persuadere `verum_kernel` ad
   accettare una derivazione mal tipizzata.

Per la verifica dei termini di prova nativi, la base di calcolo fidata
esplicita è quindi:

- il compilatore host e le sue dipendenze collegate (inevitabile),
- il ciclo `verum_kernel::{check, infer, verify_full}` e le sue subroutine
  (`substitute`, `structural_eq`, regole di universo), e
- gli assiomi registrati tramite `AxiomRegistry::register` (ciascuno porta la
  propria attribuzione `FrameworkId`).

Per gli obblighi scaricati tramite SMT anziché con un `CoreTerm` nativo, il
backend del risolutore SMT e il passo di traduzione `verum_smt::translate`
fanno parte del confine di fiducia per tali obblighi. Vedi
[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel) per la
contabilità completa del confine di fiducia.

## Salire lungo la scala {#moving-up-the-ladder}

Non esiste un passaggio tutto-in-una-volta: le funzioni avanzano in modo
indipendente:

1. Scrivi con `@verify(runtime)`.
2. Annota gli invarianti; il compilatore segnala ciò che ha dimostrato con
   `@verify(static)`.
3. Inserisci `ensures` / tipi di raffinamento per gli invarianti che ti
   interessano e aggiungi `@verify(formal)`.
4. Per gli invarianti difficili da dimostrare, passa a `@verify(thorough)` o
   `@verify(reliable)`.
5. Per lo 0,01 % critico, usa `@verify(certified)` per una verifica
   controvalidata, riverifica i termini di prova nativi chiusi con
   `verum check-proof` e sottoponi ad audit le assunzioni con `verum audit`.

## La superficie stdlib `core.verify` {#the-core-verify-stdlib-surface}

Il codice di libreria che deve ragionare sulla propria postura di verifica
utilizza il riflesso rivolto all'utente dei tipi di policy interni esposti
sotto `core.verify`:

| Modulo                      | Superficie                                                                                |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | Strategie [`VerificationLevel`](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + instradamento della policy `evaluate_attempt` |
| `core.verify.certificate`   | `CertificateSummary` (vista di sola lettura dei campi dell'involucro `verum_kernel::SmtCertificate`) + `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | Protocollo `CoherenceCert`, `CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`, `RoundTripWitness`, `IdentityCoherenceCert` e `verify_alpha_epsilon_correspondence` (vedi [Coerenza operativa](./coherence.md)) |

I moduli di verifica meta-teorica sotto `core.verify`
(`kernel_soundness`, `kernel_v0`, `kernel_self_soundness`,
`codegen_soundness`, `separation_soundness`) vengono montati tramite percorso
qualificato anziché essere riesportati sotto l'ombrello `core.verify.*`.

I chiamanti che desiderano la stessa semantica «dimostra o ripiega» imposta dal
compilatore passano attraverso `evaluate_attempt(level, attempt) -> outcome`. La
tabella degli esiti:

| Livello | `Proven`           | `Failed(r)`                | `Unattempted`                |
|---------|--------------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`         | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)`   | `FallbackWithWarning(…)`     |
| Tutte le altre strategie, incluse `Fast` e le modalità coerenti | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

L'API sorgente e il compilatore usano questa policy per ogni strategia.
`allows_runtime_fallback` è vero solo per `Runtime` e `Static`; il solo rango
ordinale non determina il ripiego. `Failed(r)` conserva la propria motivazione,
mentre `Unattempted` produce una diagnostica di tentativo mancante. Chiamare
`evaluate_attempt` mappa un risultato fornito in un esito; non esegue il
risolutore né stabilisce una prova.

La costruzione dei certificati reali rimane sul lato del kernel;
`CertificateSummary` è una vista di sola ispezione, così il codice utente non
può falsificare i byte della traccia. L'involucro porta un campo
`schema_version` e una lista chiave-valore `metadata` in formato libero per il
contesto diagnostico; `validate_schema` rifiuta qualsiasi certificato la cui
versione superi l'attuale `CERTIFICATE_SCHEMA_VERSION` del kernel.

## Vedi anche {#see-also}

- **[Riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)**
  — rendere disponibili al risolutore i predicati riflessi.
- **[Instradamento SMT](/it/docs/verification/smt-routing)** — come il router
  delle capability sceglie tra i backend SMT disponibili.
- **[Contratti](/it/docs/verification/contracts)** — `requires`,
  `ensures`, `invariant`.
- **[Prove](/it/docs/verification/proofs)** — il DSL delle tattiche.
- **[Cubico & HoTT](/it/docs/verification/cubical-hott)** — ragionamento
  equazionale superiore.
- **[Riferimento → verum.toml](/it/docs/reference/verum-toml#verify-formal-verification)**
  — schema completo di `[verify]`.
- **[Architettura → pipeline di verifica](/it/docs/architecture/verification-pipeline)**
  — i dettagli interni lato risolutore.
- **[Architettura → kernel fidato](/it/docs/architecture/verification-pipeline#trusted-kernel)**
  — i percorsi di verifica nominale e portabile, i rispettivi confini di
  fiducia e gli attuali limiti di copertura.
