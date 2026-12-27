---
sidebar_position: 13
title: Riparazione delle prove
description: "Documentazione di Verum: Riparazione delle prove."
locale: "it"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/it/docs/tooling/proof-repair"
---

# `verum proof-repair` — Suggerimenti di riparazione strutturati {#verum-proof-repair-structured-repair-suggestions}

Quando il kernel rifiuta un termine o il type checker fallisce su
un'obbligazione, gli strumenti a valle (IDE / REPL / CLI) hanno bisogno
di qualcosa in più di un semplice messaggio di errore: servono
**suggerimenti di riparazione azionabili** classificati per
verosimiglianza, con indicazioni su teoremi correlati, link diretti
alla documentazione e campi strutturati adatti alle azioni sul codice
dell'IDE.

`verum proof-repair` è l'interfaccia CLI per questo motore.

## Avvio rapido {#quick-start}

Una funzione verificata che mostra la precondizione rafforzata suggerita da `verum proof-repair` quando la verifica di un contratto di sottrazione fallisce:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## Modello mentale {#mental-model}

Un fallimento di prova o del kernel viene classificato come uno di nove
**tipi di fallimento** tipizzati:

| Tipo | Causa |
|---|---|
| `refine-depth`  | K-Refine rifiutato: la comprensione con restrizione di profondità non soddisfa `dp(P) < dp(A) + 1`. |
| `positivity`    | K-Pos rifiutato: violazione di positività stretta in un tipo induttivo. |
| `universe`      | K-Univ rifiutato: inconsistenza del livello di universo. |
| `fwax-not-prop` | K-FwAx rifiutato: il corpo dell'assioma di framework non è in `Prop`. |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit rifiutato: fallimento dell'identità di andata e ritorno. |
| `type-mismatch` | Unificazione dei tipi fallita. |
| `unbound-name`  | Riferimento a nome non associato. |
| `apply-mismatch`| La firma del target di `apply` non corrisponde al goal. |
| `tactic-open`   | La tattica ha restituito `Open` — non è riuscita a chiudere l'obbligazione. |

Per ciascun tipo il motore emette 1–4 **suggerimenti di riparazione**
classificati. Ogni suggerimento contiene:

- `snippet` — frammento di codice pronto all'uso (applicato dall'IDE come azione sul codice).
- `rationale` — giustificazione su una sola riga.
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`.
- `score` — verosimiglianza in `[0, 1]`.
- `doc_link` — URI di riferimento simbolico opzionale (`null` se omesso).

## Sottocomando {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` è ripetibile. I campi richiesti per ciascun tipo vengono
validati in anticipo e il messaggio di errore indica la chiave mancante.

### Schema dei campi per tipo {#field-schema-per-kind}

| Tipo | Chiavi `--field` richieste |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (deve essere `unit` o `counit`) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Esempi {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="URI doc_link segnaposto"}
Le stringhe `doc_link` emesse da `DefaultRepairEngine` (ad esempio
`https://docs.verum.lang/kernel/k-refine`) sono URI simbolici di riferimento
alle regole anziché URL web attivi su questo sito. Per la documentazione
effettiva delle regole del kernel di Verum, vedi
[Verifica → Kernel fidato](/it/docs/verification/trusted-kernel).
:::

## Contratto di validazione — `verum proof-repair` {#validation-contract}

| Regola | Messaggio di errore |
|---|---|
| `--kind` sconosciuto | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| `--field` richiesto mancante | `--kind X requires --field <key>=<value>` |
| `--field` malformato (senza `=`) | `--field must be 'key=value', got '...'` |
| chiave `--field` vuota | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` diverso da `plain`/`json` | `--format must be 'plain' or 'json'` |

## Contratto di classificazione {#ranking-contract}

I suggerimenti sono ordinati per punteggio decrescente; i pareggi
vengono risolti in base all'ordine sorgente. Ogni tipo produce ≥ 1
suggerimento, così i consumer IDE non ricevono mai un elenco vuoto.

## Catalogo dei suggerimenti per tipo {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine rifiuta il raffinamento con restrizione di profondità quando
la profondità modale del predicato non è strettamente inferiore alla
profondità del tipo portante + 1. La riparazione propone:

1. **Ridurre la profondità del predicato** (punteggio 0.85,
   `has_placeholders`) — la soluzione di principio; riformulare il
   predicato affinché soddisfi `dp(P) < dp(A) + 1`.
2. **Attivare K-Refine-omega** (punteggio 0.45, `speculative`) —
   quando la profondità finita è realmente troppo restrittiva,
   richiedere la regola di profondità a valori ordinali tramite
   `@require_extension(vfe_7)`.

### `positivity` {#positivity}

K-Pos rifiuta la ricorsione non strettamente positiva (Berardi 1998
deriva `False` da qualsiasi occorrenza negativa).

1. **Riposizionare il riferimento ricorsivo** (punteggio 0.9,
   `has_placeholders`) — spostare il tipo ricorsivo in una posizione
   strettamente positiva (a destra di ogni freccia, mai all'interno di
   un argomento di tipo funzione).
2. **Dichiara il tipo coinduttivo** (punteggio 0.35, `speculative`) —
   se si desidera un'autoriferimento produttivo (anziché ben fondato),
   usa la parola chiave `coinductive` (`type T is coinductive { ... };`)
   anziché una dichiarazione induttiva.

### `universe` {#universe}

K-Univ richiede che l'universo sorgente sia ≤ di quello atteso.

1. **Aggiungere una risalita esplicita di universo** (punteggio 0.8) —
   avvolgere in `Lift<T>(_)` o annotare il tipo per aumentare il livello
   di universo.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx ammette solo corpi di assiomi di framework tipizzati `Prop`.
Qualsiasi altra cosa consentirebbe agli utenti di postulare funzioni
computabili arbitrarie.

1. **Riformula come predicato a valori `Prop`**, oppure
2. **Usa un normale binding definizionale** (`fn`, `const` o `type`)
   anziché una dichiarazione `axiom` se desideri una definizione
   computabile. (Nota: il frammento di commento grezzo emesso da
   `DefaultRepairEngine` usa `@def` come abbreviazione discorsiva; Verum
   non ha alcun attributo `@def`.)

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit impongono l'identità di andata e ritorno α ⊣ ε.

1. **Verificare l'identità di andata e ritorno** (punteggio 0.7) —
   controllare `alpha_of(epsilon(α)) ≡ α` (o il duale sul lato counit)
   a meno di equivalenza di gauge.

### `type-mismatch` {#type-mismatch}

Il tipo inferito e il tipo atteso differiscono.

1. **Aggiungere una conversione / coercizione esplicita** (punteggio
   0.75) oppure correggere il termine circostante.

### `unbound-name` {#unbound-name}

L'identificatore citato non si risolve nello scope corrente.

1. **Aggiungere un `mount`** (punteggio 0.8) — `mount <module>.{name};`.
2. **Interroga `verum proof-draft`** (punteggio 0.5, `speculative`) per
   candidati classificati di lemmi/tattiche usando
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`
   (nota: il frammento di commento grezzo emesso da `DefaultRepairEngine`
   stampa un suggerimento segnaposto `verum proof-draft --suggest`, che non
   è un flag CLI valido; vedi
   [Stesura delle prove](/it/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

La conclusione del lemma applicato non si unifica con il goal corrente.

1. **Istanziare il lemma con argomenti espliciti** (punteggio 0.78,
   `has_placeholders`) — vedere `apply X with [a, b]`.
2. **Ripiegare su `apply auto;`** (punteggio 0.35, `maybe_incorrect`) —
   la ricerca SMT in portafoglio può scaricare il goal automaticamente.

### `tactic-open` {#tactic-open}

La tattica non è riuscita a chiudere il goal; concatenare alternative o
passare a una prova manuale.

1. **Concatenare una strategia più rigorosa** (punteggio 0.55,
   `speculative`) — `apply <tactic> || apply auto || apply lia`.

## Integrazione tipica negli IDE {#typical-ide-integration}

```bash
# Quando un'esecuzione di verify fallisce per rifiuto di una regola del
# kernel, l'IDE invoca la CLI con i dati strutturati del fallimento e
# mostra i principali suggerimenti come azioni sul codice.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Ogni suggerimento contiene un campo `doc_link` (`null` oppure un URI
simbolico di riferimento alla regola) insieme a `snippet`, `rationale`,
`applicability` e `score` per il rendering delle azioni sul codice nell'IDE.

## Comporre motori di riparazione personalizzati {#composing-custom-repair-engines}

Motori locali al progetto si integrano accanto al catalogo predefinito
— adattatori di riparazione basati su LLM, adattatori consapevoli del
corpus MSFS, cataloghi di scorciatoie locali al progetto. La superficie
CLI rimane la stessa; i suggerimenti uniti vengono riclassificati per
punteggio, risolvendo i pareggi in base all'ordine sorgente.

## Ambito di invocazione {#future-integration}

`verum proof-repair` accetta esplicitamente dalla riga di comando
`--kind` e input strutturati `--field key=value` ed emette suggerimenti
di riparazione classificati in testo semplice o JSON versionato
(`schema_version: 1`). Le integrazioni IDE e gli script di
automazione invocano direttamente il comando utilizzando i metadati di
fallimento estratti dalla diagnostica del compilatore o della verifica,
anziché tramite proiezione automatica inline dentro `verum verify`.

## Riferimenti incrociati {#cross-references}

- **[Verifica → controesempi](/it/docs/verification/counterexamples)**
  — quando SMT restituisce SAT, il modello costituisce il dettaglio
  del fallimento; questo motore di riparazione è il complemento
  *costruttivo*.
- **[Catalogo delle tattiche](/it/docs/tooling/tactic-catalogue)** —
  molti snippet di riparazione citano l'invocazione di una tattica
  (`apply auto;`, `mount X;`); il catalogo è la fonte di verità per
  le forme delle tattiche.
- **[Riferimento → glossario](/it/docs/reference/glossary)** —
  collegamento incrociato alle descrizioni dei codici di errore.
