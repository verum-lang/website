---
sidebar_position: 8
title: Controesempi
description: "Documentazione Verum: Controesempi."
locale: "it"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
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

## Avvio rapido {#quick-start}

Verifica una funzione totale di differenza non negativa
(`non_negative_diff`) con `@verify(formal)` in modo che non esista alcun
controesempio per `ensures result >= 0`:

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. Quando viene emesso un controesempio {#1-when-a-counterexample-is-emitted}

| Strategia | Emette un controesempio del risolutore in caso di fallimento? |
|---|---|
| `runtime` | No — le asserzioni a runtime vanno in panic direttamente con il valore che viola la condizione durante l'esecuzione. |
| `static` | Nessun modello SMT — viene segnalata la diagnostica sintattica/dataflow senza invocare il risolutore. |
| `fast` / `complexity_typed` / `formal` | Sì — quando il risolutore restituisce `sat` sull'obiettivo negato, `verum verify` segnala il controesempio estratto. |
| `proof` | Nessun modello SMT a meno che una tattica non deleghi a SMT; i fallimenti delle tattiche segnalano la tattica fallita e l'obiettivo residuo. |
| `thorough` / `reliable` / `certified` | Sì — su `sat`, segnala il controesempio estratto (e segnala qualsiasi eventuale disaccordo di convalida incrociata). |
| `coherent_static` / `coherent_runtime` / `coherent` | Sì sulle α-obbligazioni scaricate via SMT; i fallimenti di ε-monitor / coerenza segnalano la propria diagnostica di coerenza. |
| `synthesize` | Nessun modello di controesempio; la sintesi segnala quando nessun corpo candidato soddisfa la specifica. |

Gli obblighi che restituiscono `unknown` (il risolutore è andato in
timeout o ha raggiunto il limite di risorse) NON producono controesempi
— il risolutore non è riuscito a decidere, quindi non è stata costruita
alcuna istanza che viola la condizione. Un esito `unknown` viene
segnalato separatamente con una diagnostica che lo distingue da `sat`.

---

## 2. Anatomia di un controesempio {#2-anatomy-of-a-counterexample}

Quando `verum verify` incontra un contratto o un obbligo di sicurezza
falsificabile, renderizza il modello estratto tramite
`CounterExample::format_with_suggestions`:

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

Ciascun controesempio renderizzato contiene fino a tre blocchi:

1. **Assegnazioni delle variabili** (`Counterexample:`) — coppie ordinate
   `name = value` estratte dal modello del risolutore (omesse quando
   l'obbligo violato contiene solo costanti).
2. **Vincolo violato** (`Violates:`) — il testo dell'obbligo falsificato
   dal modello.
3. **Suggerimenti** (`Suggestions:`) — correzioni opzionali in linguaggio
   naturale derivate dal vincolo violato e dalle assegnazioni.

---

## 3. Segnalazione CLI e JSON {#3-cli-and-json-reporting}

`verum verify` stampa i controesempi direttamente nel proprio report da
terminale in caso di fallimento (uscendo con codice `105`). Per acquisire
gli stessi risultati in JSON leggibile da macchina per dashboard CI o
integrazioni con editor, passa `--export <PATH>` quando verifichi un file:

```bash
verum verify src/arith.vr --function quotient --export report.json
```

Ciascuna voce fallita in `results[]` trasporta il modello renderizzato nel
proprio campo testuale `counterexample`:

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

Una voce `inconclusive` o `timeout` non trasporta alcun controesempio
perché il risolutore non ha prodotto alcun modello falsificante. Vedi
[Flusso di lavoro CLI](./cli-workflow.md) per lo schema completo del
report di `--export`.

A livello di libreria Rust (`verum_smt::counterexample`), i chiamanti
possono ispezionare direttamente i campi strutturati su `CounterExample`
(`assignments: Map<Text, CounterExampleValue>`, `description: Text`,
`violated_constraint: Text`) e classificare le violazioni di sicurezza a
runtime tramite `FailureCategory::meta()`.

---

## 4. Pipeline di estrazione {#4-extraction-pipeline}

Un controesempio viene costruito in cinque fasi all'interno di
`verum_smt::counterexample`.

### 4.1 Estrazione del modello e denominazione {#4-1-model-extraction-and-naming}

Quando il livello SMT restituisce `sat`, `CounterExampleExtractor::new`
prende il modello del risolutore ed `extract(var_names, constraint)` lo
attraversa una sola volta, mantenendo le costanti il cui nome di
dichiarazione corrisponde a una delle variabili richieste e convertendo
ciascuna interpretazione in un `CounterExampleValue` (`Int`, `Bool`,
`Float`, `Text`, `Array`, `Record` o `Unknown`).

Estrazione e denominazione costituiscono lo STESSO pass, non due:
`extract_value` trova una costante IN BASE AL SUO NOME VERUM nelle
dichiarazioni del modello, quindi non esiste una fase grezza separata da
cui tradurre a ritroso.

Implementazione: `verum_smt::counterexample::CounterExampleExtractor`
— `new(&model)` poi `extract(&var_names, constraint)`.

### 4.2 Formattazione della descrizione {#4-2-description-formatting}

`CounterExample::new` ricava la propria `description` dalle assegnazioni
e dal vincolo violato: una mappa di assegnazioni vuota produce
`Constraint '<c>' is always false`, altrimenti la descrizione elenca le
coppie `name = value` in ordine lessicografico insieme al vincolo.

Si tratta di un passaggio di formattazione sul modello, non di
un'interpretazione astratta dell'obiettivo.

Implementazione: `CounterExample::new` (il suo metodo privato
`generate_description`); formattato per l'utente da
`CounterExample::format_with_suggestions`.

### 4.3 Minimizzazione {#4-3-minimization}

Verum applica la minimizzazione in due fasi — una pura, una supportata
dal risolutore:

**Fase 1: minimizzazione sintattica** (sempre applicata). Pass puro
senza callback (`CounterExample::minimize_syntactic`) che elimina ogni
assegnazione il cui nome di variabile non compare nella stringa del
vincolo violato. I risolutori SMT segnalano spesso costanti di predicati
ausiliari che l'utente non ha mai scritto; il pass sintattico le rimuove
in modo che il controesempio menzioni solo le variabili da cui la
violazione dipende effettivamente.

Corrispondenza ai confini di parola: `x` viene mantenuta solo quando il
vincolo contiene `x` come intero token identificatore — una
sottostringa dentro `xyz` NON conta. Ciò mantiene il potatore
conservativo sui falsi negativi (i falsi positivi costano poco —
manteniamo una variabile inutilizzata; i falsi negativi sono bug —
nasconderemmo una variabile rilevante).

**Fase 2: minimizzazione delta-debugging**
(`CounterExampleMinimizer::minimize`, raggiunta tramite
`CounterExampleAnalyzer::minimize`). Accetta un predicato `is_failing`
fornito dal chiamante ed elimina le assegnazioni una alla volta,
mantenendo una variabile solo quando la sua rimozione fa cessare il
fallimento dell'obbligo. Il predicato è il punto in cui avviene una
nuova risoluzione, quindi sia il costo sia l'eventuale timeout per
singola query appartengono al chiamante anziché a
`CounterExampleMinimizer` stesso.

Composizione della pipeline: `extract → minimize_syntactic →
minimize`. Il pass sintattico riduce il dominio di input per il pass di
delta-debugging; un chiamante che non fornisce alcun predicato esegue
solo quello sintattico (nessun costo di nuova risoluzione).

Le riduzioni avvengono per singola ASSEGNAZIONE (rimuovere una variabile
e ritestare). Il restringimento del valore all'interno di una variabile —
ricerca binaria di un intero verso lo zero, contrazione di una `List<T>`
elemento per elemento — non è implementato, così come non è implementato
un timeout integrato separato sul pass del minimizzatore.

### 4.4 Suggerimenti {#4-4-suggestions}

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

### 4.5 Classificazione della categoria di errore {#4-5-failure-category-classification}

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
    proof required framework axiom: baez_dolan.aut_o_is_g2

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
| Istanziazione di quantificatori illimitati | Limita il dominio del quantificatore (`forall i in 0..n`), racchiudi le espressioni in funzioni ausiliarie pure riflesse in modo che l'estrazione automatica dei pattern produca teste non interpretate, oppure scomponi manualmente con passi `have`. |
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
- **Non sono garantiti minimali.** La minimizzazione sintattica rimuove
  soltanto le variabili non referenziate, e il delta-debugging per singola
  assegnazione non riduce verso zero i singoli valori scalari o le liste
  (con l'eventuale nuova risoluzione governata dal `--timeout` del
  chiamante). Per obblighi grandi, i valori segnalati potrebbero essere
  ancora riducibili.
- **Non sono una dimostrazione di `P(x)` per tutti gli altri `x`.** Un
  controesempio dimostra `¬∀ P`, ossia esiste un falsificatore. NON
  significa che «quasi tutti gli input falsificano».
- **Non sono stabili tra versioni del risolutore.** Adattatori diversi
  del risolutore possono scegliere modelli diversi per la stessa query
  falsificabile (`sat`); il controesempio segnalato è quello arrivato per
  primo nella gara del portfolio.

---

## 10. Estensioni {#10-extensions}

- **Delta-debugging a livello di AST**: minimizzare il programma, non
  solo gli input, per isolare la contraddizione.
- **Confronto tra controesempi**: quando una prova inizia a fallire,
  confrontare il nuovo controesempio con l'ultimo noto valido.
- **Replay dei controesempi**: trattare il controesempio come seed per
  test basati su proprietà; passarlo a `verum run` per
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
