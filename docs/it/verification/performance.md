---
sidebar_position: 12
title: "Ottimizzazione delle prestazioni"
description: "Documentazione di Verum: Ottimizzazione delle prestazioni."
locale: "it"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/it/docs/verification/performance"
---

# Prestazioni della verifica {#verification-performance}

> Il tempo di verifica è una risorsa fondamentalmente diversa dal
> tempo di compilazione o dal tempo di esecuzione. Questa pagina è la
> guida alla risoluzione dei problemi per «la mia prova è lenta» — e
> copre i costi della tassonomia delle teorie, i costi di svolgimento
> della riflessione, i trigger di istanziazione dei quantificatori,
> le policy di cache e i pattern concreti di intervento.

Se la tua esecuzione di `verum verify` si completa in pochi secondi,
questa pagina non ti serve ancora. Se richiede minuti, ore o non
riesce a terminare — inizia da qui.

:::note{title="Flag CLI in questa pagina"}
Ogni flag menzionato in questa pagina — `--profile`,
`--profile-obligation`, `--show-cost`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats` — fa
parte della superficie CLI distribuita.
:::

---

## Avvio rapido {#quick-start}

Scomponi i controlli critici per la verifica in piccoli helper lineari, così che il solver dimostri rapidamente gli invarianti senza esplosioni non lineari:

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. Dove va il tempo di verifica {#1-where-verification-time-goes}

Ogni obbligo attraversa cinque fasi:

1. **Emissione** — costruzione dell'obbligo a livello IR in
   `verum_types`. Economica. O(dimensione del corpo della funzione).
2. **Traduzione** — IR → SMT-LIB tramite `verum_smt::translate`.
   Lineare nella dimensione della proposizione, più un assioma
   definitorio per ogni funzione riflessa raggiunta dalla proposizione.
3. **Instradamento** — classificazione delle capacità. Economica, O(1)
   sul mix di teorie della formula tradotta.
4. **Risoluzione** — il costo dominante per la maggior parte degli
   obblighi. Non lineare nella dimensione della formula; esponenziale
   nel caso peggiore.
5. **Validazione incrociata e controlli del kernel** — con `Certified`,
   l'esecuzione di tecniche di verifica ortogonali aggiunge tempo di
   esecuzione del risolutore; il controllo di termini di prova nativi chiusi
   (`.vproof` / `verum-native/1`) in `verum_kernel` è lineare nella
   dimensione del termine (si noti che `replay_smt_cert` valida i campi
   dell'involucro e restituisce `Err(KernelError.UnsupportedSmtCertificate)`
   anziché eseguire il replay di tracce opache del risolutore).

Usa `verum verify FILE --profile-obligation` per individuare fino a dieci
obblighi più lenti, e `verum smt-stats` / `verum smt-stats --json` per le
statistiche aggregate di instradamento e per singola teoria.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. Profilo di costo della tassonomia delle teorie {#2-theory-taxonomy-cost-profile}

Con `--solver auto`, il router sceglie il backend più economico per
ciascuna classe di teorie. Budget tipici per singolo obbligo nelle varie
classi di teorie:

| Teoria                     | Tempo tipico per obbligo | Backend             | Costo di escalation                   |
|----------------------------|--------------------------|---------------------|---------------------------------------|
| Bool / LIA                 | 1–10 ms                  | adattatore primario | Raro; se accade, usa la riflessione.  |
| LRA (reali lineari)        | 5–30 ms                  | adattatore primario | Incremento per non linearità.         |
| Bitvector (< 64 bit)       | 5–20 ms                  | adattatore primario | Esplosione dell'ampiezza a 256+.      |
| Array + LIA                | 10–50 ms                 | adattatore primario | Estensionalità ~ 200 ms.              |
| Stringhe (base)            | 20–200 ms                | adattatore per stringhe | Le stringhe quantificate possono raggiungere i secondi. |
| Aritmetica non lineare     | 50–5.000 ms              | adattatore NLA      | Fortemente dipendente dal grado.      |
| Quantificatori FMF         | 100–10.000 ms            | adattatore FMF      | Limita i domini o usa helper puri; spesso riduce di 10×. |
| Misto + quantificatori     | 500+ ms                  | Portfolio           | I maggiori guadagni derivano dagli hint di riflessione. |

Se il tuo obbligo rientra nelle prime due righe, è già veloce.
Se rientra nelle ultime due, si applicano i pattern correttivi del §5.

---

## 3. Che cosa costa la riflessione {#3-what-reflection-costs}

La riflessione è automatica: una funzione pura, parametrica, a singola
espressione il cui corpo rientra nel frammento tradotto diventa una
`declare-fun` più un assioma definitorio quantificato universalmente.
Non c'è alcuna manopola di svolgimento da regolare, perché non c'è
alcuna codifica ricorsiva — una funzione autoricorsiva semplicemente non
viene riflessa.

Costo per funzione riflessa:

- **Una definizione.** Un'uguaglianza quantificata che il solver istanzia
  su richiesta. Trascurabile da sola.
- **Le sue dichiarazioni.** Sort parametrici opachi e qualsiasi proiezione
  di campo o metodo usata dal corpo aggiungono righe `declare-sort` /
  `declare-fun`, deduplicate sull'intero modulo.
- **I suoi chiamanti.** Un predicato composto è una chiamata, non una
  copia: il costo di `a() && b()` è dato dalle due definizioni più una
  ulteriore, non dai loro corpi espansi inline.

Ciò che diventa davvero costoso è il lato dell'obiettivo — i quantificatori
nel corpo di un predicato e l'aritmetica non lineare al di sotto di essi.

**Pattern correttivi**:

1. Mantieni le foglie piccole e prive di quantificatori. Una proiezione di
   campo o un confronto è gratuito; un `forall` in un corpo non lo è.
2. Quando un predicato deve essere ricorsivo, lascialo non riflesso ed
   esprimi ciò che garantisce come clausole esplicite `requires` / `ensures`.
   L'obbligo diventa visibile invece di rimanere silenziosamente non vincolato.
3. Se un obiettivo non si chiude, esegui con `VERUM_TRACE_PROOFS=1` prima
   di ottimizzare qualsiasi altra cosa — un obiettivo non dimostrato causato
   da un predicato mai riflesso appare identico a uno causato da un obbligo
   difficile, e i rimedi sono opposti.

Vedi [Riflessione dei raffinamenti](./refinement-reflection.md) per il
frammento, i sort e l'SMT-LIB emesso.

---

## 4. Costi dei trigger dei quantificatori {#4-quantifier-trigger-costs}

I quantificatori universali (`forall x. P(x)`) sono la principale causa
singola di deriva incontrollata del solver. I solver SMT li gestiscono
tramite *istanziazione*: ogni volta che il solver trova un termine che
corrisponde a un pattern di trigger, istanzia il quantificatore su quel
termine.

Il traduttore di Verum (`PatternExtractor` interno in `verum_smt::translate`,
che espone record pubblici `TriggerDiagnostic`) estrae
automaticamente i trigger dai corpi dei quantificatori — non esiste un
attributo manuale per i trigger nella sintassi di superficie. Quando il corpo
di un quantificatore contiene soltanto operatori interpretati o binder
annidati non limitati, l'estrazione automatica dei trigger può non trovare un
buon pattern oppure sovra-istanziare fino a provocare un'esplosione nella
ricerca della prova.

**Diagnostica**: esegui `verum smt-stats` (oppure ispeziona `per_theory` in
`verum smt-stats --json`) per controllare i conteggi dei goal per teoria e i
tempi medi di risoluzione.

**Pattern correttivi**:

```verum
// Preferisci domini limitati rispetto a quantificatori non limitati quando possibile:
ensures forall i in 0..xs.len(). xs[i] >= 0

// Avvolgi le espressioni aritmetiche interpretate in un helper puro riflesso così
// che l'estrazione automatica dei pattern abbia una testa di funzione non
// interpretata su cui istanziare:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// Evita quantificatori annidati non limitati (`forall x: Int. forall y: Int. ...`);
// scomponi invece in lemmi o induzione esplicita.
```

### 4.1 Diagnostica dei trigger (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum applica la validazione strutturale a ogni trigger estratto per i
quantificatori (`verum_smt::translate::TriggerDiagnostic`). I trigger vengono
controllati rispetto a tre difetti a livello di forma — lo stesso catalogo
che la letteratura SMT-LIB / Simplify segnala come «il trigger non scatterà
mai silenziosamente»:

| Codice | Difetto                                        | Rimedio                                                  |
|--------|------------------------------------------------|----------------------------------------------------------|
| W502   | Nessun riferimento a variabili legate          | Il trigger non menziona alcuna variabile del quantificatore — non scatta mai. Ristruttura il corpo del quantificatore in modo che i suoi sottotermini referenzino le variabili legate. |
| W503   | Variabili legate mancanti                      | Copertura parziale — alcune variabili legate non sono coperte dal pattern estratto. Introduci un predicato helper che copra tutte le variabili legate oppure dividi il quantificatore. |
| W504   | Testa interpretata                             | La testa più esterna del trigger è `+` / `<=` / `=` / connettivi booleani. I solver SMT non istanziano mai su teste interpretate — avvolgi l'operando in una funzione helper pura riflessa oppure limita il dominio. |

La validazione viene eseguita incondizionatamente su ogni trigger
estratto — un progetto che emette migliaia di trigger rileva
immediatamente qualsiasi difetto strutturale. Le diagnostiche con codice
W portano `tag()` + `summary()` per essere consumate dal renderer CLI /
LSP.

Esempio dell'anti-pattern `W504`:

```verum
// Testa interpretata `+`: l'estrazione automatica dei pattern su `x + y`
// attiva W504 perché `+` è un operatore interpretato.
ensures forall x: Int, y: Int. x + y == y + x
```

Riscrittura:

```verum
// Usa una funzione pura ausiliaria riflessa così che il pattern estratto
// abbia una testa di funzione non interpretata (`sum(x, y)`).
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Ricette concrete di intervento {#5-concrete-remediation-recipes}

### 5.1 «Il solver ha restituito `unknown`» {#5-1-solver-returned-unknown}

Inizia qui:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Se risulta ancora `unknown`, applica una delle seguenti soluzioni:

1. Limita i domini dei quantificatori (`forall i in 0..n`) oppure avvolgi
   le teste interpretate in funzioni helper pure riflesse così che
   l'estrazione automatica dei trigger produca pattern puliti.
2. Dai a un predicato ricorsivo una formulazione non ricorsiva, oppure
   lascialo non riflesso ed esprimi la sua garanzia come clausola
   esplicita `requires` / `ensures`.
3. Suddividi l'obbligo in sotto-obiettivi tramite passi `have` in un
   blocco di prova strutturato.
4. Passa a `--mode thorough` (o `@verify(thorough)`) per una gara
   portfolio con timeout più lungo se la prova è reale ma un singolo
   solver fallisce per limiti euristici.

### 5.2 «La mia prova è lenta in CI» {#5-2-my-proof-is-slow-in-ci}

Controlla `verum version --verbose` e `verum smt-info` su entrambi i lati.
Il disallineamento della toolchain o budget di verifica differenti sono
le cause più comuni di «veloce in locale, lento in CI». Fissa la release
esatta della toolchain `verum` in CI e dichiara budget espliciti
`[verify.profiles.ci]` in `Verum.toml`:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 «Il predicato sembra non significare nulla» {#5-3-the-predicate-seems-to-mean-nothing}

Un obiettivo su un predicato che non è mai stato riflesso non è difficile —
è privo di vincoli, e fallisce esattamente nello stesso modo di un
obbligo autenticamente aperto. Esegui `VERUM_TRACE_PROOFS=1` e controlla
prima gli avvisi di riflessione: una voce saltata nomina la foglia che
l'ha bloccata. Tarare il solver per un obiettivo privo di vincoli significa
spendere tempo sul livello sbagliato.

### 5.4 «Disaccordo del portfolio» {#5-4-portfolio-disagreement}

La strategia `Certified` richiede che entrambi i backend concordino. Se
sono in disaccordo:

```bash
verum verify --mode proof <target> --compare-modes
```

Questo registra il disaccordo senza far fallire la build, così puoi
verificare se un solver ha un bug o se la codifica è ambigua. Cause
comuni: aritmetica non lineare gestita diversamente da ciascun adattatore,
oppure una funzione definita dall'utente non riflessa il cui simbolo ogni
solver lascia non interpretato a modo proprio.

### 5.5 «Timeout per obbligo» {#5-5-timeout-per-obligation}

Aumentalo tramite `--timeout`. Ma prima verifica che l'obbligo sia
effettivamente dimostrabile:

```bash
verum verify --solver portfolio --timeout 600
```

Se 600 secondi su entrambi i backend non riescono a chiuderlo, l'obbligo
va probabilmente oltre la decidibilità SMT — hai bisogno di struttura
(un blocco `proof by induction(…)`) oppure di un assioma di framework.

### 5.6 «Ho cambiato una riga e ora falliscono 100 obblighi» {#5-6-i-changed-one-line-and-now-100-obligations-fail}

Qualcosa nella tua modifica ha invalidato un lemma o un invariante
condiviso. Usa:

```bash
verum verify --diff HEAD~1
```

per vedere quali obblighi sono regrediti rispetto al commit precedente.
La regola della singola responsabilità afferma che hai aggiunto
esattamente una modifica a un invariante; l'output ti dice quali 99
obblighi dipendevano da quello che hai cambiato.

### 5.7 «La prova funziona in locale ma fallisce dopo un aggiornamento della stdlib» {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

Gli assiomi di raffinamento autoregistrati dalla stdlib cambiano tra una
release e l'altra. Fissa la versione della stdlib e segui la guida alla
migrazione per ogni release.

---

## 6. Caching {#6-caching}

Verum memorizza in cache i risultati della verifica a più livelli:

1. **Intra-sessione**: ogni esecuzione di `verum verify` ricorda le
   soluzioni agli obblighi il cui hash SMT-LIB corrisponde a una query
   precedente.
2. **Inter-sessione**: passa `--cache` a `verum verify` (oppure
   `--closure-cache` / `--closure-cache-root PATH` per il caching basato su
   hash di chiusura per singolo teorema in modalità progetto) e configura
   l'archiviazione e l'evizione della cache in `verum.toml` tramite `[verify]`
   (`cache_dir`, `cache_max_size`, `cache_ttl`, `distributed_cache`) e
   `[verify.solver.cache]` (`max_size`, `max_size_bytes`, `ttl`,
   `statistics_driven`). Vedi [Ottimizzazione del solver](./solver-tuning.md)
   per tutte le impostazioni della cache.

Se il riutilizzo della cache è inferiore alle attese:

- Verifica che gli `obligation_hash` siano stabili — dipendono dalla
  canonicalizzazione SMT-LIB. Identificatori instabili (ad es. costanti
  fresche `Skolem_<n>` nel codice utente) vanificano il caching.
- Verifica che `--cache` o `--closure-cache` sia abilitato per
  l'invocazione e che `[verify.solver.static] enable_caching` non sia
  impostato su `false`.

### 6.1 Invalidazione della cache {#6-1-cache-invalidation}

Le voci della cache vengono invalidate quando:

- Cambia la versione del backend SMT.
- L'hash dell'obbligo della formula non corrisponde.
- La versione del kernel viene incrementata (modifica dello schema).
- Manualmente rimuovendo `.verum/verify-cache` oppure eseguendo `verum clean --all`
  (si noti che `verum smt-stats --reset` cancella soltanto la telemetria di
  instradamento `smt-stats.json`, non i verdetti SMT memorizzati nella cache).

---

## 7. Profilazione di un singolo obbligo {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

Se i singoli controlli sono veloci ma il comando è lento, confronta
`timings.analysis_secs` (caricamento e controllo dei tipi),
`timings.preparation_secs` (preparazione della prova) e
`timings.verification_secs` (controllo). Insieme costituiscono
`total_time_secs`.

La fase di verifica include le chiamate dirette al solver per i contratti
(`contract_solver_secs`) e per i corpi delle funzioni (`body_solver_secs`).
Entrambi i campi si trovano sotto `timings`. Sommarli al totale
conterebbe quel tempo due volte.

Il terminale mostra fino a dieci righe. `timings.obligations` contiene
tutti i tentativi registrati, inclusi i fallimenti. Ogni `name` identifica
un controllo come `sort.ensures[0]` o `sort.body obligations`, e `secs`
ne indica la durata. Se non è stato registrato alcun controllo
individuale, il terminale ricade sui totali per funzione.

### 7.2 Canali laterali di debug SMT {#7-2-smt-debugging-side-channels}

Tre variabili d'ambiente controllano l'output diagnostico (esportate dai
flag della CLI oppure dall'utente):

| Var. d'ambiente        | Flag CLI                | Effetto                                                  |
|------------------------|-------------------------|----------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`   | `--dump-smt DIR`        | Ogni query al solver scritta come `DIR/<prefix>-<NNNNN>.smt2`. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`    | Righe `[→]` invio + `[←]` ricezione inviate su stderr.   |
| `VERUM_LSP_MODE`       | `--lsp-mode`            | Diagnostiche di verifica emesse come JSON delimitato da newline su stdout. |

Tutte e tre seguono il principio **pay-for-only-what-you-use**: i motori
di verifica cortocircuitano le chiamate diagnostiche al controllo della
variabile d'ambiente, quindi il valore predefinito della CI (nessuna
variabile d'ambiente impostata) non paga alcun overhead osservabile. Tutti
i motori interni passano attraverso gli stessi helper `solver_diagnostics`
— un singolo adattatore IDE può consumare l'output diagnostico in modo
uniforme senza casi speciali.

### 7.3 Dump rieseguibili {#7-3-round-trippable-dumps}

L'output di `--dump-smt` è direttamente rieseguibile:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … query salvate come /tmp/queries/<prefix>-<NNNNN>.smt2
#   (prefissi: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

Usa questo ciclo quando uno specifico obbligo è lento e vuoi iterare sui
flag del solver senza eseguire ogni volta l'intera pipeline di Verum.

---

## 8. Quando lento è la risposta giusta {#8-when-slow-is-the-right-answer}

Alcuni obblighi sono autenticamente costosi. Esempi:

- **Prove cross-stratum** (un teorema a livello fisico che invoca un
  assioma di teoria delle categorie da un livello diverso) possono
  richiedere 10s–60s nella strategia Certified. Questo è il costo della
  validazione incrociata.
- **Invarianti di stato esteso** nelle strutture dati concorrenti — la
  combinazione di teorie non è banale.
- **Catene di raffinamenti** profonde 5+ livelli — il predicato svolto
  transitivamente diventa grande.

La valvola di sfogo è la **degradazione di strategia**: esegui questo
obbligo con strategia `Formal` in CI (build veloce) e con strategia
`Certified` solo sui branch di rilascio. Configura profili nominati sotto
`[verify.profiles.<name>]` in `verum.toml` (selezionati tramite
`verum verify --verify-profile <name>`; si noti che le tabelle per singolo
modulo `[verify.modules."..."]` vengono analizzate come voci di manifest
prospettiche e non sono ancora collegate all'instradamento della verifica):

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. Esempio guidato: ottimizzare una prova lenta {#9-worked-example-optimising-a-slow-proof}

Supponi che `verum verify src/sort.vr --profile-obligation` riporti:

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Passo 1** — salva il dump dell'obbligo:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**Passo 2** — ispeziona il file `.smt2` salvato in `target/dump/`.
Cerca:

- Profondità dei quantificatori non limitata.
- Definizioni riflesse — un `(declare-fun …)` più il relativo
  `(assert (forall …))` per ogni predicato raggiunto dall'obiettivo.
- Decomposizione strutturale mancante o teste di quantificatore
  interpretate (`W504`).

**Passo 3** — sostituisci il quantificatore esterno non limitato con
un'induzione esplicita parametrizzata su `xs`:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**Passo 4** — riesegui la verifica della singola funzione:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

Ispeziona la riga aggiornata dei tempi per confermare che l'obbligo rientri
ora nel budget.

---

## 10. Vedi anche {#10-see-also}

- [Instradamento SMT](./smt-routing.md) — quale backend viene scelto e
  perché.
- [Riflessione dei raffinamenti](./refinement-reflection.md) — quali
  funzioni vengono riflesse, in che cosa e dove termina il frammento.
- [Flusso di lavoro CLI](./cli-workflow.md) §6–7 — comandi `smt-stats` /
  `smt-info`.
- [Controesempi](./counterexamples.md) — quando una prova *fallisce*
  anziché rallentare.
