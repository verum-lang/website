---
sidebar_position: 8
title: Controesempi
description: "Documentazione Verum: Controesempi."
locale: "it"
canonicalId: "verification/counterexamples"
canonicalSha256: "76b8e2785694fa44"
slug: "/it/docs/verification/counterexamples"
---

# Controesempi {#counterexamples}

> Quando il risolutore non riesce a dimostrare un obbligo, restituisce
> `sat` sull'obiettivo negato — un'assegnazione concreta di valori che
> viola l'asserzione. Verum trasforma questi modelli grezzi in
> **controesempi azionabili** che puntano a valori reali nel codice
> dell'utente.

I controesempi sono l'equivalente, nel sistema di prova, di un fallimento
di test con un input registrato. Capire cosa contengono, come vengono
estratti e come vengono minimizzati fa la differenza tra una correzione
rapida e una mattinata passata a decifrare dump grezzi del modello del
risolutore.

---

## 1. Quando viene emesso un controesempio {#1-when-a-counterexample-is-emitted}

Tutte queste strategie producono controesempi in caso di fallimento:

| Strategia    | Emette un controesempio in caso di fallimento?                                        |
|--------------|--------------------------------------------------------------------------|
| `Runtime`    | No — l'asserzione a runtime va in panic direttamente con il valore che viola la condizione. |
| `Static`     | Sì — errore di compilazione con controesempio.                                   |
| `Formal`     | Sì — errore di compilazione con controesempio.                                   |
| `Fast`       | Sì — ma la minimizzazione viene saltata (per mantenere bassi i tempi di build).                |
| `Thorough`   | Sì — con minimizzazione e pass di riduzione delle ipotesi.                   |
| `Certified`  | Sì — con minimizzazione e una nota che indica quali backend hanno concordato.     |
| `Synthesize` | Il sintetizzatore non restituisce alcun candidato; il «controesempio» è una classe di input per la quale non esiste alcun corpo in forma chiusa. |

Gli obblighi che restituiscono `unknown` (il risolutore è andato in
timeout o ha raggiunto il limite di risorse) NON producono controesempi
— il risolutore non è riuscito a decidere, quindi non è stata costruita
alcuna istanza che viola la condizione. Un esito `unknown` viene
segnalato separatamente con una diagnostica che lo distingue da `sat`.

---

## 2. Anatomia di un controesempio {#2-anatomy-of-a-counterexample}

Un controesempio completo (con `--counterexample=full`) contiene:

```text
error<E500>: contract violation — ensures clause failed
  --> core/math/arith.vr:42:5
   |
40 | fn safe_div(a: Int, b: Int) -> Int
41 |     requires b != 0
42 |     ensures result == a / b
   |     ^^^^^^^^^^^^^^^^^^^^^^^ this ensures clause is falsifiable
43 | {
44 |     a / b
45 | }
   |

Counterexample:
    a = -3
    b = 2
    result = -1   (expected: -2 for floor division, got -1 for truncation)

Contradiction:
    a / b computes via truncation: -3 / 2 == -1
    The ensures clause reads a / b symbolically as floor: -3 / 2 == -2
    The two disagree at negative dividends.

Source chain:
    - `result == a / b`   at line 42:13 (ensures clause)
    - body evaluates `a / b` via Int.div(a, b)  at line 44
    - Int.div is truncating; floor_div available as separate intrinsic

Suggested fixes:
  1. Use `a.floor_div(b)` if you meant floor division.
  2. Weaken the ensures to `a / b == result && (a < 0 && b > 0 ⇒ result * b >= a)`.
  3. Extract a pure helper that models truncation correctly, so it
     reflects.

help: run `verum verify --counterexample=minimal core/math/arith.vr`
      for the single-page version without source-chain detail.
```

I quattro campi (assegnazioni alle variabili libere, contraddizione,
catena del sorgente, correzioni suggerite) vengono prodotti in ordine da
fasi distinte della pipeline; vedi §4 per il percorso di implementazione.

---

## 3. Modalità {#3-modes}

### 3.1 `none` {#3-1-none}

Sopprime la stampa del controesempio; emette comunque l'errore. Utile per
pipeline CI in cui gli artefatti vengono raccolti separatamente.

### 3.2 `minimal` (predefinita in `Fast`) {#3-2-minimal-default-in-fast}

Solo le assegnazioni alle variabili libere. Una o due righe per variabile:

```text
Counterexample:
    a = -3, b = 2, result = -1
```

### 3.3 `standard` (predefinita in `Static`, `Formal`) {#3-3-standard-default-in-static-formal}

Assegnazioni alle variabili libere + una dichiarazione di contraddizione
su una riga. Nessuna catena del sorgente, nessun suggerimento di
correzione.

### 3.4 `full` (predefinita in `Thorough`, `Certified`) {#3-4-full-default-in-thorough-certified}

Tutti e quattro i campi come mostrato in §2.

### 3.5 `json` {#3-5-json}

Leggibile da macchina. La struttura è stabile tra versioni (con schema
versionato). Utile per integrazioni IDE e dashboard CI.

```json
{
  "schema_version": 1,
  "file": "core/math/arith.vr",
  "span": { "start": { "line": 42, "col": 5 }, "end": { "line": 42, "col": 28 } },
  "clause": "ensures",
  "assignments": [
    { "name": "a", "value": -3, "type": "Int" },
    { "name": "b", "value": 2, "type": "Int" },
    { "name": "result", "value": -1, "type": "Int" }
  ],
  "contradiction": "a / b computes via truncation; ensures reads a / b as floor division",
  "source_chain": [
    { "file": "core/math/arith.vr", "line": 42, "col": 13, "reason": "ensures clause body" },
    { "file": "core/math/arith.vr", "line": 44, "col": 5,  "reason": "body evaluates via Int.div" }
  ],
  "suggested_fixes": [ "use .floor_div", "weaken ensures", "extract a pure helper" ]
}
```

---

## 4. Pipeline di estrazione {#4-extraction-pipeline}

Un controesempio viene costruito in tre passaggi. Tutto ciò che riguarda
questa sezione risiede in `verum_smt::counterexample`.

### 4.1 Fasi 1 e 2 — Estrazione del modello e denominazione {#4-1-steps-1-and-2-model-extraction-and-naming}

Quando il livello SMT restituisce `sat`, `CounterExampleExtractor::new`
prende il modello del risolutore ed `extract(var_names, constraint)` lo
attraversa una sola volta, mantenendo le costanti il cui nome di
dichiarazione corrisponde a una delle variabili richieste e convertendo
ciascuna interpretazione in un `CounterExampleValue` (`Int`, `Bool`,
`Float`, `Text`, array).

Estrazione e denominazione costituiscono lo STESSO pass, non due:
`extract_value` trova una costante IN BASE AL SUO NOME VERUM nelle
dichiarazioni del modello, quindi non esiste una fase grezza separata da
cui tradurre a ritroso.

Implementazione: `verum_smt::counterexample::CounterExampleExtractor`
— `new(&model)` poi `extract(&var_names, constraint)`.

### 4.2 Fase 3 — La riga di contraddizione {#4-2-step-3-the-contradiction-line}

`CounterExample::new` ricava la propria `description` dalle assegnazioni
e dal vincolo violato: una mappa di assegnazioni vuota produce
`Constraint '<c>' is always false`, altrimenti la descrizione elenca le
coppie `name = value` in ordine lessicografico insieme al vincolo.

Si tratta di un passaggio di formattazione sul modello, non di
un'interpretazione astratta dell'obiettivo.

Implementazione: `CounterExample::new` (il suo metodo privato
`generate_description`); formattato per l'utente da
`CounterExample::format_with_suggestions`.

### 4.4 Fase 4 — Minimizzazione {#4-4-stage-4-minimization}

Verum applica la minimizzazione in due fasi — una pura, una supportata
dal risolutore:

**Fase 4a: minimizzazione sintattica** (sempre applicata). Pass puro
senza callback che elimina ogni assegnazione il cui nome di variabile non
compare nella stringa del vincolo violato. I risolutori SMT segnalano
spesso costanti di predicati ausiliari che l'utente non ha mai scritto;
il pass sintattico le rimuove in modo che il controesempio menzioni solo
le variabili da cui la violazione dipende effettivamente.

Corrispondenza ai confini di parola: `x` viene mantenuta solo quando il
vincolo contiene `x` come intero token identificatore — una
sottostringa dentro `xyz` NON conta. Ciò mantiene il potatore
conservativo sui falsi negativi (i falsi positivi costano poco —
manteniamo una variabile inutilizzata; i falsi negativi sono bug —
nasconderemmo una variabile rilevante).

**Fase 4b: minimizzazione delta-debugging**
(`CounterExampleMinimizer::minimize`, raggiunta tramite
`CounterExampleAnalyzer::minimize`). Accetta un predicato `is_failing`
fornito dal chiamante ed elimina le assegnazioni una alla volta,
mantenendo una variabile solo quando la sua rimozione fa cessare il
fallimento dell'obbligo. Il predicato è il punto in cui avviene una
nuova risoluzione, quindi il costo appartiene al chiamante anziché a
questo pass.

Composizione della pipeline: `extract → minimize_syntactic →
minimize`. Il pass sintattico riduce il dominio di input per il pass di
delta-debugging; un chiamante che non fornisce alcun predicato esegue
solo quello sintattico (nessun costo di nuova risoluzione).

Le riduzioni avvengono per singola ASSEGNAZIONE (rimuovere una variabile
e ritestare). Il restringimento del valore all'interno di una variabile —
ricerca binaria di un intero verso lo zero, contrazione di una `List<T>`
elemento per elemento — non è implementato, così come non è implementato
un timeout sul pass.

### 4.5 Fase 4 — Suggerimenti {#4-5-step-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample,
constraint)` legge il TESTO DEL VINCOLO e le assegnazioni ed emette
consigli in linguaggio naturale. Le regole di cui dispone oggi:

- un confronto numerico violato dal testimone — "Add precondition:
  require `x > 0`", indicando la variabile e il limite estratti dal
  vincolo;
- un vincolo contenente `/` — controllare la divisione per zero;
- un vincolo che menziona `length` o `size` — verificare che gli indici
  siano entro i limiti;
- altrimenti un unico ripiego: "Add stronger preconditions to rule out
  this case".

L'output viene formattato da `CounterExample::format_with_suggestions`.

La base di regole è una catena `if` fissa sulla stringa del vincolo, non
una superficie a plugin e non guidata dall'AST; non esiste alcun modulo
di regole da estendere.

### 4.6 Classificazione della categoria di errore {#4-6-failure-category-classification}

Ogni controesempio porta con sé un tag strutturato `FailureCategory` che
classifica la modalità di errore di sicurezza a runtime. La categoria
guida il dispatch delle correzioni rapide nell'IDE, i contatori di
telemetria e i collegamenti alla documentazione — i consumatori
diramano sulla categoria anziché analizzare la stringa di contraddizione
leggibile dall'uomo.

La tassonomia è **chiusa** (sei tag; eventuali aggiunte costituiscono
eventi di versione del linguaggio) e si partiziona lungo tre assi
ortogonali tramite flag classificatori. La tabella completa:

| Categoria             | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

Due invarianti trasversali sono fissati dal test di deriva
`meta_pin_failure_category_round_trip_and_partitions` in
`verum_smt::counterexample` e emergono come fallimento del test in caso
di divergenza:

* **Aritmetico ⊕ memoria** — una categoria è aritmetica, di memoria o
  nessuna delle due (il caso generico), mai entrambe. Fissato in modo
  che una futura categoria ibrida (ad es. «overflow aritmetico su
  puntatore») imponga una riclassificazione esplicita.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — uguaglianza esatta. Ogni
  categoria denominata possiede una guardia strutturata che l'IDE può
  proporre (`x != 0` per `DivisionByZero`, controllo dei limiti per
  `IndexOutOfBounds`, ecc.); soltanto il caso generico `Other` ne è
  privo. L'aggiunta di una nuova categoria denominata priva di un pattern
  di correzione rapida viene intercettata qui.

Ogni variante trasporta un campo `display_name` (ad es.
`"Division by Zero"`, `"Index Out of Bounds"`) condiviso tra il formato
JSON su filo e l'emettitore testuale — unica fonte di verità per
l'etichetta leggibile della categoria. La precedente implementazione
`Display` che codificava in linea le sei stringhe di visualizzazione si
riduce ora a una sola riga che legge dalla tabella `FailureCategory::meta()`.

La categoria è esposta nel formato JSON come campo `category` insieme
all'insieme di flag specifico della variante:

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

I plugin IDE che vogliono offrire un filtro «mostra solo errori di
sicurezza della memoria», oppure una dashboard CI che vuole contare
separatamente le regressioni nel dominio aritmetico, diramano sui flag
classificatori anziché enumerare i nomi delle varianti. Le nuove
categorie vengono distribuite con le risposte ai flag classificatori già
decise in tabelle di pacchetti di fatti in stile `core_metadata`, il che
significa che i consumatori non devono mai gestire percorsi di ripiego per
«categoria sconosciuta» — ogni valore `FailureCategory` emesso dal
runtime dispone di un pacchetto di fatti completo.

---

## 5. Controesempi per obblighi quantificati {#5-counterexamples-for-quantified-obligations}

Le asserzioni universali (`forall x in domain. P(x)`) richiedono
un'attenzione particolare. Il risolutore restituisce un singolo `x` che
falsifica `P`; il framework dei controesempi elabora il dettaglio:

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Le asserzioni esistenziali (`exists x. P(x)`) segnalano «no witness
found within search depth» indicando la profondità di ricerca usata;
l'asserzione può comunque essere vera oltre tale profondità — il report
lo dichiara esplicitamente.

---

## 6. Controesempi e assiomi del framework {#6-counterexamples-and-framework-axioms}

Se la prova utilizza un assioma `@framework(id, "citation")` e la prova
fallisce, la diagnostica elenca la dipendenza dal framework:

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan_hda::aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

Questo aiuta l'utente a distinguere «mi manca un passaggio» da «ho citato
l'assioma sbagliato».

Vedi [Assiomi del framework](./framework-axioms.md).

---

## 7. Quando il risolutore restituisce `unknown` {#7-when-the-solver-returns-unknown}

Non è un controesempio: il risolutore non è riuscito a decidere. Cause e
diagnostiche tipiche:

| Causa                              | Mitigazione                                                        |
|------------------------------------|-------------------------------------------------------------------|
| Timeout                            | `--timeout 120` (oppure strategia `Thorough`).                         |
| Esplosione dell'aritmetica non lineare | Passa a `--solver portfolio` o `--mode thorough`; oppure scomponi manualmente. |
| Istanziazione di quantificatori illimitati | Aggiungi `@trigger` per aiutare il risolutore a scegliere i pattern. |
| Predicato mai riflesso             | Controlla gli avvisi di riflessione — una voce saltata nomina la foglia. |
| Combinazione di teorie su un confine difficile | Usa la strategia Certified per mettere in gara entrambi i backend. |

La diagnostica per `unknown` è distinta da un controesempio — NON
afferma che l'asserzione sia falsa, ma soltanto che il risolutore non ha
potuto concludere in un senso o nell'altro.

---

## 8. Esplorazione interattiva dei controesempi {#8-interactive-counterexample-exploration}

`verum verify --interactive` scansiona il progetto, elenca i file con
problemi di verifica e propone su di essi un piccolo prompt:

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

Il ciclo opera quindi per singolo FILE con un budget di tempo maggiore,
più un promemoria sulle tattiche. Sottocomandi interattivi per singolo
obbligo su un controesempio (`show failed`, `explain <n>`,
`reduce <var>`, `trace`) non sono implementati.

Implementazione: `verum_cli::commands::verify::execute_interactive`.

---

## 9. Cosa NON sono i controesempi {#9-what-counterexamples-are-not}

- **Non sono test.** Eseguire la funzione sul valore del controesempio
  può o meno causare un crash; il controesempio è un controesempio logico
  alla *specifica*, non necessariamente un crash a runtime.
- **Non sono garantiti minimali.** La minimizzazione è limitata nel tempo
  (30s predefiniti). Per obblighi grandi, l'istanza segnalata potrebbe
  essere ancora riducibile.
- **Non sono una dimostrazione di `P(x)` per tutti gli altri `x`.** Un
  controesempio dimostra `¬∀ P`, ossia esiste un falsificatore. NON
  significa che «quasi tutti gli input falsificano».
- **Non sono stabili tra versioni del risolutore.** Adattatori diversi
  del risolutore possono scegliere modelli diversi per la stessa query
  soddisfacibile; il controesempio segnalato è quello arrivato per primo
  nella gara del portfolio.

---

## 10. Estensioni {#10-extensions}

- **Delta-debugging a livello di AST**: minimizzare il programma, non
  solo gli input, per isolare la contraddizione.
- **Confronto tra controesempi**: quando una prova inizia a fallire,
  confrontare il nuovo controesempio con l'ultimo noto valido.
- **Replay dei controesempi**: trattare il controesempio come seed per
  test basati su proprietà; passarlo a `cargo run` / `verum run` per
  esercitare la macchina concreta.
- **Controesempi per obiettivi ricchi di quantificatori**: segnalazione
  migliorata della skolemizzazione in modo che i fallimenti di «exists
  x» indichino il legame del quantificatore invece di una costante di
  Skolem sintetica.
- **Integrazione IDE**: controesempi come tooltip al passaggio del mouse
  in VS Code (vedi [LSP](../tooling/lsp.md)).

---

## Vedi anche {#see-also}

- [Instradamento SMT](./smt-routing.md) — quale backend ha prodotto il
  verdetto `sat`.
- [Prove](./proofs.md) — quando scrivi una prova, vengono mostrati
  invece la tattica fallita e il relativo obiettivo residuo.
- [Ottimizzazione delle prestazioni](./performance.md) — come profilare
  e accelerare la verifica.
- [Flusso di lavoro CLI](./cli-workflow.md) — i flag dei controesempi
  nel loro contesto.
