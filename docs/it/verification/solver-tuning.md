---
sidebar_position: 31
title: "Ottimizzazione del solver"
description: "Riferimento completo per la configurazione del motore di verifica formale di Verum — budget indipendenti dal solver, strategie, profili, override per modulo, parametri dei sottosistemi e ricette operative."
locale: "it"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/it/docs/verification/solver-tuning"
---

# Ottimizzazione del solver {#solver-tuning}

Questa pagina è il **manuale operativo** per il motore di verifica
indipendente dal solver di Verum: budget, strategie, profili,
override per modulo e parametri di ottimizzazione dei sottosistemi
per eliminazione dei quantificatori, interpolazione, verifica
statica, logica di separazione, unsat core, portfolio paralleli
e caching dei risultati.

Se vuoi soltanto aumentare il budget di una singola funzione, usa
`@verify(thorough)` e interrompi qui la lettura. Se invece devi
limitare la memoria in CI, mettere a punto l'eliminazione dei
quantificatori o l'interpolazione, oppure effettuare il debug di una
prova bloccata, questa è la pagina da salvare nei preferiti.

Le implementazioni sottostanti del solver sono dettagli interni del
compilatore; i manifest pubblici e i flag CLI espongono controlli a
livello di strategia e di sottosistema anziché tabelle di backend
specifiche di un singolo fornitore.

## Ricette rapide — dal sintomo alla manopola {#symptom-to-knob}

| Sintomo | Prima manopola da regolare | Dove |
|---|---|---|
| Una singola funzione complessa va in timeout | `@verify(thorough)` (timeout 2× + gara portfolio) | Attributo di funzione |
| Ispezionare le query generate dal solver o i tempi per clausola | `verum verify --dump-smt <DIR>` / `--profile-obligation` | Flag CLI |
| La build CI impiega troppo tempo nella verifica | `--timeout <SECS>` o `[verify] total_budget` | CLI / `verum.toml` |
| Cicli di quantificatori / `forall` che restituiscono `Unknown` | Regolare i limiti di eliminazione quantificatori / MBQI / E-matching | `[verify.solver.qe]` |
| Dimostrazione di livello audit che richiede controllo incrociato | `@verify(certified)` o `verum verify --mode certified` | Attributo / CLI |
| Iterazione rapida durante la prototipazione | `@verify(runtime)` o `verum verify --mode runtime` | Attributo / CLI |

---

## Avvio rapido {#quick-start}

Mantieni gli obiettivi di prova nell'aritmetica lineare sugli interi decidibile (`QF_LIA`) affinché il risolutore SMT li scarichi in millisecondi entro il budget predefinito del solver:

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## Come leggere questa pagina {#how-to-read-this-page}

Ogni sottosezione tratta **una struct di configurazione** nello
stack di verifica. Per ciascuna vengono indicati:

- **Proprietario** — quale sottosistema possiede la struct.
- **Dove si imposta** — sezione del manifest, flag CLI o attributo
  `@verify`.
- **Predefinito** — il valore ottenuto da `Default::default()`.
- **Effetto** — cosa comporta concretamente modificare il valore.
- **Ambito di collegamento** — quale ambito di parametri
  dell'adattatore del solver (globale, Config o Solver) viene raggiunto
  dal campo; vedi [disciplina degli ambiti](#parameter-scope-discipline)
  per capire perché è importante.

Ogni campo elencato controlla la corrispondente invocazione del solver.

:::info{title="Configurazione nel manifest"}
`[verify.solver]` e le sue sotto-tabelle vengono deserializzate con
`deny_unknown_fields`: una chiave o una tabella scritta in modo
errato fa fallire il parsing indicando l'elemento non valido. Una
tabella parziale è perfettamente valida: ogni campo ha un valore
predefinito, quindi impostare una chiave lascia inalterate le chiavi
sorelle e le altre tabelle.

I nomi delle sotto-tabelle seguono il sottosistema di verifica:
`[verify.solver.qe]`, `[verify.solver.interpolation]`,
`[verify.solver.static]`, `[verify.solver.bisimulation]`,
`[verify.solver.sep_logic]`, `[verify.solver.unsat_core]`,
`[verify.solver.optimizer]`, `[verify.solver.parallel]` e
`[verify.solver.cache]`.

I budget di verifica di primo livello (`solver_timeout_ms`,
`default_strategy`, `total_budget`, `slow_threshold`), i profili
con nome `[verify.profiles.<name>]` e gli override
`[verify.modules."<path>"]` risiedono direttamente sotto `[verify]`.
Due struct interne presenti in questa pagina — `RefinementConfig` e
`SubsumptionConfig` — ereditano i propri budget da `[verify]` anziché
esporre tabelle dedicate nel manifest.
:::

---

## Tre livelli di configurazione {#three-layers-of-tuning}

Quando configuri il solver, il valore attraversa tre livelli
annidati:

```
verum.toml [verify.*]            ← politica persistente di progetto
   ↓
Flag CLI (--solver, --timeout)   ← override per singola invocazione
   ↓
Attributo @verify(strategy)      ← override per singola funzione
```

Vince il livello **più specifico**. L'ordine di precedenza pianificato
(dal più alto al più basso; nota che `[verify.modules."<path>"]` e
`fail_on_divergence` sono attualmente analizzati come chiavi future del
manifest e non sono ancora collegati al dispatch della verifica):

1. Flag CLI (`verum verify --timeout 60`, in secondi interi)
2. Profilo del manifest attivo (`[verify.profiles.<name>]` quando si
   usa `--verify-profile <name>`)
3. Override per modulo nel manifest (`[verify.modules."<path>"]`)
4. `[verify]` / `[verify.solver]` di primo livello
5. Attributo `@verify(strategy)` sulla funzione
6. Valore predefinito integrato

All'interno del livello 4 (manifest), le struct seguenti rappresentano
lo schema autorevole.

---

## Budget di verifica, profili e override di modulo {#verification-budgets-profiles-and-module-overrides}

La maggior parte dei progetti necessita soltanto delle impostazioni
di primo livello `[verify]`, dei profili con nome selezionati tramite
`verum verify --verify-profile <name>` e degli override per modulo:

```toml
[verify]
default_strategy      = "formal"     # predefinito di @verify (la CLI `verum verify` usa `--mode proof` come predefinito)
solver_timeout_ms     = 10_000       # budget base; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # chiave futura del manifest

[verify.modules."crypto.signing"]    # chiave futura per override per modulo
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — sottotipizzazione dei tipi di raffinamento {#refinementconfig-refinement-type-subtyping}

**Proprietario**: `verum_types::refinement::RefinementChecker`.

**Dove si imposta**: `[verify]` di primo livello (`solver_timeout_ms`)
e override per modulo (`[verify.modules."<path>"]`).

**Quando si usa**: ogni volta che il type checker dimostra una
sottotipizzazione di raffinamento `T{φ1} <: T{φ2}`, cioè ovunque
compaiano tipi di raffinamento, inclusi argomenti di funzione, tipi
di ritorno e binding `let`.

| Campo | Predefinito | Effetto |
|-------|------------:|---------|
| `enable_smt` | `true` | Quando `false`, ricade sulla sola sussunzione sintattica — veloce ma conservativa (rifiuta programmi validi che richiedono risoluzione formale). |
| `timeout_ms` | `100` | Budget di verifica per singola query. La specifica richiede 10–500 ms per i controlli di raffinamento; valori fuori da questo intervallo generano un avviso al momento del type checking. |
| `enable_cache` | `true` | Memorizza le condizioni di verifica tramite la loro impronta SHA-256. Disabilitarla aggiunge ~30% al tempo totale di verifica. |
| `max_cache_size` | `10 000` | Limite LRU. Ogni voce occupa ~512 B, quindi 10 mila voci ≈ 5 MB. |

**Ricetta — feedback rapido nell'IDE**:

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # cache più ampia = maggior riutilizzo
```

**Ricetta — CI rigorosa**:

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # generoso; in CI conta la correttezza, non la latenza
```

---

## QEConfig — eliminazione dei quantificatori {#qeconfig-quantifier-elimination}

**Proprietario**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**Usato da**: sintesi degli invarianti, calcolo della precondizione
più debole, proiezione di raffinamento.

| Campo | Predefinito | Effetto |
|-------|------------:|---------|
| `timeout_ms` | `5 000` | Budget del solver per chiamata QE. |
| `max_iterations` | `10` | Riservato per l'eliminazione iterativa dei quantificatori (attualmente inutilizzato). |
| `use_qe_lite` | `true` | Prova prima la tattica `qe-light` del solver — veloce per l'aritmetica lineare. |
| `use_qe_sat` | `true` | Pre-elabora con SAT le formule ricche di operatori booleani prima di QE. |
| `use_model_projection` | `true` | Proiezione basata su modello per i casi non lineari. |
| `use_skolemization` | `true` | Ripiego tramite funzioni di Skolem quando QE-lite e la proiezione falliscono. |
| `simplify_level` | `2` | Vedi la tabella della catena sotto. |

`simplify_level` corrisponde a catene crescenti di tattiche del solver:

| Livello | Catena |
|---------|--------|
| `0` | `skip` (identità — nessuna riscrittura) |
| `1` | `simplify` |
| `2` (predefinito) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Livelli più alti producono invarianti più compatti e leggibili ma
richiedono più tempo. `0` è utile quando vuoi passare il risultato di
QE direttamente a un riscrittore a valle dotato di un proprio
semplificatore.

---

## InterpolationConfig — interpolazione di Craig {#interpolationconfig-craig-interpolation}

**Proprietario**: `verum_smt::interpolation::InterpolationEngine`.

**Usato da**: verifica composizionale (suddividere un obiettivo
complesso in A ⇒ I, I ∧ B ⇒ ⊥), sintesi di invarianti induttivi
(usare l'interpolante come invariante candidato).

| Campo | Predefinito | Effetto |
|-------|-------------|---------|
| `algorithm` | `MBI` | Scegli tra: `McMillan` (basato su prova, più forte), `Pudlak` (duale, più debole), `Dual` (combina), `Symmetric` (evita il bias McMillan/Pudlak), `MBI` (basato su modello, nativo del solver), `PingPong` / `Pogo` (specializzati). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Esegue `simplify` sul risultato prima di restituirlo. |
| `timeout_ms` | `Some(5 000)` | Budget del solver per interpolazione; `None` = illimitato (solo per esecuzioni offline). |
| `proof_based` | `false` | Riservato per il fallback basato su prova. |
| `model_based` | `true` | Riservato come suggerimento per il fallback MBI. |
| `quantifier_elimination` | `true` | Quando `false`, `project_onto_shared` di MBI salta QE e restituisce la formula originale. La correttezza di McMillan (`A ⇒ I`) è preservata; la metà `I ∧ B ⇒ ⊥` degrada. |
| `max_projection_vars` | `100` | Rifiuta la proiezione MBI quando l'insieme di eliminazione è più grande — esponenziale in alcune teorie. |

**Ricetta — heap di grandi dimensioni**:

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~30% riduzione nell'encoder
max_projection_vars  = 50         # interrompi prima in caso di esplosione
```

---

## StaticVerificationConfig — limiti / sicurezza {#staticverificationconfig-bounds-safety}

**Proprietario**: `verum_smt::static_verification::StaticVerifier`.

**Usato da**: eliminazione a tempo di compilazione dei controlli a
runtime (controllata internamente tramite `CompilerOptions` /
`VerificationPhaseConfig.enable_bounds_elimination`).

| Campo | Predefinito | Effetto |
|-------|------------:|---------|
| `timeout_ms` | `30 000` | Tempo di orologio globale per l'intero passo del verificatore. |
| `constraint_timeout_ms` | `100` | Budget del solver per singolo vincolo — attiva il degrado controllato (il vincolo rimane nel CFG a runtime invece di essere eliminato). |
| `enable_proofs` | `true` | Richiede al solver la generazione delle prove. |
| `enable_unsat_cores` | `true` | Estrae unsat core minimali per la diagnostica. |
| `minimize_cores` | `true` | Itera per trovare un core *minimale* (più costoso). |
| `enable_caching` | `true` | Consultazioni della cache delle prove tra esecuzioni. |
| `max_cache_size` | `10 000` | Limite LRU sulla cache delle prove. |
| `enable_parallel` | `false` | Riservato — i contesti attuali dell'adattatore del solver non sono Send/Sync. |
| `num_workers` | `cpus().max(4)` | Riservato. Con soglia minima 4, quindi una macchina a 2 core registra comunque 4. |
| `auto_tactics` | `true` | Usa la selezione automatica delle tattiche del solver quando costruisce i solver. |
| `memory_limit_mb` | `Some(4096)` | Limite di memoria a livello di processo — vedi [disciplina degli ambiti dei parametri](#parameter-scope-discipline) per capire perché è globale e non per singolo solver. |

---

## Motore a punto fisso — clausole di Horn e relazioni ricorsive {#fixedpoint-engine-horn-clauses-and-recursive-relations}

L'API di integrazione Rust `verum_smt::fixedpoint::FixedPointEngine`
risolve clausole di Horn vincolate (CHC) e relazioni ricorsive
mediante il solver a punto fisso interno del compilatore. La
registrazione di una relazione ne trasferisce la dichiarazione al
motore e restituisce un handle condiviso. La dichiarazione conserva i
tipi esatti degli argomenti, incluse le ampiezze dei bitvector e i
sort con nome. I fatti preservano i valori letterali; le clausole di
Horn legano universalmente le proprie variabili dichiarate e
mantengono i propri vincoli. `RecursivePredicate.vars`,
`DatalogRule.vars` e `CHC.vars` dichiarano esplicitamente tali
legami; le costanti simboliche non dichiarate vengono rifiutate. Ogni
premessa ricorsiva e ogni guardia partecipa all'implicazione. Le
definizioni ricorsive vengono validate completamente prima
dell'installazione delle loro regole. La sola registrazione di una
relazione non aggiunge alcun fatto. Un ciclo ricorsivo privo di semi
non deriva pertanto nulla nel minimo punto fisso.

Per una query di derivabilità, `Sat` significa che l'atomo interrogato
consegue dalle regole registrate, mentre `Unsat` significa il
contrario. `Unknown` è inconcludente; non deve mai scaricare un
obbligo di prova. Imposta i limiti del motore e delle risorse tramite
parametri di motore indipendenti dal solver passati a `set_params`.
Una risposta del solver non costituisce un certificato di prova
verificato dal kernel.

`validate_solution` controlla un'intera interpretazione proposta
rispetto a ogni regola originale, asserzione di sfondo e proprietà
globale fornita. Ciascuna relazione dispone di parametri simbolici
espliciti e distinti nell'ordine di argomenti registrato. Il suo
corpo deve essere una formula di teoria priva di quantificatori su
tali parametri; riferimenti a predicati ricorsivi, simboli non legati
e definizioni di funzione nascoste vengono rifiutati. Interpretazioni
mancanti o sconosciute e tipi di argomento incompatibili generano
errori. Un'asserzione di sfondo falsa viene verificata come obbligo,
anziché essere assunta per rendere vacua ogni prova.

La validazione utilizza un solver nuovo e accetta soltanto quando ogni
obbligo negato è insoddisfacibile. `validate_solution_with_config`
accetta un `ContextConfig` per questo controllo; un risultato
unknown mantiene il proprio motivo come errore. L'accettazione
stabilisce una sovra-approssimazione induttiva, non il minimo punto
fisso né la correttezza del programma sorgente. Le risposte grezze
delle query vengono esposte separatamente e non vengono convertite in
soluzioni vuote. Un corpo di predicato come `x >= 0` è una proprietà
degli stati di quella relazione, non un invariante globale
incondizionato.

`RecursiveProgramVerifier.verify_recursive_program` verifica un
`RecursiveProgram` esplicito: dichiarazioni di relazioni, regole di
Horn e valori `VerificationCondition` quantificati universalmente.
Ogni condizione lega i propri ingressi, uscite e variabili intermedie,
specifica le ipotesi di relazione raggiungibili e i vincoli di
percorso, ed enuncia l'asserzione richiesta. Tutte le relazioni sono
registrate prima delle regole, consentendo la mutua ricorsione.
Definizioni o condizioni di sicurezza mancanti, relazioni sconosciute,
variabili non legate e tipi incompatibili producono errori; una
relazione intenzionalmente vuota richiede una regola esplicita con
guardia falsa.

Il verificatore abbassa la negazione di ciascuna asserzione a una
nuova relazione di violazione. Restituisce `Verified` solo quando
ogni violazione è irraggiungibile, oppure `Refuted` con l'indice
della condizione fallita e qualsiasi risposta grezza del backend. Un
risultato unknown è un errore, incluso l'esaurimento delle risorse.
Ogni chiamata usa un nuovo motore affinché modelli precedenti e
registrazioni fallite non possano influenzare controlli successivi.
`verify_recursive_program_with_params` accetta parametri del motore a
punto fisso e delle risorse; la chiamata predefinita usa l'algoritmo
CHC SPACER e il timeout di verifica standard.

Si tratta di correttezza parziale del modello fornito. Il chiamante
deve dimostrare che le regole coprono il programma effettivo e che le
condizioni esprimono il contratto inteso. La terminazione è un
controllo separato sul modello esplicito di auto-chiamata e sulla
funzione di ranking; nessuno dei due risultati stabilisce la
corrispondenza con il sorgente né produce un certificato verificato
dal kernel.

Questa è un'API Rust di integrazione del solver, non un'annotazione
sorgente di Verum.

---

## SubsumptionConfig — dettagli interni della sussunzione dei raffinamenti {#subsumptionconfig-refinement-subtyping-internals}

**Proprietario**: `verum_smt::subsumption::SubsumptionChecker`.

| Campo | Predefinito | Effetto |
|-------|------------:|---------|
| `cache_size` | `10 000` | Limite LRU sulla cache dei risultati. |
| Timeout per singola query | `100` ms | Budget di verifica per singola query su `SubsumptionConfig`. **Aggiornato dinamicamente** ogni volta che cambia `RefinementConfig.timeout_ms` o `[verify].solver_timeout_ms`, così il nuovo budget entra in vigore immediatamente. |

Si tratta di una struct interna; normalmente non la configuri
direttamente — `[verify].solver_timeout_ms` e
`RefinementConfig.timeout_ms` si propagano qui.

---

## Funzioni di ranking su transizioni con guardia {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` accetta parametri
simbolici espliciti, un predicato di dominio, argomenti successori
con guardia e un `ContextConfig`. Dimostra che il dominio implica sia
un rango intero non negativo sia il vincolo aggiuntivo del candidato.
Per ogni transizione, il dominio e la guardia di percorso devono
implicare che gli argomenti successori simultanei rimangano nel
dominio e diminuiscano strettamente il rango. Il vincolo aggiuntivo
viene dimostrato, mai assunto per nascondere controesempi.

Solo `Unsat` di ciascun obbligo negato conta come successo. `false`
confuta il rango candidato; non dimostra la non-terminazione. `Unknown`
del solver e modelli malformati restituiscono errori. I parametri
devono essere costanti simboliche distinte e ogni successore deve avere
il sort esatto corrispondente. Le impostazioni delle risorse si
applicano a ciascun obbligo.

`RecursiveProgramVerifier::verify_termination` utilizza lo stesso
checker con i parametri espliciti della funzione e le auto-chiamate
con guardia. Queste sono API di modello Rust; non certificano corpi
sorgente arbitrari, archi ricorsivi omessi, mutua ricorsione, semantica
di overflow intero o replay nel kernel. Gli adattatori sorgente
devono fornire ogni transizione pertinente e tenere conto
dell'esecuzione intermedia.


### Verifica di corpi di ciclo strutturati {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` verifica un predicato di
ingresso esplicito, un invariante, un corpo, una condizione di uscita
e una postcondizione. L'inizializzazione deve seguire dal predicato di
ingresso e dai tipi scalari dichiarati. La preservazione verifica
l'invariante nello stato successore effettivo e la sufficienza in
uscita verifica la postcondizione. `verify_termination_in_domain`
utilizza lo stesso abbassamento del corpo e il verificatore di ranking
condiviso per dimostrare non negatività, chiusura del dominio e
diminuzione stretta. Il chiamante deve inoltre stabilire l'ingresso
nel dominio fornito.

Il corpo supportato è costituito da espressioni `Int` e `Bool`,
assegnamenti sequenziali, binding locali semplici con scope, blocchi e
rami condizionali. Ogni assegnamento legge lo stato precedente. I rami
convergono attraverso espressioni condizionali tipizzate, preservando
entrambi i percorsi senza enumerare combinazioni di percorsi; le code
dei blocchi e i binding oscurati mantengono il loro significato
lessicale. Addizione, sottrazione, moltiplicazione e negazione
eseguite devono rimanere entro i limiti a 64 bit con segno in ogni
passo intermedio. Le condizioni di ramo e di cortocircuito booleano
proteggono questi obblighi di sicurezza. I termini di specifica usano
l'aritmetica intera matematica su stati sorgente limitati.

Nomi sconosciuti, tipi incompatibili ed effetti non supportati
restituiscono errori. Chiamate, mutazioni di riferimenti o aggregati,
cicli annidati, trasferimenti anticipati di controllo, guardie di
pattern, divisione, resto e operazioni bit a bit richiedono una
semantica aggiuntiva e vengono rifiutati. La vecchia API
`verify_loop_invariant` non fornisce alcuna assunzione di ingresso
oltre ai tipi; `verify_termination` non fornisce né una restrizione di
dominio né una condizione di uscita. Nessuna delle due inferisce
assunzioni mancanti dall'invariante o dal rango candidato. Queste API
Rust verificano il frammento AST supportato; non certificano output
arbitrari del compilatore né producono certificati del kernel.


### Condizioni di frame scalari {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` utilizza la stessa
transizione sorgente verificata per dimostrare che ogni variabile di
stato esterna all'elenco `modifies` conserva al ritorno il proprio
valore originale. Verifica l'intero corpo, inclusi blocchi annidati,
rami, variabili locali con scope e sicurezza aritmetica intermedia.
L'API di comodità `verify_frame_condition` assume all'ingresso solo i
tipi dichiarati. I nomi sconosciuti nell'elenco `modifies` generano
errori e consentire la modifica di ogni variabile non aggira la
validazione del corpo. Solo un obbligo dimostrato ha successo;
controesempi e risultati inconcludenti del solver sono errori.

Si tratta di un frame post-stato per il frammento scalare supportato.
Una scrittura temporanea seguita dal ripristino può soddisfarlo. Non è
una garanzia di impronta di scrittura, di aliasing sullo heap o di
interferenza concorrente; chiamate ed effetti sulla memoria
necessitano della propria semantica verificata prima che queste API
possano accettarli.

---

## BisimulationConfig — equivalenza coinduttiva {#bisimulationconfig-coinductive-equivalence}

**Proprietario**: `verum_smt::coinductive::BisimulationChecker`.

**Ambito**: il checker di osservazione a livello di espressione in
Rust. Uno schema di tipo sorgente da solo non può stabilire un massimo
punto fisso né la produttività.

| Campo | Predefinito | Effetto |
|-------|------------:|---------|
| `max_depth` | `100` | Limite rigido allo svolgimento dei distruttori ricorsivi. L'esaurimento restituisce `Unknown`. |
| `timeout_ms` | `30 000` | Budget del solver per singola query. |
| `generate_counterexamples` | `true` | Quando `false`, lascia lo slot del controesempio a `None` per risparmiare lavoro di formattazione — utile quando serve soltanto la risposta booleana. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` verifica osservazioni finite; l'esaurimento è inconcludente. `CoinductiveHypothesis` non può scaricare osservazioni ricorsive irrisolte. `GreatestFixpoint` richiede un modello risolto e restituisce un risultato unknown nell'API basata solo su espressioni. `Hybrid` mantiene queste limitazioni. |

### Coinduzione su un modello tipizzato {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` verifica una relazione
candidata `R` su stati simbolici accoppiati. Le rappresentazioni di
stato sinistra e destra possono avere sort diversi; ciascuno stato
iniziale e successore deve conservare il sort del proprio lato. Ogni
coppia di osservazioni deve avere sort corrispondenti.

Il modello fornisce stati iniziali, coppie di osservazioni e coppie di
successori. `verify(ContextConfig)` scarica questi obblighi:

1. La coppia iniziale appartiene a `R`.
2. Ogni coppia in `R` ha osservazioni uguali, per **ogni** coppia di
   osservazioni.
3. Ogni coppia di successori di ogni coppia in `R` appartiene a `R`.

Insieme gli ultimi due obblighi enunciano `R ⊆ F(R)`, dove `F`
congiunge l'uguaglianza delle osservazioni con l'appartenenza di tutte
le coppie di successori al proprio argomento relazionale. Tale
argomento compare solo positivamente, quindi `F` è monotono. La
coinduzione fornisce quindi l'appartenenza della coppia iniziale al
massimo punto fisso di `F`. Le espressioni possono dipendere da
entrambi gli stati simbolici: questo è un modello del loro
comportamento congiunto, non un'assunzione di implementazioni
indipendenti.

Ogni obbligo viene verificato chiedendo se la sua negazione è
soddisfacibile. Solo `Unsat` lo scarica. `CandidateRefuted` identifica
l'obbligo fallito e include un controesempio del solver quando
disponibile; un candidato fallito non dimostra che gli stati iniziali
siano non equivalenti. `Unknown` rimane inconcludente e la politica
delle risorse configurata si applica a ciascuna query del solver.

Questo stabilisce un teorema sul modello fornito. Collegare
osservazioni e successori all'esecuzione effettiva del sorgente,
dimostrare la produttività e rieseguire l'evidenza nel kernel di prova
di Verum sono obblighi separati. Il checker basato solo su espressioni
non costruisce automaticamente tale corrispondenza.

---

## SepLogicConfig — logica di separazione {#seplogicconfig-separation-logic}

**Proprietario**: `verum_smt::separation_logic::SepLogicEncoder`.

**Usato da**: verifica della forma dello heap (liste concatenate,
alberi, predicati su grafi).

| Campo | Predefinito | Effetto |
|-------|------------:|---------|
| `entailment_timeout_ms` | `5 000` | Budget del solver per entailment. |
| `max_unfolding_depth` | `10` | Limite allo svolgimento dei predicati ricorsivi (`ListSeg`, `TreePred`). |
| `enable_frame_inference` | `true` | Controlla `infer_frame`; quando `false`, restituisce un fallimento tipizzato così i chiamanti che necessitano solo della validità dell'entailment saltano il calcolo del residuo (~30% di riduzione nell'encoder su heap di grandi dimensioni). |
| `enable_symbolic_execution` | `true` | Riservato — funzionalità non ancora abilitata per impostazione predefinita nell'encoder. |
| `enable_caching` | `true` | Riservato — l'infrastruttura della cache di codifica esiste ma non viene ancora letta. |

---

## UnsatCoreConfig — estrazione del core minimale {#unsatcoreconfig-minimal-core-extraction}

**Proprietario**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**Usato da**: segnalazione degli errori dei tipi di raffinamento
(quali clausole si contraddicono?), debug della ricerca delle prove.

| Campo | Predefinito | Effetto |
|-------|------------:|---------|
| `minimize` | `true` | Itera per trovare un core *minimale*. |
| `quick_extraction` | `false` | Scambia la minimalità per la velocità — restituisce il primo unsat core trovato dal solver. |
| `max_iterations` | `100` | Limite al numero di iterazioni di minimizzazione. |
| `timeout_ms` | `Some(10 000)` | Budget del solver per estrazione — accorpato negli stessi `Params` che impostano `unsat_core: true`. |
| `proof_based` | `false` | Usa l'API delle prove del solver anziché il tracciamento delle assunzioni — più lento ma più preciso. |

---

## ParallelConfig — portfolio + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

**Proprietario**: `verum_smt::parallel::ParallelSolver`.

**Usato da**: modalità `@verify(thorough)` e `@verify(certified)` —
più worker del solver gareggiano per scaricare lo stesso obiettivo.

| Campo | Predefinito | Effetto |
|-------|------------:|---------|
| `num_workers` | `cpus()` | Numero di thread worker. |
| `strategies` | `default_strategies()` | Elenco di strategie per worker (logica, tattiche, seed). |
| `timeout_ms` | `Some(30 000)` | Timeout globale. |
| `enable_sharing` | `true` | **Gate più ampio** — deve essere true per *qualsiasi* scambio tra worker. |
| `enable_lemma_exchange` | `true` | Gate per singola funzionalità; efficace solo quando anche `enable_sharing` è true. |
| `race_mode` | `true` | Il primo a terminare interrompe gli altri. |
| `lemma_exchange_interval_ms` | `500` | Frequenza con cui i worker si scambiano le clausole apprese. |
| `max_lemmas_per_exchange` | `10` | Limite alla dimensione del payload per round. |
| `enable_cube_and_conquer` | `false` | Partizionamento dello spazio di ricerca. |
| `cubes_per_worker` | `4` | Obiettivo di partizione. |

**Ricetta — verifica deterministica**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # nessuno scambio incrociato
race_mode       = false   # tutti i worker terminano; risultato stabile
num_workers     = 1       # singolo thread per la piena riproducibilità
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**Proprietario**: `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (sottosistema di ottimizzazione modulo teorie).

**Usato da**: ottimizzazione modulo teorie (raffinamento best-effort,
risoluzione di vincoli soft pesati).

| Campo | Predefinito | Effetto |
|-------|-------------|---------|
| `incremental` | `true` | Controlla la manipolazione dello scope `push` / `pop`. Quando `false`, push/pop sono operazioni nulle (accoppiate affinché lo stack resti bilanciato). |
| `max_solutions` | `Some(100)` | Limite per l'enumerazione della frontiera di Pareto. Non illimitato — una frontiera più ampia di 100 viene troncata. |
| `timeout_ms` | `Some(30 000)` | Budget del solver per singola query. |
| `enable_cores` | `true` | Estrae unsat core per il debug dei vincoli soft. |
| `method` | `Lexicographic` | `Lexicographic` (prioritizzato) / `Pareto` (frontiera) / `Independent` / `Box` (riquadro di delimitazione). |

---

## CacheConfig — cache dei risultati di verifica {#cacheconfig-verification-result-cache}

**Proprietario**: `verum_smt::verification_cache::VerificationCache`.

**Usato da**: riutilizzo dei risultati SMT tra compilazioni
(`.verum/verify-cache`).

| Campo | Predefinito | Effetto |
|-------|------------:|---------|
| `max_size` | `2 000` | Limite alle voci. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | Limite di memoria (byte `u64`). |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | Scadenza dei risultati (tabella TOML `std::time::Duration`). |
| `statistics_driven` | `true` | Quando `false`, mette tutto in cache. Quando `true`, subordina gli inserimenti alle statistiche del solver. |
| `min_decisions_to_cache` | `1 000` | ≥ questo numero di decisioni SMT → metti in cache. |
| `min_conflicts_to_cache` | `100` | ≥ questo numero di conflitti → metti in cache. |
| `min_solve_time_ms` | `100` | ≥ questo tempo trascorso → metti in cache. |
| `distributed_cache` | `None` | Tabella `DistributedCacheConfig` opzionale (`{ s3_url, cache_dir, trust, verify_signatures }`); per una stringa URL semplice usa `[verify].distributed_cache` di livello superiore. |

La memorizzazione guidata dalle statistiche si attiva soltanto per i
chiamanti che passano da `VerificationCache::insert_with_stats`. Il
percorso predefinito `get_or_verify` usa un `insert` incondizionato,
quindi le soglie statistiche sopra elencate si applicano solo quando i
chiamanti forniscono esplicitamente le statistiche.

---

## Disciplina degli ambiti dei parametri {#parameter-scope-discipline}

Lo strato SMT presenta tre ambiti di parametri distinti che **non sono
intercambiabili** — nemmeno per la stessa chiave di parametro:

| Ambito | Meccanismo | Persistenza |
|--------|------------|-------------|
| Globale | Parametro di runtime globale del processo | Esteso all'intero processo; vince la chiamata più recente. |
| Contesto | Opzioni di costruzione del contesto di verifica | Applicato quando viene inizializzato un nuovo contesto. |
| Query | Parametri del solver per singola query | Limitato a una singola invocazione di verifica. |

La collocazione d'ambito verificata per ogni controllo di verifica:

| Controllo | Globale | Contesto | Query |
|-----------|:-------:|:--------:|:-----:|
| Limite di memoria (`memory_limit_mb`) | Supportato | Ignorato | Instrada male le query |
| Seed di riproducibilità | Supportato | Parziale | Supportato |
| Selezione automatica delle tattiche (`auto_tactics`) | Supportato | Supportato | Non supportato |
| Generazione delle prove (`enable_proofs`) | Supportato | Supportato | Non supportato |
| Timeout (`timeout_ms`) | Parziale | Supportato | Supportato |
| Estrazione unsat-core (`enable_unsat_cores`) | Non supportato | Supportato | Supportato — deve essere accorpato nello stesso batch di parametri del timeout |
| Strategia dei quantificatori | n/d | n/d | Supportato (opzione per singola query) |

:::warning{title="Non fidarti dell'intuito"}
Un parametro che sembra impostabile a qualsiasi ambito spesso non lo
è. Il comportamento di silenziosa ignoranza dell'adattatore fa sì che
una scelta errata produca una modalità di guasto in cui «la
configurazione sembra funzionare» e si manifesta soltanto sotto carico
(`memory_max_size` è l'esempio canonico: impostarlo su `Config` lascia
riuscire la compilazione ma l'adattatore ignora il limite; impostarlo
su `Solver` induce l'adattatore a instradare male le query semplici).

Se stai aggiungendo un nuovo parametro al verificatore, **verificalo
empiricamente** in ciascun ambito prima del commit. La suite di
conformità del verificatore include test di regressione per ogni
parametro collegato in questo modo.
:::

### Le chiamate ai parametri del solver sono distruttive {#solver-parameter-calls-are-destructive}

Un'insidia sottile al confine dell'adattatore: applicare un insieme di
parametri a un'istanza attiva del solver *sostituisce* il suo stato
corrente dei parametri. Il verificatore accorpa ogni parametro
configurabile per solver in un'unica applicazione in batch per query,
così due chiamate adiacenti non possono cancellare accidentalmente le
impostazioni reciproche. La suite di conformità dispone di un test di
regressione che fissa questo comportamento di accorpamento.

---

## Flussi di lavoro comuni {#common-workflows}

### Sensibile alla latenza (IDE / durante la digitazione) {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # più economico

[verify.solver.cache]
max_size          = 100_000  # finestra di riutilizzo più ampia
ttl               = { secs = 604_800, nanos = 0 }  # 7 giorni (tabella std::time::Duration; oppure imposta [verify].cache_ttl = "7d")
```

### Build di CI / produzione {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # elimina il non-determinismo euristico
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # determinismo
race_mode         = false
num_workers       = 1
```

### Debug approfondito delle prove {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # lento ma preciso
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # nessun riutilizzo di scope — stato pulito per query
```

### Ultra-conservativo (rilascio / artefatti certificati) {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## Telemetria e ispezione {#telemetry-inspection}

Dopo una build con `verum build --smt-stats` o un'esecuzione di
`verum verify`, verifica ciò che ciascuna impostazione ha effettivamente
prodotto:

```bash
verum smt-stats              # leggibile dall'uomo
verum smt-stats --json       # leggibile dalla macchina
verum smt-stats --reset
```

L'output include il numero totale di obiettivi, il tempo medio e totale
di risoluzione, gli esiti, i conteggi di smistamento per strategia, lo
stato della validazione incrociata e, per ciascuna teoria, il numero di
obiettivi, le percentuali risolte e i millisecondi medi. Usalo per
verificare che una modifica ai parametri abbia prodotto l'effetto
atteso prima di fare il commit del manifest.

---

## Vedi anche {#see-also}

- **[Architettura → Integrazione SMT](/it/docs/architecture/smt-integration)** —
  come le configurazioni fluiscono dalla sessione al solver.
- **[Riferimento → verum.toml](/it/docs/reference/verum-toml)** —
  schema completo di `[verify]`.
- **[Verifica → Instradamento SMT](./smt-routing.md)** —
  logica di selezione del backend per teoria.
- **[Verifica → Prestazioni](./performance.md)** —
  compromessi costo / completezza tra le strategie.
- **[Verifica → Flusso di lavoro CLI](./cli-workflow.md)** —
  override per singola invocazione e gestione del budget.
