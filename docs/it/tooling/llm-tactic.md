---
sidebar_position: 17
title: Protocollo delle tattiche LLM
description: "Documentazione di Verum: Protocollo delle tattiche LLM."
locale: "it"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/it/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — Propositore di prove LLM fail-closed in stile LCF {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum è il primo assistente di prova in cui il supporto di un LLM è
garantito corretto *per costruzione*. Un LLM può proporre sequenze di tattiche
per qualsiasi goal, ma la proposta viene **sempre ricontrollata dal
kernel** prima di essere acquisita. Se il kernel rifiuta anche un solo
passaggio, la proposta viene scartata e il registro di audit registra il
rifiuto.

L'LLM non aggira mai il kernel. Questo è il principio LCF,
generalizzato: ogni termine viene verificato dal kernel indipendentemente da
chi o cosa lo abbia proposto.

## Avvio rapido {#quick-start}

Un obiettivo aritmetico verificato la cui trascrizione di prova può essere proposta, verificata tramite audit e rieseguita attraverso `verum llm-tactic`:

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## Modello mentale {#mental-model}

Il protocollo si compone di quattro elementi:

1. **Riepilogo del goal** — una proiezione tipizzata dello stato di prova
   focalizzato (nome del teorema + proposizione + ipotesi + lemmi nello
   scope + cronologia recente delle tattiche + assiomi di framework nello scope).
2. **Adattatore LLM** — propone una sequenza di tattiche per il goal.
   Restituisce l'id del modello + un hash del prompt + un hash del
   completamento + la sequenza di tattiche analizzata.
3. **Verificatore del kernel** — ricontrolla ogni passaggio proposto rispetto al
   goal. Fail-closed: qualunque passaggio che il verificatore non possa *dimostrare* valido
   viene rifiutato.
4. **Registro di audit** — log di eventi in sola aggiunta indicizzato per id del modello +
   hash del prompt + hash del completamento, affinché ogni prova sia riproducibile
   a partire dal log.

`verum llm-tactic propose` orchestra un intero turno del protocollo
end-to-end.

## Riferimento dei sottocomandi {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

Esegue un turno: chiede all'adattatore configurato una sequenza di tattiche;
ricontrolla ogni passaggio tramite il gate; emette il verdetto. Passando
`--hint <TEXT>` si esegue l'adattatore `echo` (etichettato con `--model`,
il cui valore predefinito è `mock`); omettendo `--hint` si esegue l'adattatore `mock`
con la sua sequenza predefinita (`intro`, `auto`).

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

Una proposta non valida:

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

(Il rifiuto da parte del kernel produce un codice di uscita diverso da zero; la CI lo intercetta
automaticamente.)

### `audit-trail` {#audit-trail}

Legge ogni evento registrato su disco:

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

Ogni evento trasporta **model_id + prompt_hash + completion_hash** in modo che
la prova sia riproducibile: rieseguendo l'adattatore con lo stesso prompt
si dovrebbe ottenere lo stesso completamento, che il kernel ricontrolla in modo identico.

### `models` {#models}

Elenca gli adattatori disponibili:

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## I quattro tipi di evento {#the-four-event-kinds}

Ogni turno del protocollo produce 1–2 eventi di audit:

| Evento | Quando |
|---|---|
| `LlmInvoked` | L'adattatore è stato interrogato e ha restituito una proposta (indipendentemente dall'esito del kernel). |
| `KernelAccepted` | Il kernel ha ricontrollato con successo ogni passaggio. |
| `KernelRejected` | Il kernel ha rifiutato almeno un passaggio (contiene `failed_step_index` + `reason`). |
| `ProtocolError` | L'adattatore stesso ha generato un errore (trasporto / configurazione / rifiuto). |

I turni riusciti emettono `LlmInvoked` + `KernelAccepted`. I turni rifiutati
emettono `LlmInvoked` + `KernelRejected`. I fallimenti dell'adattatore emettono
soltanto `ProtocolError`.

## Contratto di validazione — `verum llm-tactic propose` {#validation-contract}

| Regola | Errore |
|---|---|
| `--theorem` vuoto | `--theorem must be non-empty` |
| `--goal` vuoto | `--goal must be non-empty` |
| `--format` diverso da `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` malformato (senza `:::`) | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` nome o firma vuoti | `--lemma name + signature must be non-empty` |
| `--hyp` malformato (senza `:`) | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` nome o tipo vuoti | `--hyp name + type must be non-empty` |
| Il kernel ha rifiutato la proposta | uscita diversa da zero, `kernel rejected the LLM proposal` |

## Persistenza {#persistence}

Per impostazione predefinita il registro di audit rimane in memoria per la durata di una singola
chiamata a `propose`. Passare `--persist` per scrivere gli eventi su disco:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Senza `--audit`, il percorso predefinito è
`target/.verum_cache/llm-proofs.jsonl` (relativo alla directory
del manifest del progetto).

## Il contratto fail-closed {#the-fail-closed-contract}

L'invariante fondamentale del protocollo: **il verdetto del kernel fa
fede**. Qualunque cosa proponga l'LLM, qualunque cosa riporti
il registro di audit, l'unico modo per acquisire una sequenza di tattiche nel
corpo della prova è che il kernel accetti ogni singolo passaggio.

Ciò significa:

- Un LLM difettoso (che allucina tattiche inesistenti) produce sempre
  eventi `KernelRejected`. Il corpo della prova rimane invariato.
- Un adattatore malevolo (che tenta di iniettare `apply axiom_of_choice` per
  dimostrare `False`) non può riuscire a meno che `axiom_of_choice` non sia già
  una citazione di framework legittima nello scope — nel qual caso l'utente
  è responsabile di tale fiducia.
- Un guasto di rete (LLM cloud non raggiungibile) produce un evento
  `ProtocolError`. Il corpo della prova rimane invariato; l'utente
  può riprovare o cambiare adattatore.

In ogni modalità di guasto, **il kernel è la fonte di verità**.

### Confine di controllo {#checking-boundary}

Nella CLI, `verum llm-tactic propose` esegue `PatternKernelChecker`
da `verum_verification::llm_tactic`, che valida la testa della tattica di ciascun
passaggio rispetto al catalogo canonico delle tattiche e verifica che
ogni target `apply NAME` compaia nell'elenco `--lemma` fornito.
I consumer di libreria e compilatore che dispongono di un
`verum_kernel::AxiomRegistry` attivo possono usare `KernelInferChecker` per imporre
la risoluzione di `apply NAME` attestata dal kernel rispetto ad assiomi e
definizioni registrati; la scarica semantica completa delle prove avviene tramite
`verum verify` e `verum elaborate-proof`.

## Locale vs. cloud {#local-vs-cloud}

La CLI include attualmente due adattatori di riferimento (`mock` per
esecuzioni di test deterministiche ed `echo` per sequenze fornite manualmente
tramite `--hint`). Adattatori esterni locali on-device o HTTP remoti
si integrano tramite la stessa interfaccia Rust `verum_verification::llm_tactic::LlmTacticAdapter`
e passano attraverso lo stesso ricontrollo `KernelGate` e la stessa
registrazione JSONL `AuditTrail` (`model_id`, `prompt_hash` e
`completion_hash`).

## Uso in CI {#ci-usage}

Fissare il conteggio degli eventi del registro di audit per un corpus di regression-test in modo che una
futura regressione delle proposte emerga immediatamente:

```bash
# Dopo aver registrato le proposte con `verum llm-tactic propose --persist`:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

Il registro di audit costituisce inoltre la base per la **verifica della
cronologia delle prove**: un revisore può eseguire `verum llm-tactic audit-trail` per
vedere esattamente quali passaggi sono stati proposti da quale modello, consentendo
decisioni di fiducia informate sulle prove assistite da LLM nel corpus.

## Riferimenti incrociati {#cross-references}

- **[Catalogo delle tattiche](/it/docs/tooling/tactic-catalogue)** — la
  superficie dei combinatori che ogni tattica proposta deve rispettare.
- **[Bozza delle prove](/it/docs/tooling/proof-drafting)** — percorso di
  suggerimento ordinato senza LLM; utile per i pannelli hover dell'IDE dove
  non si vuole un modello nel ciclo.
- **[Riparazione delle prove](/it/docs/tooling/proof-repair)** — quando il kernel
  rifiuta, richiede al motore di riparazione correzioni strutturate ordinate.
- **[Verifica → controesempi](/it/docs/verification/counterexamples)**
  — quando l'SMT restituisce SAT su un passaggio rifiutato dal kernel, il modello
  costituisce il dettaglio del fallimento.
