---
sidebar_position: 3
title: Interoperabilità tra teorie
description: Registro delle teorie, traduzione, audit di coerenza e protocollo di interscambio JSON-RPC.
status: partial
locale: "it"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/it/docs/stdlib/theory-interop"
---

# `core.theory_interop` — primitive di interscambio tra teorie {#core-theoryinterop-theory-interchange-primitives}

Un modulo della libreria standard orientato alla ricerca che organizza, traduce
e sottopone ad audit **teorie rappresentate formalmente** come oggetti in un
∞-topos. È destinato all'infrastruttura di prova e agli strumenti esterni che
devono scambiare o confrontare teorie tra strumenti diversi (bridge per
dimostratori di teoremi, plugin per IDE, traduttori guidati da LLM).

:::note{title="Percorso canonico del modulo"}
Importa le API di interoperabilità tra teorie da `core.theory_interop` (o dai
suoi sottomoduli `core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure` e `bridges`).
:::

:::caution{title="Destinatari"}
Se stai scrivendo codice applicativo non hai bisogno di questo modulo.
Se stai costruendo un dimostratore di teoremi su Verum o integrando
ragionatori automatici esterni, continua a leggere.
:::

## Struttura del modulo {#module-layout}

| Modulo | Operazioni |
|---|---|
| `core` | Carica teorie, traduce enunciati, verifica la coerenza e controlla le dipendenze |
| `protocol` | Smista le richieste e codifica i risultati JSON |
| `coord` | Risolve i framework pubblicati in coordinate |
| `congruence_closure` | Decide l'uguaglianza tra termini con simboli di funzione non interpretati |
| `bridges` | Traduce tra le rappresentazioni di teorie supportate |

## Stack architetturale {#architecture-stack}

`core.theory_interop` è il **livello applicativo** di uno stack matematico
molto più ampio sotto [`math`](/it/docs/stdlib/math). Il chiamante ottiene
un'API in una riga; la teoria delle categorie resta fuori dal sito di chiamata.

La separazione è intenzionale. `core/math/` è la sede canonica delle primitive
matematiche ed è riutilizzabile da qualsiasi punto; questo modulo costituisce la
superficie ristretta rivolta all'utente per l'interoperabilità tra teorie. Altri
componenti costruiti su `core/math/` — verifica, metateoremi di correttezza del
kernel, logica di separazione — non pagano il costo di importazione di un server
JSON-RPC o di un registro di bridge.

```
Livello applicativo theory-interop (questo modulo)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — server JSON-RPC (theory/list, claim/translate, …)
        │
        ▼
Fondamento matematico (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory e copertura finita degli enunciati
 ├── infinity_topos.vr  — ∞-topos, discesa, violazioni di coerenza
 ├── kan_extension.vr   — Lan/Ran, categorie comma, ostruzione
 ├── quantum_logic.vr   — stati epistemici quantistici, matrici densità
 ├── giry.vr            — monade di Giry, oracolo LLM
 ├── cohesive.vr        — modalità coesive (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — convoluzione di Day ⊗, estensione cognitiva
 └── hott.vr            — HoTT cubica, tipi di cammino, equivalenze
```

## Avvio rapido {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Tipi fondamentali {#core-types}

### Registro {#registry}

`new_registry()` restituisce un registro vuoto. `list_theories(&registry)`
restituisce i nomi nell'ordine di caricamento. `find_theory(&registry, &name)`
restituisce una voce presa in prestito quando tale nome è presente.
`load_theory` restituisce `None` per un nome vuoto o già registrato. Il
caricamento successivo andato a buon fine riceve l'handle successivo.

### `LoadedTheory` {#loadedtheory}

`handle()` identifica la voce. `claim_count()` conta gli enunciati e
`dependency_count()` conta i singoli archi orientati. `snapshot()` restituisce
un grafo di proprietà per operazioni quali la propagazione dello stato.

### Caricamento {#loading}

`Theory.new(name)` crea un grafo di enunciati vuoto con nome.
`add_claim(claim)` accetta una sola volta ciascun identificatore di enunciato
non vuoto. Gli identificatori mantengono il proprio ordine di inserimento, che
definisce gli indici usati in una mappatura di enunciati.
`add_dependency(source, target)` registra un arco da un enunciato noto verso un
prerequisito. Rifiuta destinazioni vuote e archi duplicati. Conserva una
destinazione mancante per l'auditor.

## Traduzione {#translation}

### `TranslationResult` {#translationresult}

Ogni destinazione ha una posizione nel risultato. `optimistic_rank(index)`
restituisce lo stato più forte tra gli enunciati mappati su di essa.
`conservative_rank(index)` restituisce il più debole. Entrambi restituiscono
`None` se la destinazione non ha alcun contributo o se l'indice è fuori
intervallo. `target_count()` include le destinazioni non mappate.

Per una destinazione mappata l'ostruzione è la distanza assoluta tra il rango di
stato conservativo e quello originale, divisa per il maggiore tra uno e il rango
originale, limitata a uno. Una destinazione non mappata contribuisce con uno.
`quality()` equivale a uno meno l'ostruzione media. Una destinazione vuota ha
qualità uno.

### Operazioni {#operations}

`translate(&source, &target, &mapping)` restituisce `Some(result)` per una
funzione parziale valida. Ogni coppia collega un indice sorgente a un indice
destinazione. Più sorgenti possono essere mappate su una singola destinazione.
Una sorgente ripetuta o un indice fuori intervallo restituisce `None`.

`registry.translate_claims(&source_name, &target_name, &mapping)` registra anche
la corrispondenza per le verifiche di coerenza. Una chiamata riuscita
sostituisce la corrispondenza precedente per quella coppia ordinata. Una
mappatura non valida lascia disponibile il record precedente.

## Coerenza {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` riporta il verdetto. `coherence_quality(&result)` riporta
la qualità globale. Un risultato ostruito espone inoltre `violation_count()` e
`obstruction_severity()`.

### Operazioni {#operations-1}

`check_coherence(&registry, &pairs)` esamina le traduzioni registrate per le
coppie ordinate di nomi di teorie fornite. I record mancanti producono
violazioni. Per una coppia componibile verifica che gli enunciati mappati
possano proseguire nella teoria successiva. Laddove esiste una traduzione
diretta, confronta le destinazioni effettive degli enunciati e lo scostamento tra
la traduzione diretta e quella composta.

## Audit {#auditing}

`audit_theory(&mut theory)` propaga gli stati attraverso il grafo degli
enunciati. Un enunciato con un prerequisito più debole può essere declassato. Il
risultato riporta il numero di cambiamenti di stato, i cicli di dipendenza e i
riferimenti pendenti rilevati, oltre ai conteggi di enunciati e archi.
L'operazione RPC sottopone ad audit uno snapshot di proprietà. `audit_meta()`
sottopone ad audit il grafo integrato a tre enunciati.

## Protocollo JSON-RPC (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### Tipi di busta {#envelope-types}

Costruisci una richiesta con `JsonRpcRequest.new(id, method, params)`. L'ID è un
intero e i parametri sono testo di un oggetto JSON. La risposta conserva l'ID.
Le risposte riuscite contengono testo JSON in `result()`. In caso di errore,
`error_code(&response)` restituisce il codice numerico.

### Record di parametri tipizzati {#typed-parameter-records}

Il decodificatore legge un documento JSON completo e rifiuta chiavi di oggetto
decodificate duplicate. Un corpo di caricamento contiene array opzionali
`claims` e `dependencies`. Un enunciato fornisce il proprio `id` univoco,
`claim_type`, il testo `content` e `status` utilizzando i nomi delle varianti
di `core.math.epistemic`. Ciascuna dipendenza è una coppia di identificatori di
enunciato. Una mappa di traduzione contiene coppie di indici interi. Una
richiesta di coerenza contiene coppie di nomi di teorie. Un corpo o un array di
coppie può essere fornito anche come stringa codificata in JSON.

### Server {#server}

`new_server()` restituisce un server vuoto. `handle_request(&mut server, request)`
(riesportata anche alla radice dell'ombrello come `serve_request`) consuma una
richiesta e restituisce la sua risposta. Un enunciato, una mappatura o una
dipendenza malformati producono l'errore `-32602` prima che il server pubblichi
il nuovo stato. Anche il caricamento di un nome già esistente è un errore. Una
teoria sconosciuta produce `1001`. Una richiesta di coerenza priva di una
traduzione registrata produce `1002`. I metodi sconosciuti producono `-32601`.

### Catalogo dei metodi {#method-catalogue}

| Metodo | Parametri | Risultato |
|---|---|---|
| `theory/list` | Oggetto | Nomi delle teorie registrate in ordine di caricamento |
| `theory/load` | `name`, `body` | Nome registrato e handle |
| `theory/audit` | `theory` | Conteggi, cambiamenti di stato, conteggi di cicli e riferimenti pendenti, stato di salute |
| `claim/translate` | `source`, `target`, `map` opzionale | Conteggi delle estensioni, ostruzione media e massima, qualità |
| `theory/coherence` | `pairs` | Verdetto di coerenza e qualità globale o severità |
| `meta/audit` | Oggetto | Risultato dell'audit integrato |

## Esempio {#example}

Una richiesta di caricamento può trasportare un normale oggetto JSON come corpo.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Bridge tra framework (`bridges/`) {#cross-framework-bridges-bridges}

Traduzioni concrete tra framework esterni dotati di nome. Ogni bridge è un
artefatto portante registrato tramite marcatori `@framework(...)` e verificato
da `verum audit --bridge-discharge`.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — coppia di Morita {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

La **coppia equivalente secondo Morita** OWL 2 Direct Semantics ↔ Higher Topos
Theory. Il bridge diretto (`owl2_to_htt.vr`) mappa ogni operatore OWL 2 nella
sua immagine categoriale in HTT (prefasci / monomorfismi / coppie aggiunte /
categorie di funtori); il bridge inverso (`htt_to_owl2.vr`) mappa ogni immagine
HTT nuovamente nella sua preimmagine OWL 2. **31 marcatori in ciascuna
direzione**, accoppiati 1-a-1.

**Voce unica nel registro.** La coppia è registrata in `bridges/mod.vr` come
`MORITA_PAIR_OWL2_HTT`, utilizzando il record unificato `MoritaBridgePair` che
rappresenta ogni coppia di bridge distribuita da Verum. Non esistono un
classificatore `Fidelity` per singolo bridge né un modulo di andata e ritorno
per singolo bridge: l'enum canonico `TranslationVerdict` di
`core.theory_interop.coord` classifica ogni coppia in modo uniforme, e un unico
assioma `bridge_round_trip_property` sostiene la pretesa di correttezza di ogni
coppia.

**Pretesa di correttezza.** Traduzione fedele secondo W3C OWL 2 Direct
Semantics §5.6 — non viene iniettata silenziosamente alcuna assunzione di mondo
chiuso. L'equivalenza di Morita è vincolata strutturalmente tramite
l'accoppiamento unificato dei marcatori e l'unico assioma
`bridge_round_trip_property` a supporto di ogni coppia registrata.

**Riferimenti incrociati:**

- [Verifica → integrazione OWL 2](/it/docs/verification/owl2)
  — lo stack completo OWL 2.
- [Cookbook → ragionamento OWL 2](/it/docs/cookbook/owl2-reasoning)
  — demo end-to-end in stile Pizza.
- [Pacchetto framework `owl2_fs`](/it/docs/verification/framework-axioms)
  — l'inventario degli assiomi di framework.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

Il bridge opera sui record `Articulation` ed `Enactment` di `core.action`.
`translate(articulation)` crea un enactment contenente l'articolazione fornita.
`inverse(enactment)` restituisce tale articolazione memorizzata, preservandone
framework, citazione e lignaggio.

`canonicalize(articulation)` restituisce il proprio input.
`decide_gauge_on_fragment` confronta articolazioni canonicalizzate e
restituisce una `GaugeDecision` costruttiva (`Equivalent { canonical_rep }` o
`Distinct { left_normal, right_normal }`). Il predicato di gauge
`gauge_verdict_for(&left, &right)` accetta due articolazioni e restituisce
`GaugeVerdict.SemiDecidable` per ogni coppia. Il modulo definisce inoltre i
record testimone `RoundTripCertificate`, `Sigma1Certificate` e
`UndecidabilityReduction`, insieme agli assiomi del framework Diakrisis su questi
tipi. `bridges/mod.vr` registra sia `MORITA_PAIR_OC_DC` sia
`MORITA_PAIR_OWL2_HTT` in `registered_morita_pairs()`.

---

## Coordinate MSFS (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` restituisce una `MsfsCoord` contenente il nome del suo
framework, un ordinale ν e il booleano τ. Un valore vero di τ viene reso come
intensionale e un valore falso come estensionale. Il nome del framework determina
la coordinata. Due articolazioni con lo stesso framework e citazioni diverse
hanno la stessa coordinata.

| Framework | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | estensionale |
| `petz_classification` | 2 | estensionale |
| `arnold_catastrophe` | 2 | intensionale |
| `owl2_fs` | 1 | intensionale |
| `lurie_htt` | ω | intensionale |
| `connes_reconstruction` | ω | estensionale |
| `baez_dolan` | ω + 1 | intensionale |
| `schreiber_dcct` | ω + 2 | intensionale |
| Qualsiasi altro nome di framework | 0 | intensionale |

`Ordinal` memorizza un coefficiente intero di ω e uno scostamento finito.
`ord_omega_times_plus(n, k)` costruisce ω·n + k. `ord_lt` confronta prima il
coefficiente e poi lo scostamento. `theorem_coord` conserva i nomi dei
framework nell'ordine di ingresso e assume l'ordinale maggiore. Il suo τ è
intensionale quando ogni ingresso è intensionale. Un ingresso vuoto ha ordinale
zero e τ intensionale.

`verdict_of(obstruction)` classifica la traduzione in base al suo punteggio di
ostruzione. `verdict_admits` accetta i primi quattro verdetti nella tabella.

| Ostruzione | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| Sopra 0 fino a 0.05 | `Strong` |
| Sopra 0.05 fino a 0.20 | `Moderate` |
| Sopra 0.20 fino a 0.50 | `Weak` |
| Sopra 0.50 | `Untranslatable` |

---

## Chiusura di congruenza (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

Un apparato di chiusura di congruenza basato su union-find per il frammento
dell'uguaglianza delle teorie importate. È utilizzato dal percorso di replay SMT
quando la base fidata deve riconoscere uguaglianze strutturali sollevate
dall'oggetto di prova del dimostratore esterno. L'implementazione è il classico
E-graph in stile Nelson-Oppen con rappresentanti dei quozienti.

---

## Stato {#status}

| File | Stato | Note |
|---|---|---|
| `core.vr` | **undocumented** | load / translate / check_coherence / audit completi — nessuna suite di conformità in `core-tests/` |
| `protocol.vr` | **undocumented** | sei metodi JSON-RPC (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — nessuna suite di conformità in `core-tests/` |
| `congruence_closure.vr` | **undocumented** | union-find + regola di congruenza + saturazione — nessuna suite di conformità in `core-tests/` |
| `coord.vr` | **unverified** | registro completo + risolutore di coordinate ordinali — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / misto | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) copre `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` e `registered_morita_pairs()`; `htt_to_owl2` copre il frammento DL-decidibile senza ∞-gruppoidi |

## Vedi anche {#see-also}

- **[math → infinity_topos](/it/docs/stdlib/math)** — le costruzioni di
  ∞-topos sottostanti.
- **[math → kan_extension](/it/docs/stdlib/math)** — traduzione funtoriale
  che preserva i teoremi.
- **[proof](/it/docs/stdlib/proof)** — certificati di prova per i teoremi
  tradotti.
- **[Verifica → prove](/it/docs/verification/proofs)** — come i teoremi
  tradotti tramite interoperabilità diventano dichiarazioni `theorem` di Verum.
- **[Verifica → coord MSFS](/it/docs/verification/msfs-coord)** — l'apparato
  operativo di consistenza delle coordinate.
- **[Verifica → OWL 2](/it/docs/verification/owl2)** — il lato OWL 2 del
  bridge `owl2_to_htt`.
- **[Verifica → actic-dual](/it/docs/verification/actic-dual)** — la dualità
  AC/OC realizzata da `oc_dc_bridge`.
