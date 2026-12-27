---
title: "Predicati adatti alla reflection"
description: "Scrivere funzioni pure che il risolutore può espandere e cosa fare quando un predicato esce dal frammento."
locale: "it"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/it/docs/cookbook/logic-functions"
---

# Predicati adatti alla reflection {#reflection-friendly-predicates}

I tipi di raffinamento e i goal di teoremi sono più utili quando possono
chiamare i predicati già definiti dal tuo programma. Questo funziona quando il
predicato è **riflesso** (*reflected*) — trasformato in una definizione SMT che
il risolutore espande. La reflection è automatica: non c'è alcun attributo da
scrivere. Ciò che controlli è se una funzione *si qualifica*.

Il meccanismo, il frammento esatto tradotto e l'SMT-LIB emesso sono documentati in
**[Verifica → Refinement reflection](/it/docs/verification/refinement-reflection)**.
Questa pagina riguarda come scrivere codice che ricada sul lato giusto di tale
meccanismo.

## Avvio rapido {#quick-start}

Definisci predicati puri e privi di contesti che si qualificano per la
refinement reflection SMT e valutali direttamente a runtime:

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## La forma idonea {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

Quattro requisiti, tutti verificati meccanicamente:

- **Priva di contesti** — nessun contesto `using [...]`. Una funzione il cui
  risultato può dipendere da stato iniettato non ha un significato fisso da
  assiomatizzare.
- **Parametrizzata con un corpo** — una funzione nullaria è una costante anziché
  una definizione espandibile, e una dichiarazione priva di corpo non ha nulla
  da espandere.
- **Riducibile a una sola espressione** — il corpo è una singola espressione,
  oppure un blocco che termina con un'espressione finale le cui istruzioni
  consistono in binding `let` lineari, riassegnazioni semplici `=` a variabili
  introdotte localmente, guardie di ritorno anticipato (`if c { return e; }`) e
  cicli `while` con numero di iterazioni costante (srotolati entro i limiti
  del fold per numero di istruzioni e nodi).
- **All'interno del frammento** — aritmetica, operazioni bitwise su interi a 64
  bit (`&`, `|`, `^`), confronti, connettivi booleani, `if`/`else`, chiamate ad
  altre funzioni riflesse, `match` senza guardie su varianti nullarie e con
  payload, cast di ampliamento, accesso a campi di record, accesso posizionale a
  tuple/newtype (`a.0`), indicizzazione (`xs[i]`) e chiamate a metodi di
  protocolli/implementazioni.

Una funzione dichiarata `pure` (e non `async`, generatore, `extern` o `throws`)
che ha parametri e un corpo fuori da questo frammento non viene rifiutata —
riceve una **dichiarazione opaca** `(declare-fun f …)` senza alcun assioma
definitorio, perciò la congruenza (`f(x) == f(x)`) continua a valere e i goal
che la nominano restano ben formati, anche se il suo corpo non verrà espanso.
Le funzioni non `pure`, nullarie, prive di corpo o dotate di contesti vengono
rifiutate completamente. Quel silenzio è l'aspetto a cui prestare attenzione.

I binding `let` lineari e le guardie di ritorno anticipato vengono ripiegati
automaticamente nell'espressione finale:

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## Predicati su record {#predicates-over-records}

L'accesso ai campi supporta la reflection, quindi il predicato di un record
testimone è una normale funzione:

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

Entrambe vengono riflesse: la prima tramite una proiezione di campo, la seconda
tramite tale proiezione più una chiamata alla prima.

## Predicati su ricevitori di protocollo {#predicates-over-protocol-receivers}

Anche le chiamate a metodi supportano la reflection, incluse le catene — il tipo
ricevitore di una chiamata esterna è il tipo restituito da quella interna:

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## Composizione {#composing}

Componi liberamente; ogni funzione riflessa è una definizione indipendente e una
funzione composta è semplicemente una chiamata dal punto di vista del
risolutore.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

Mantieni piccole le foglie. Una foglia che esce dal frammento trascina con sé i
suoi chiamanti — vedi sotto.

## Quando fallisce una foglia, viene segnalato l'aggregato {#when-a-leaf-fails-the-aggregate-is-reported}

Il registro di reflection si chiude rispetto al proprio grafo delle chiamate: se
una foglia non è riflettibile, ogni funzione che la chiama viene scartata a sua
volta, perché un blocco che nomina un simbolo non dichiarato fa rifiutare
l'intero blocco al risolutore. L'avviso nomina la **foglia**:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Leggilo come un puntatore verso `helper`, non come un verdetto su
`chain_predicate`. Rendi idonea la foglia e l'aggregato seguirà automaticamente.

## Ricorsione {#recursion}

I predicati ricorsivi **non** sono attualmente riflessi: non esiste una codifica
ricorsiva verificata con `decreases`, quindi una funzione che chiama se stessa
rimane non interpretata. Le proprietà strutturali sui dati ricorsivi (come
l'ordinamento di una lista cons o il bilanciamento di un albero) si esprimono
pertanto come metodi di protocollo o campi di record e si ragiona su di esse
tramite le loro proiezioni.

Quando la formulazione ricorsiva è ciò che ti serve, mantieni la funzione non
riflessa e dichiara ciò che garantisce come `requires` / `ensures` espliciti sul
teorema che la consuma. Questo è onesto: l'obbligo si sposta in un punto che chi
legge può vedere, anziché fare affidamento su un'espansione che non avviene mai.

## Quando un goal non si chiude {#when-a-goal-will-not-close}

Chiedi al dimostratore che cosa ha fatto:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

La traccia nomina ogni tattica, il goal che ha affrontato, come è stato
istanziato un lemma ed entrambi i lati di un'unificazione fallita. Due
fallimenti appaiono identici dall'esterno ma sono opposti all'interno: un
predicato che non è mai stato riflesso (goal non vincolato) e una premessa che
realmente non figura tra le ipotesi. Esegui con `VERUM_LOG=debug` per vedere
quale gate di reflection ha scartato una funzione o l'ha dichiarata opaca.

## Insidie comuni {#pitfalls}

- **La funzione a runtime e la definizione sono la stessa cosa.**
  Poiché la reflection è automatica e legge il corpo che hai scritto, le due
  cose non possono divergere — ma questo significa anche che modificare una
  `pure fn` modifica un assioma. Tratta queste modifiche come modifiche che
  influenzano le prove.
- **Predicati di ordine superiore.** Una funzione riflessa non può accettare un
  argomento di tipo funzione; specializzala.
- **Esistenziali non limitati in posizione negativa.** `!exists x: Int. P(x)`
  chiede al risolutore di dimostrare l'assenza su tutti gli interi; limita la
  ricerca oppure fornisci una prova.
- **Aritmetica non lineare sotto quantificatori.** Scala la strategia — vedi
  **[verifica graduale](/it/docs/verification/gradual-verification)** per la
  scala completa e il costo di ciascun gradino.

## Vedi anche {#see-also}

- **[Verifica → refinement reflection](/it/docs/verification/refinement-reflection)**
  — il frammento, i sort, l'SMT-LIB emesso, il gate di chiusura.
- **[Onestà delle prove](/it/docs/verification/proof-honesty)** — ciò che un
  verdetto può affermare e come deve dichiarare la propria provenienza.
- **[proof](/it/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  i tipi di dati interni.
