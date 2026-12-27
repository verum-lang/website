---
sidebar_position: 12
title: Redazione delle prove
description: "Documentazione di Verum: Redazione delle prove."
locale: "it"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/it/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Redazione di prove senza attrito {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` è l'interfaccia IDE / REPL / CI per il **motore
di suggerimento classificato delle tattiche** di Verum. Dati il nome
di un teorema, la descrizione di un goal focalizzato e un elenco di
lemmi disponibili, produce suggerimenti classificati per il passo
successivo con motivazioni, punteggi e categorie — gli stessi identici
dati che l'IDE mostra quando si passa con il cursore su un goal di
prova aperto.

## Avvio rapido {#quick-start}

Un file eseguibile con un lemma limitato e un teorema i cui goal aperti possono essere passati direttamente a `verum proof-draft`:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## Modello mentale {#mental-model}

Uno stato di prova focalizzato comprende:

- Un **goal** — la proposizione che si sta cercando di dimostrare in
  questo momento.
- Un **nome di teorema** — il proprietario del corpo della prova, usato
  per l'attribuzione diagnostica.
- Un insieme di **lemmi disponibili** nello scope, ciascuno con nome,
  firma e provenienza (`core` / `corpus` / locale al progetto).

Il motore di suggerimento proietta questo stato in un elenco
classificato di **suggerimenti**. Ogni suggerimento contiene:

- `snippet` — un'invocazione di tattica pronta all'uso (ad es. `apply succ_pos`).
- `rationale` — giustificazione su una sola riga.
- `score` — verosimiglianza in `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

La CLI è il livello di trasporto: l'editor, lo script di build o la
shell la invoca e legge l'output strutturato. Gli stessi suggerimenti
compaiono nei pannelli hover dell'IDE, negli elenchi di azioni sul
codice e negli elementi di completamento.

## Sottocomando {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Il flag `--lemma` è ripetibile e usa `:::` come separatore multi-componente
(scelto per evitare collisioni con identificatori, tipi e qualsiasi
metacarattere comune della shell):

```text
--lemma name:::signature[:::lineage]

  name      — stable identifier (the name you'd cite via `apply name`)
  signature — pretty-printed type / proposition rendering
  lineage   — provenance tag, defaults to "corpus" if absent
```

Esempio:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` tronca l'elenco classificato (valore predefinito 5). `--format json`
emette un payload strutturato adatto all'integrazione con l'IDE:

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## Contratto di classificazione {#ranking-contract}

Il motore predefinito segue tre regole:

1. **L'unificazione diretta vince.** Un lemma la cui conclusione
   corrisponde strutturalmente al goal ottiene il punteggio 1.0 ed è
   classificato per primo.
2. **I goal a forma di Π offrono `intro`.** Quando il goal è un
   quantificatore o un'implicazione, il motore propone il passo di
   navigazione corrispondente (`intro h`, `witness e`, ecc.) con
   punteggio ≥ 0.6.
3. **Fallback sempre garantito.** Anche quando non esiste alcuna
   corrispondenza diretta, il motore emette tattiche candidate di
   fallback (`apply auto;` a 0.20, `apply lia;` a 0.18 e `apply decide;`
   a 0.16) affinché l'utente non riceva mai un elenco vuoto.

I suggerimenti con punteggio zero vengono filtrati: i lemmi le cui
firme non condividono alcun elemento strutturale con il goal vengono
scartati (nessun ingombro di `apply unrelated_lemma;`).

## Contratto di validazione — `verum proof-draft` {#validation-contract}

Il gestore valida gli input in anticipo e segnala errori chiari e
azionatevi immediatamente:

| Regola | Messaggio di errore |
|---|---|
| `--theorem` vuoto | `--theorem must be non-empty` |
| `--goal` vuoto | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` diverso da `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` malformato (senza `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| componente `name` di `--lemma` vuoto | `--lemma name component must be non-empty` |
| componente `signature` di `--lemma` vuoto | `--lemma signature component must be non-empty` |

Ogni regola produce un codice di uscita diverso da zero, così le
pipeline CI possono fare affidamento sul contratto.

## Integrazione tipica negli IDE {#typical-ide-integration}

Un semplice ciclo shell richiamato dall'hook «mostra suggerimenti» di
qualsiasi editor:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

Il caching per singolo IDE è a carico del consumer; la CLI in sé è
stateless.

## Usare i suggerimenti nelle proprie prove {#using-suggestions-in-your-proofs}

Quando l'IDE restituisce un elenco classificato, il flusso di lavoro
naturale consiste nell'applicare il primo suggerimento al corpo aperto
della prova e ripetere:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // suggerimento #1: apply succ_pos;
        apply succ_pos
    };
```

Se il suggerimento #1 non chiude il goal, il motore ha operato sullo
stato **originale** — invocare nuovamente `verum proof-draft` sul nuovo
goal prodotto dalla prova parziale. La maggior parte delle integrazioni
IDE si aggiorna automaticamente a ogni battuta.

## Comporre motori di suggerimento personalizzati {#composing-custom-suggestion-engines}

La CLI `verum proof-draft` esegue `DefaultSuggestionEngine`. Le
integrazioni per librerie e IDE possono implementare e comporre
ulteriori backend `verum_verification::proof_drafting::SuggestionEngine`
— come un adattatore di proposta o un matcher fuzzy di ricerca nel
registro — unendo e riclassificando i rispettivi elenchi `Suggestion`
per punteggio prima di presentarli all'utente.

## Riferimenti incrociati {#cross-references}

- **[Catalogo delle tattiche](/it/docs/tooling/tactic-catalogue)** —
  la superficie di combinatori sottostante su cui si basa ogni
  suggerimento.
- **[Riparazione delle prove](/it/docs/tooling/proof-repair)** — quando
  un goal *fallisce*, chiedere al motore di riparazione correzioni
  strutturate e classificate.
- **[Verifica → DSL delle tattiche](/it/docs/verification/tactic-dsl)**
  — la sintassi degli script di prova in cui vengono compilati i
  suggerimenti.
- **[Verifica → prove](/it/docs/verification/proofs)** — grammatica
  completa del corpo delle prove e modello di esecuzione.
