---
sidebar_position: 18
title: REPL per le prove
description: "Documentazione di Verum: REPL per le prove."
locale: "it"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/it/docs/tooling/proof-repl"
---

# `verum proof-repl` — REPL per prove dal vivo con feedback passo passo {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` è un driver batch non interattivo per la macchina a
stati della REPL delle prove. Consente di applicare tattiche, navigare
con annulla / ripeti, richiedere suggerimenti e produrre l'albero delle
prove risultante in formato Graphviz DOT — tutto dalla shell, con
feedback completo di livello kernel a ogni passo.

È progettato per tre tipi di pubblico:

- **Matematici** che elaborano una prova passo dopo passo in un file
  di script, eseguendone il replay in modo deterministico.
- **Integrazioni IDE / TUI** (il consumer di produzione naturale) che
  incorporano la stessa macchina a stati e la espongono come pannello.
- **Script CI** che fissano trascrizioni di prova come test di
  regressione.

## Avvio rapido {#quick-start}

Un piccolo lemma aritmetico e un controllo eseguibile pronti per l'esecuzione passo passo in `verum proof-repl`:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## Modello mentale {#mental-model}

Una sessione REPL comprende tre elementi:

1. Un **teorema** (nome + proposizione focalizzata) e uno **scope di
   lemmi** che il kernel checker usa per validare i passi `apply NAME`.
2. Uno **stack della cronologia** delle tattiche accettate — ogni
   `apply` esegue un push in caso di successo. `undo` sposta l'elemento
   in cima in uno stack di redo; un nuovo `apply` dopo `undo` svuota lo
   stack di redo.
3. Un **albero delle prove** — il grafo aciclico diretto dei passi
   accettati, adatto alla visualizzazione in Graphviz DOT.

Ogni comando produce una risposta tipizzata contenente lo snapshot del
nuovo stato più il verdetto del passo (Accepted / Rejected con causa /
NoOp / Hints / Tree). I passi rifiutati **non mutano lo stato** — il
contratto fail-closed LCF viene mantenuto in toto.

La sessione CLI batch (`DefaultReplSession`) valida ogni passo di
tattica tramite `PatternKernelChecker` (verificando le forme canoniche
delle tattiche e risolvendo `apply NAME` rispetto allo scope `--lemma`
fornito). La scarica semantica completa della prova viene eseguita da
`verum verify` e `verum elaborate-proof`.

## Riferimento dei sottocomandi {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Esegue una sequenza di comandi REPL in modo non interattivo. I comandi
provengono da un file (`--commands`) e/o da flag `--cmd` ripetuti; i
due flussi vengono concatenati nell'ordine della CLI (prima il file,
poi quelli inline).

#### Sintassi dello script di comandi {#command-script-syntax}

Un comando per riga. Le righe vuote e i commenti `#` vengono ignorati.

| Riga | Comando |
|---|---|
| `apply <tactic>` (o `<tactic>` nudo) | Applica una tattica. |
| `undo` | Annulla l'ultimo passo accettato. |
| `redo` | Riapplica il passo annullato più di recente. |
| `status` | Stampa lo snapshot dei goal aperti. |
| `show-goals` | Equivale a `status` (alias). |
| `show-context` | Equivale a `status` (ipotesi + lemmi nello scope). |
| `visualise` (o `visualize`) | Esegue il rendering dell'albero delle prove corrente in formato DOT. |
| `hint` | Fino a 5 suggerimenti classificati per il passo successivo. |
| `hint <N>` | Fino a `N` suggerimenti. |
| `# anything` | Commento, ignorato. |

Le righe nude che non corrispondono a una parola chiave vengono
trattate come `apply <line>` per ergonomia — `intro` e `apply intro`
sono equivalenti.

#### Output semplice {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### Output JSON {#json-output}

Il payload strutturato è adatto al consumo da parte di IDE / CI:

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### Codice di uscita {#exit-code}

`batch` esce con codice diverso da zero su **qualsiasi rifiuto del
kernel** — questo è il contratto adatto alla CI: una regressione che
rompe una trascrizione precedentemente accettata fa fallire la build.

### `tree` {#tree}

Applica una sequenza di flag `--apply <STEP>` ed emette l'albero delle
prove risultante come Graphviz DOT. Equivalente nello spirito a `batch`
con tutti i comandi `apply` seguiti da un `visualise` finale, ma
emette solo il DOT — nessuna trascrizione, nessun riepilogo. Si può
inviare in pipe a Graphviz:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Codice di uscita diverso da zero su qualsiasi rifiuto del kernel.

## Contratto di validazione — `verum proof-repl batch` {#validation-contract}

| Regola | Errore |
|---|---|
| `--theorem` vuoto | `--theorem must be non-empty` |
| `--goal` vuoto | `--goal must be non-empty` |
| `--format` diverso da `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` malformato (senza `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| nome o firma di `--lemma` vuoti | `--lemma name + signature must be non-empty` |
| `apply` nudo senza tattica | `line <N>: apply: tactic must be non-empty` |
| Errore di sintassi nello script di comandi | `line <N>: <error>` |
| Qualsiasi rifiuto durante `batch` | uscita diversa da zero, ``REPL rejected `<tactic>`: <reason>`` |
| Qualsiasi rifiuto durante `tree` | uscita diversa da zero, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Scope dei lemmi {#lemma-scope}

Il flag `--lemma name:::signature[:::lineage]` rispecchia l'interfaccia
**[redazione delle prove](/it/docs/tooling/proof-drafting)**: ogni
lemma nello scope è riconosciuto dal kernel checker come un target
valido per `apply NAME`. La provenienza predefinita è `repl`.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## Il formato DOT dell'albero delle prove {#the-proof-tree-dot-format}

Ogni passo accettato diventa un nodo; gli archi concatenano i
successori:

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

Inviare in pipe a `dot -Tsvg` / `dot -Tpng` per la visualizzazione; il
grafo renderizzato può essere incorporato nell'output dell'auto-paper
(vedere **[Generatore auto-paper](/it/docs/tooling/auto-paper)**).

## Utilizzo in CI {#ci-usage}

Fissare una trascrizione di prova affinché una modifica futura al
corpus emerga immediatamente:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Qualsiasi regressione a livello di kernel o ridenominazione di un target
di `apply` produce un codice di uscita diverso da zero, facendo fallire
la build. Il file `.repl` è uno script di prova leggibile dall'uomo —
facile da confrontare con `diff`, facile da revisionare.

## Riepilogo del modello mentale {#mental-model-summary}

- Una sessione REPL percorre lo stack dei goal aperti dal teorema
  iniziale fino allo stack vuoto, un `apply` alla volta.
- Ogni comando produce una risposta tipizzata (Accepted / Rejected /
  Undone / Redone / NoOp / Hints / Tree / Status / Error).
- Lo stack della cronologia (con supporto per redo) rende economica
  l'esplorazione interattiva: annullare un passo sbagliato, provarne uno
  diverso.
- L'albero delle prove registra ogni passo accettato per la
  visualizzazione e la documentazione.
- `batch` è il driver non interattivo; la TUI interattiva è un consumer
  separato della stessa macchina a stati.

## Riferimenti incrociati {#cross-references}

- **[Catalogo delle tattiche](/it/docs/tooling/tactic-catalogue)** — la
  superficie di combinatori che ogni tattica deve rispettare.
- **[Redazione delle prove](/it/docs/tooling/proof-drafting)** — quando
  ci si blocca su un goal, il comando `hint` della REPL utilizza lo
  stesso motore di suggerimento.
- **[Riparazione delle prove](/it/docs/tooling/proof-repair)** — quando
  un passo fallisce, il motore di riparazione produce correzioni
  strutturate e classificate.
- **[Protocollo di tattiche LLM](/it/docs/tooling/llm-tactic)** — il
  ciclo fail-closed in stile LCF che consente agli LLM di proporre
  tattiche; il kernel checker della REPL è la stessa interfaccia.
- **[Generatore auto-paper](/it/docs/tooling/auto-paper)** — ogni
  teorema renderizzato può incorporare il proprio albero delle prove
  (DOT) per la bozza dell'articolo.
