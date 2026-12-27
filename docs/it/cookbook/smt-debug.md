---
title: Debug di un fallimento SMT
description: "Quando il risolutore non riesce a dimostrare l'obbligo di prova — una guida diagnostica."
locale: "it"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/it/docs/cookbook/smt-debug"
---

# Debug dei fallimenti SMT {#debugging-smt-failures}

Hai aggiunto `@verify(formal)` a una funzione, il compilatore segnala che il
risolutore non riesce a dimostrare la postcondizione e non sai perché. Questa
pagina è la tua guida operativa.

## Avvio rapido {#quick-start}

Confronta un controesempio di fallimento con una postcondizione `@verify(formal)`
corretta (`result >= 0`) che viene dimostrata in modo pulito da SMT:

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### I quattro stati {#the-four-states}

| Il risolutore risponde | Significato | Cosa fare |
|---|---|---|
| `unsat` | l'obbligo è vero | nulla — la compilazione procede |
| `sat` + controesempio | **falso** — l'obbligo può essere violato | correggi il codice o indebolisci il contratto |
| `unknown` | non decide in tempo / troppo complesso | rendi l'obbligo più semplice |
| timeout | non ha terminato entro `solver_timeout_ms` | semplifica o aumenta il budget |

### Leggere il controesempio {#read-the-counter-example}

`verum verify` stampa un report per funzione anziché una diagnostica
ancorata al sorgente. Ad esempio, la verifica di
`fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` produce:

```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Non c'è alcuna riga sorgente né un cursore di posizione — il controesempio è
un elenco piatto di binding sotto `Counterexample:`, ed è l'input violante
*più debole* trovato dal risolutore verificando la funzione in modo simbolico,
non necessariamente un valore legato a uno specifico punto di chiamata. Per un
obbligo in stile `push` leggeresti la stessa struttura, con i campi di `self`
e il valore inserito al posto di `result`/`x`.

Spesso il controesempio rivela un caso limite che non avevi considerato
(overflow, collezione vuota, NaN).

### Flag diagnostici {#diagnostic-flags}

Chiedi al dimostratore di raccontare ciò che ha fatto:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

Ogni riga indica il nome della tattica, il goal affrontato e l'esito; un'istruzione
`apply` riporta inoltre come è stato istanziato il lemma e, in caso di
fallimento, entrambi i lati dell'unificazione. Questo distingue i due
fallimenti che dall'esterno sembrano identici: un goal che è *difficile* e un
goal che è *non vincolato* perché il suo predicato non è mai stato riflesso.

Usa `verum verify --dump-smt <DIR>` per salvare le query SMT-LIB generate per
l'ispezione offline e `--check-smt-formula <FILE>` per rieseguire una singola query.

Cronometra ciascun obbligo:

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### Guida operativa — «il risolutore non riesce a dimostrare un obbligo vero» {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. È davvero vero? {#1-is-it-actually-true}

Ovvio ma essenziale. Traccia a mano; scrivi un property test:

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

Se il property test trova un controesempio, l'affermazione è falsa.

#### 2. Invariante mancante {#2-missing-invariant}

Per i cicli: le clausole `invariant` devono implicare la postcondizione
quando combinate con la condizione di uscita. Omissioni comuni:

- Limiti della variabile di ciclo (`0 <= i && i <= n`).
- Invarianti dell'accumulatore (`sum == i * (i+1) / 2`).
- Invarianti strutturali (`xs.iter().take(i).all(|x| pred(x))`).

Scrivi lo stato post-ciclo come congiunzione; ogni termine della congiunzione
necessita di un supporto esplicito da parte di un invariante.

#### 3. `decreases` mancante {#3-missing-decreases}

La terminazione dei cicli non viene dimostrata automaticamente per cicli
complessi. Fornisci una clausola esplicita `decreases measure;`.

#### 4. Problemi con i quantificatori {#4-quantifier-trouble}

`forall x: Int. P(x)` — non limitato — costringe il risolutore a sintetizzare
istanziazioni. Limitalo:

```verum
forall i in 0..n. P(i)               // ha limiti
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. Aritmetica non lineare {#5-nonlinear-arithmetic}

I diversi adattatori di risolutore variano nella loro forza sul calcolo non
lineare. Il router delle capability instrada già i goal non lineari verso
l'adattatore più capace disponibile, ma se non basta, intensifica la strategia:

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` aggiunge una sintesi più profonda degli invarianti al
portfolio SMT formale, e `@verify(reliable)` verifica in modo incrociato i
verdetti tra più adattatori. Altrimenti, fornisci lemmi che linearizzino il
ragionamento.

#### 6. L'helper non è stato riflesso {#6-the-helper-never-reflected}

Se il predicato chiama un helper, tale helper deve soddisfare i requisiti per la
riflessione (puro, singola espressione, parametrizzato). Altrimenti il risolutore
vede una funzione non interpretata che non può espandere — e il goal risulta
non vincolato anziché difficile. Gli avvisi di riflessione indicano la foglia
che ha fallito.

Vedi [Funzioni logiche](/it/docs/cookbook/logic-functions).

#### 7. Troppi obblighi in una sola funzione {#7-too-many-obligations-in-one-function}

Dividi la funzione. Ogni obbligo viene risolto indipendentemente; goal più
piccoli sono più facili da dimostrare.

### Guida operativa — «il risolutore va in timeout» {#playbook-solver-times-out}

1. **Aumenta il budget** (temporaneamente, per capire se è un problema di
   limite rigido):

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **Semplifica il corpo**. Estrai i calcoli intermedi in funzioni helper
   dotate dei propri contratti. Suddividi le postcondizioni congiuntive.

3. **Intensifica la strategia**:

   ```verum
   @verify(thorough)    // portfolio SMT formale + verifica completa degli invarianti
   @verify(reliable)    // accordo tra risolutori su più adattatori
   @verify(certified)   // certificato di prova riverificato dal proof kernel
   ```

   Il router delle capability instrada già i goal non lineari / su stringhe /
   a modello finito verso l'adattatore più capace disponibile e i goal
   LIA / bitvector / array verso quello più economico, quindi non hai bisogno
   di fissare manualmente un backend — intensificare la strategia è la leva
   giusta.

4. **Fornisci suggerimenti induttivi**:

   ```verum
   // Dimostra un lemma separatamente; usalo dentro la dimostrazione principale.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **Usa `assume` solo come premessa `unsafe` di ultima istanza** (preferisci
   sempre un `lemma` dimostrato o un `assert(...)` verificato quando è
   possibile — un `assume` falso è comportamento indefinito a runtime):

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: l'invariante del chiamante garantisce `condition_that_holds` qui.
   unsafe { assume(condition_that_holds); }
   // ... resto della funzione ...
   ```

### Guida operativa — «il controesempio è strano» {#playbook-counter-example-is-weird}

«Strano» di solito significa una di queste cose:

- **Overflow di interi**: `Int` è a 64 bit; il controesempio può coinvolgere
  valori vicini a `Int.MAX`. Aggiungi limiti espliciti.
- **NaN / infinito**: i float ammettono NaN che è ≠ da qualsiasi valore.
  Usa una guardia `is_finite()`.
- **Collezione vuota**: le dimensioni nulle rompono molti invarianti. Aggiungi
  un raffinamento `self.len() > 0` oppure gestisci il caso vuoto.
- **Campo ghost**: un campo il cui valore non è vincolato. Aggiungi un
  invariante che lo colleghi allo stato osservabile.

### Guida operativa — «disaccordo tra risolutori» {#playbook-solver-disagreement}

Con `@verify(reliable)` più adattatori di risolutore verificano lo stesso
obbligo e devono concordare. Se due restituiscono verdetti contrastanti, si
tratta di un potenziale bug del risolutore anziché di un difetto nel tuo
codice. Azione:

1. **Ispeziona le query grezze e la traccia del protocollo** con
   `verum verify --dump-smt <DIR>` e `verum verify --solver-protocol`.
2. **Controlla eventuali timeout** — a volte `unknown` sotto limiti di risorse
   emerge in modo diverso tra i vari adattatori.
3. **Segnala il bug** con la riproduzione minimale — sia a Verum sia al
   manutentore a monte del risolutore.

### Consigli generali {#general-tips}

- **Inizia in piccolo**: verifica completamente una funzione breve prima di
  aggiungere `@verify(formal)` a tutto il progetto.
- **Dimostrazione incrementale**: dimostra le sotto-proprietà come `lemma` con
  nome che il teorema principale possa invocare con `apply`.
- **Consapevolezza della cache**: se modifichi solo il corpo e il risolutore
  improvvisamente segnala errori, prova `verum smt-stats --reset`.
- **Stampa informazioni di debug**: esegui `VERUM_TRACE_PROOFS=1 verum verify <file>`
  per tracce della ricerca di tattiche, `verum verify --solver-protocol <file>`
  per registrare ogni comando e risposta del risolutore (`[→]` / `[←]`) su
  stderr, oppure `verum verify --profile-obligation --function <name> <file>`
  per cronometrare ogni clausola di contratto su una singola funzione.

### Vedi anche {#see-also}

- **[Verifica → Instradamento SMT](/it/docs/verification/smt-routing)** —
  quale risolutore gestisce cosa.
- **[Verifica → Dimostrazioni](/it/docs/verification/proofs)** — quando SMT
  non basta, scrivi una dimostrazione.
- **[Architettura → Pipeline di verifica](/it/docs/architecture/verification-pipeline)**
  — architettura interna del sottosistema di verifica SMT.
