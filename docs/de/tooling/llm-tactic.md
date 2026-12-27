---
sidebar_position: 17
title: LLM-Taktik-Protokoll
description: "Verum-Dokumentation: LLM-Taktik-Protokoll."
locale: "de"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/de/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — LCF-artiger, Fail-Closed-LLM-Beweisvorschlagsdienst {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum ist der erste Beweisassistent, bei dem LLM-Unterstützung *per
Konstruktion* nachweislich korrekt ist. Ein LLM darf für jedes Ziel
Taktiksequenzen vorschlagen, der Vorschlag wird jedoch vor der Übernahme
**immer vom Kernel erneut geprüft**. Lehnt der Kernel auch nur einen Schritt
ab, wird der Vorschlag verworfen und der Audit-Trail protokolliert die
Ablehnung.

Das LLM umgeht den Kernel niemals. Dies ist das LCF-Prinzip in
verallgemeinerter Form: Jeder Term wird vom Kernel geprüft, unabhängig davon,
wer oder was ihn vorgeschlagen hat.

## Schnellstart {#quick-start}

Ein verifiziertes Arithmetikziel, dessen Beweisprotokoll über `verum llm-tactic` vorgeschlagen, auditiert und erneut abgespielt werden kann:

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

## Mentales Modell {#mental-model}

Das Protokoll besteht aus vier Teilen:

1. **Zielzusammenfassung** — eine typisierte Projektion des fokussierten
   Beweiszustands (Theoremname + Proposition + Hypothesen + Lemmata im
   Gültigkeitsbereich + jüngste Taktikhistorie + Framework-Axiome im
   Gültigkeitsbereich).
2. **LLM-Adapter** — schlägt eine Taktiksequenz für das Ziel vor. Liefert
   die Modell-ID + einen Hash des Prompts + einen Hash der Completion + die
   geparste Taktiksequenz.
3. **Kernel-Prüfer** — prüft jeden vorgeschlagenen Schritt erneut gegen das
   Ziel. Fail-Closed: Jeder Schritt, dessen Korrektheit der Prüfer nicht
   *beweisen* kann, wird abgelehnt.
4. **Audit-Trail** — ein reines Anhänge-Ereignisprotokoll, indiziert über
   Modell-ID + Prompt-Hash + Completion-Hash, sodass jeder Beweis aus dem
   Protokoll heraus reproduzierbar ist.

`verum llm-tactic propose` orchestriert eine Runde des Protokolls Ende-zu-Ende.

## Unterbefehl-Referenz {#subcommand-reference}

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

Eine Runde ausführen: den konfigurierten Adapter nach einer Taktiksequenz
fragen; jeden Schritt über das Gate erneut prüfen; das Urteil ausgeben.
Die Übergabe von `--hint <TEXT>` führt den `echo`-Adapter aus (gekennzeichnet
mit `--model`, standardmäßig `mock`); wird `--hint` weggelassen, läuft der
`mock`-Adapter mit seiner Standardsequenz (`intro`, `auto`).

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

Ein fehlerhafter Vorschlag:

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

(Die Kernel-Ablehnung liefert einen Exit-Code ungleich null; die CI fängt dies
automatisch ab.)

### `audit-trail` {#audit-trail}

Alle protokollierten Ereignisse von der Festplatte lesen:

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

Jedes Ereignis trägt **model_id + prompt_hash + completion_hash**, sodass der
Beweis reproduzierbar ist: Ein erneuter Aufruf des Adapters mit demselben Prompt
sollte dieselbe Completion liefern, die der Kernel identisch nachprüft.

### `models` {#models}

Listet verfügbare Adapter auf:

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

## Die vier Ereignisarten {#the-four-event-kinds}

Jede Protokollrunde erzeugt 1–2 Audit-Ereignisse:

| Ereignis | Wann |
|---|---|
| `LlmInvoked` | Der Adapter wurde abgefragt und hat einen Vorschlag geliefert (unabhängig vom Kernel-Ergebnis). |
| `KernelAccepted` | Der Kernel hat jeden Schritt erfolgreich nachgeprüft. |
| `KernelRejected` | Der Kernel hat mindestens einen Schritt abgelehnt (trägt `failed_step_index` + `reason`). |
| `ProtocolError` | Der Adapter selbst ist fehlgeschlagen (Transport / Konfiguration / Ablehnung). |

Erfolgreiche Runden erzeugen `LlmInvoked` + `KernelAccepted`. Abgelehnte Runden
erzeugen `LlmInvoked` + `KernelRejected`. Adapter-Fehler erzeugen lediglich
`ProtocolError`.

## Validierungsvertrag — `verum llm-tactic propose` {#validation-contract}

| Regel | Fehler |
|---|---|
| `--theorem` leer | `--theorem must be non-empty` |
| `--goal` leer | `--goal must be non-empty` |
| `--format` nicht `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` fehlerhaft formatiert (kein `:::`) | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` mit leerem Namen oder leerer Signatur | `--lemma name + signature must be non-empty` |
| `--hyp` fehlerhaft formatiert (kein `:`) | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` mit leerem Namen oder leerem Typ | `--hyp name + type must be non-empty` |
| Kernel hat den Vorschlag abgelehnt | Exit-Code ungleich null, `kernel rejected the LLM proposal` |

## Persistenz {#persistence}

Standardmäßig bleibt der Audit-Trail für die Dauer eines `propose`-Aufrufs im
Arbeitsspeicher. Übergeben Sie `--persist`, um Ereignisse auf die Festplatte zu
schreiben:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Ohne `--audit` lautet der Standardpfad `target/.verum_cache/llm-proofs.jsonl`
(relativ zum Manifest-Verzeichnis des Projekts).

## Der Fail-Closed-Vertrag {#the-fail-closed-contract}

Die definierende Invariante des Protokolls: **Das Kernel-Urteil ist maßgeblich**.
Unabhängig davon, was das LLM vorschlägt und was im Audit-Trail steht — der
einzige Weg, eine Taktiksequenz in Ihren Beweisrumpf zu übernehmen, führt
darüber, dass der Kernel jeden einzelnen Schritt akzeptiert.

Das bedeutet:

- Ein fehlerhaftes LLM (das nicht existierende Taktiken halluziniert) erzeugt
  immer `KernelRejected`-Ereignisse. Der Beweisrumpf bleibt unverändert.
- Ein böswilliger Adapter (der versucht, `apply axiom_of_choice` einzuschleusen,
  um `False` zu beweisen) kann keinen Erfolg haben, sofern `axiom_of_choice`
  nicht bereits eine legitime Framework-Zitation im Gültigkeitsbereich ist — an
  diesem Punkt trägt der Benutzer die Verantwortung für dieses Vertrauen.
- Ein Netzwerkfehler (Cloud-LLM nicht erreichbar) erzeugt ein
  `ProtocolError`-Ereignis. Der Beweisrumpf bleibt unverändert; der Benutzer
  kann es erneut versuchen oder den Adapter wechseln.

In jedem Fehlerszenario gilt: **Der Kernel ist die einzige Quelle der Wahrheit**.

### Prüfgrenze {#checking-boundary}

In der CLI führt `verum llm-tactic propose` den `PatternKernelChecker` aus
`verum_verification::llm_tactic` aus, der den Taktikkopf jedes Schritts
gegen die kanonische Taktikliste validiert und überprüft, ob jedes
`apply NAME`-Ziel in der übergebenen `--lemma`-Liste vorkommt. Bibliotheks-
und Compiler-Konsumenten, die über eine aktive `verum_kernel::AxiomRegistry`
verfügen, können `KernelInferChecker` nutzen, um eine kernel-beglaubigte
Auflösung von `apply NAME` gegen registrierte Axiome und Definitionen
durchzusetzen; die vollständige semantische Beweisentlastung erfolgt über
`verum verify` und `verum elaborate-proof`.

## Lokal vs. Cloud {#local-vs-cloud}

Die CLI liefert derzeit zwei Referenzadapter aus (`mock` für deterministische
Testläufe und `echo` für manuell über `--hint` eingespeiste Sequenzen).
Externe lokale On-Device- oder entfernte HTTP-Adapter werden über dieselbe
Rust-Schnittstelle `verum_verification::llm_tactic::LlmTacticAdapter`
eingebunden und durchlaufen dieselbe `KernelGate`-Nachprüfung sowie die
JSONL-`AuditTrail`-Protokollierung (`model_id`, `prompt_hash` und
`completion_hash`).

## Einsatz in CI {#ci-usage}

Fixieren Sie die Ereignisanzahl im Audit-Trail für einen Regressionstest-Korpus,
damit eine künftige Vorschlagsregression sofort sichtbar wird:

```bash
# Nach dem Aufzeichnen von Vorschlägen mit `verum llm-tactic propose --persist`:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

Der Audit-Trail dient außerdem als Grundlage für die **Prüfung der
Beweishistorie**: Ein Gutachter kann `verum llm-tactic audit-trail` ausführen,
um genau zu sehen, welche Schritte von welchem Modell vorgeschlagen wurden, und
so fundierte Vertrauensentscheidungen über LLM-gestützte Beweise im Korpus
treffen.

## Querverweise {#cross-references}

- **[Taktikkatalog](/de/docs/tooling/tactic-catalogue)** — die
  Kombinator-Oberfläche, die jede vorgeschlagene Taktik einhalten muss.
- **[Beweisentwurf](/de/docs/tooling/proof-drafting)** — der LLM-freie Pfad für
  rangierte Vorschläge; nützlich für IDE-Hover-Panels, wenn kein Modell in der
  Schleife laufen soll.
- **[Beweisreparatur](/de/docs/tooling/proof-repair)** — wenn der Kernel
  ablehnt, fragen Sie die Reparatur-Engine nach rangierten strukturierten
  Korrekturen.
- **[Verifikation → Gegenbeispiele](/de/docs/verification/counterexamples)**
  — wenn SMT bei einem vom Kernel abgelehnten Schritt SAT zurückgibt, ist das
  Modell das Fehlerdetail.
