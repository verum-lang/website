---
sidebar_position: 12
title: "Ottimizzazione delle prestazioni"
description: "Documentazione di Verum: Ottimizzazione delle prestazioni."
locale: "it"
canonicalId: "verification/performance"
canonicalSha256: "479b6a15f4c4b8d4"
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

:::note
Ogni flag menzionato in questa pagina — `--profile`,
`--profile-obligation`, `--show-costs`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats` — fa
parte della superficie CLI distribuita.
:::

---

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
5. **Replay nel kernel** — solo per la strategia `Certified`. Economica;
   dominata dalla deserializzazione del certificato e dalla ricerca dei
   tag di fiducia.

Il comando `smt-stats --top 10` mette in evidenza gli obblighi in cui
la risoluzione ha dominato. Inizia da lì.

```bash
verum smt-stats --json
```

---

## 2. Profilo di costo della tassonomia delle teorie {#2-theory-taxonomy-cost-profile}

Con `--solver auto`, il router sceglie il backend più economico per
ciascuna classe di teorie. Costi tipici misurati su una macchina di
classe desktop con la coppia standard di adattatori solver:

| Teoria                     | Tempo tipico per obbligo | Backend             | Costo di escalation                   |
|----------------------------|--------------------------|---------------------|---------------------------------------|
| Bool / LIA                 | 1–10 ms                  | adattatore primario | Raro; se accade, usa la riflessione.  |
| LRA (reali lineari)        | 5–30 ms                  | adattatore primario | Incremento per non linearità.         |
| Bitvector (< 64 bit)       | 5–20 ms                  | adattatore primario | Esplosione dell'ampiezza a 256+.      |
| Array + LIA                | 10–50 ms                 | adattatore primario | Estensionalità ~ 200 ms.              |
| Stringhe (base)            | 20–200 ms                | adattatore per stringhe | Le stringhe quantificate possono raggiungere i secondi. |
| Aritmetica non lineare     | 50–5.000 ms              | adattatore NLA      | Fortemente dipendente dal grado.      |
| Quantificatori FMF         | 100–10.000 ms            | adattatore FMF      | Aggiungi trigger; spesso riduce di 10×. |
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
corrisponde al pattern del trigger, istanzia il quantificatore su quel
termine.

Senza trigger manuali, il solver sceglie i trigger in modo euristico —
e spesso sceglie male, sovra-istanziando fino a provocare un'esplosione
nella ricerca della prova.

**Diagnostica**: `verum smt-stats --by-theory | grep quantifier`
espone il tempo per quantificatore.

**Pattern correttivi**:

```verum
// Male: nessun hint di trigger; il solver sceglie qualsiasi termine contenga `f`.
ensures forall x: Int. f(x) >= 0

// Bene: il trigger esplicito indica al solver di istanziare solo
// quando vede un termine della forma `f(?)`.
@trigger(f(x))
ensures forall x: Int. f(x) >= 0

// Ottimo anche: il trigger multi-pattern significa che x deve corrispondere
// in ENTRAMBE le posizioni prima dell'istanziazione.
@trigger(f(x), g(x))
ensures forall x: Int. f(x) >= g(x)

// Caso peggiore: quantificatore su un quantificatore senza trigger.
// Il solver spesso rinuncia restituendo `unknown`.
ensures forall x: Int. forall y: Int. P(x, y)
```

L'attributo `@trigger` è la singola leva di prestazioni più incisiva nella
verifica di Verum. Imparalo bene.

### 4.1 Diagnostica dei trigger (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum applica la validazione strutturale ai trigger dei quantificatori.
Sia i trigger estratti automaticamente sia le espressioni `@trigger(…)`
fornite dall'utente vengono controllati rispetto a tre difetti a livello
di forma — lo stesso catalogo che la letteratura SMT-LIB / Simplify
segnala come «il trigger non scatterà mai silenziosamente»:

| Codice | Difetto                                        | Rimedio                                                  |
|--------|------------------------------------------------|----------------------------------------------------------|
| W502   | Nessun riferimento a variabili legate          | Il trigger non menziona alcuna variabile del quantificatore — non scatta mai. Di solito indica un errore di sintassi; il termine di scope esterno che intendevi abbinare non è il bersaglio del trigger. |
| W503   | Variabili legate mancanti                      | Copertura parziale — le variabili elencate non sono menzionate. Il solver non può istanziarle tramite questo solo trigger. Aggiungile al pattern oppure fornisci un secondo trigger. |
| W504   | Testa interpretata                             | La testa più esterna del trigger è `+` / `<=` / `=` / connettivi booleani. I solver SMT non istanziano mai su teste interpretate — il trigger è codice morto. Avvolgi l'operando in una funzione non interpretata oppure elimina del tutto il trigger. |

La validazione viene eseguita incondizionatamente su ogni trigger
estratto — un progetto che emette migliaia di trigger rileva
immediatamente qualsiasi difetto strutturale. Le diagnostiche con codice
W portano `tag()` + `summary()` per essere consumate dal renderer CLI /
LSP.

Esempio dell'anti-pattern W504:

```verum
@trigger(x + y)   // SBAGLIATO — `+` è interpretato; il trigger
                  // non scatta mai.
ensures forall x, y: Int. x + y == y + x
```

Riscrittura:

```verum
// Usa una funzione ausiliaria riflessa così che il solver abbia
// qualcosa su cui istanziare.
public pure fn sum(x: Int, y: Int) -> Int { x + y }

@trigger(sum(x, y))
ensures forall x, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Ricette concrete di intervento {#5-concrete-remediation-recipes}

### 5.1 «Il solver ha restituito `unknown`» {#5-1-solver-returned-unknown}

Inizia qui:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Se risulta ancora `unknown`, applica una delle seguenti soluzioni:

1. Aggiungi attributi `@trigger` ai quantificatori.
2. Dai a un predicato ricorsivo una formulazione non ricorsiva, oppure
   lascialo non riflesso ed esprimi la sua garanzia come clausola
   esplicita `requires` / `ensures`.
3. Suddividi l'obbligo in sotto-obiettivi tramite passi `have` in un
   blocco di prova strutturato.
4. Passa a `--strategy thorough` (gara portfolio + timeout più lungo)
   se la prova è reale ma il singolo solver fallisce per limiti euristici.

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

Verum memorizza in cache i risultati SMT su due livelli:

1. **Intra-sessione**: ogni esecuzione di `verum verify` ricorda le
   soluzioni agli obblighi il cui hash SMT-LIB corrisponde a una query
   precedente. Abilitata per impostazione predefinita.
2. **Inter-sessione**: `target/smt_cache/` memorizza le stesse
   associazioni tra invocazioni diverse. Abilitata per impostazione
   predefinita; disabilitabile con `[verify] cache = false`.

Il tasso di hit della cache è riportato da `smt-stats`. Un progetto sano
ha >40% di hit dopo il warm-up. Se il tuo tasso di hit della cache è basso:

- Verifica che gli `obligation_hash` siano stabili — dipendono dalla
  canonicalizzazione SMT-LIB. Identificatori instabili (ad es. costanti
  fresche `Skolem_<n>` nel codice utente) vanificano il caching.
- Verifica di non stare passando `--no-cache`.

### 6.1 Invalidazione della cache {#6-1-cache-invalidation}

Le voci della cache vengono invalidate quando:

- Cambia la versione del backend SMT.
- L'hash dell'obbligo della formula non corrisponde.
- La versione del kernel viene incrementata (modifica dello schema).
- Manualmente tramite `verum smt-stats --reset`.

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
verum verify --dump-smt /tmp/queries src/
# … query salvate in /tmp/queries/query-*.smt2 …

verum verify --check-smt-formula /tmp/queries/query-00042.smt2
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
`Certified` solo sui branch di rilascio. Configuralo per file in
`verum.toml`:

```toml
[[verify.override]]
path = "src/foundations/*"
strategy = "certified"
timeout = 600
```

---

## 9. Esempio guidato: ottimizzare una prova lenta {#9-worked-example-optimising-a-slow-proof}

Supponi che `verum verify` riporti:

```
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Passo 1** — salva il dump dell'obbligo:

```bash
verum verify --dump-smt target/dump --function sort_preserves_length
```

**Passo 2** — ispeziona `target/dump/sort_preserves_length.smt2`.
Cerca:

- Profondità dei quantificatori non limitata.
- Definizioni riflesse — un `(declare-fun …)` più il relativo
  `(assert (forall …))` per ogni predicato raggiunto dall'obiettivo.
- Hint di trigger mancanti sulle clausole `forall`.

**Passo 3** — aggiungi i trigger:

```verum
@trigger(length(sort(xs)), length(xs))
theorem sort_preserves_length():
    forall xs: List<Int>. length(sort(xs)) == length(xs)
{
    proof by induction
}
```

**Passo 4** — riesegui la verifica:

```bash
verum verify sort_preserves_length
```

Il tempo scende a 142 ms. Documenta i trigger con un commento così che i
lettori futuri sappiano perché si trovano lì.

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
