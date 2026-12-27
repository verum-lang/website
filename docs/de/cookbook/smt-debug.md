---
title: Einen SMT-Fehlschlag debuggen
description: "Wenn der Solver Ihre Beweispflicht nicht beweisen kann — ein Diagnose-Leitfaden."
locale: "de"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/de/docs/cookbook/smt-debug"
---

# SMT-Fehlschläge debuggen {#debugging-smt-failures}

Sie haben `@verify(formal)` zu einer Funktion hinzugefügt, der Compiler
meldet, dass der Solver die Nachbedingung nicht beweisen kann, und Sie
wissen nicht warum. Diese Seite ist der Leitfaden dafür.

## Schnellstart {#quick-start}

Vergleichen Sie ein fehlschlagendes Gegenbeispiel mit einer korrigierten `@verify(formal)`-Nachbedingung
(`result >= 0`), die unter SMT sauber bewiesen wird:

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

### Die vier Zustände {#the-four-states}

| Solver-Antwort | Bedeutung | Ihr nächster Schritt |
|---|---|---|
| `unsat` | Beweispflicht ist wahr | nichts — Kompilierung läuft weiter |
| `sat` + Gegenbeispiel | **falsch** — die Beweispflicht kann verletzt werden | Code korrigieren oder Vertrag abschwächen |
| `unknown` | in der Zeit nicht entscheidbar / zu schwer | Beweispflicht vereinfachen |
| Timeout | nicht innerhalb von `solver_timeout_ms` fertig | vereinfachen oder Zeitbudget erhöhen |

### Das Gegenbeispiel lesen {#read-the-counter-example}

`verum verify` gibt einen Bericht pro Funktion statt einer quellzeilenverankerten
Diagnose aus. Beispielsweise erzeugt die Verifikation von
`fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }`:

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

Es gibt keine Quellzeile und kein Caret — das Gegenbeispiel ist eine flache
Liste von Bindungen unter `Counterexample:`, und es ist die *schwächste*
verletzende Eingabe, die der Solver bei der symbolischen Prüfung der
Funktion gefunden hat, nicht notwendigerweise ein Wert, der an einen
bestimmten Aufrufort gebunden ist. Bei einer `push`-ähnlichen Beweispflicht
würden Sie dieselbe Form sehen, mit den Feldern von `self` und dem
eingefügten Wert anstelle von `result`/`x`.

Häufig deckt das Gegenbeispiel einen Randfall auf, an den Sie nicht gedacht
haben (Überlauf, leere Sammlung, NaN).

### Diagnose-Flags {#diagnostic-flags}

Lassen Sie den Beweiser erzählen, was er getan hat:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

Jede Zeile nennt die Taktik, das vorliegende Ziel und das Ergebnis; ein
`apply` meldet zusätzlich, wie das Lemma instanziiert wurde, und bei einem
Fehlschlag beide Seiten der Unifikation. Dadurch lassen sich die beiden
Fehler unterscheiden, die von außen identisch aussehen: ein Ziel, das
*schwer* ist, und ein Ziel, das *unbeschränkt* ist, weil sein Prädikat nie
reflektiert wurde.

Verwenden Sie `verum verify --dump-smt <DIR>`, um erzeugte SMT-LIB-Abfragen
für die Offline-Inspektion zu speichern, und `--check-smt-formula <FILE>`,
um eine einzelne Abfrage erneut abzuspielen.

Laufzeit jeder Beweispflicht messen:

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### Leitfaden — „Solver kann eine wahre Beweispflicht nicht beweisen“ {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. Ist sie wirklich wahr? {#1-is-it-actually-true}

Offensichtlich, aber entscheidend. Von Hand nachvollziehen; einen
Property-Test schreiben:

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

Findet der Property-Test ein Gegenbeispiel, ist die Behauptung falsch.

#### 2. Fehlende Invariante {#2-missing-invariant}

Für Schleifen gilt: Die `invariant`-Klauseln müssen zusammen mit der
Abbruchbedingung die Nachbedingung implizieren. Häufige Auslassungen:

- Schranken der Schleifenvariable (`0 <= i && i <= n`).
- Akkumulator-Invarianten (`sum == i * (i+1) / 2`).
- Strukturelle Invarianten (`xs.iter().take(i).all(|x| pred(x))`).

Schreiben Sie den Zustand nach der Schleife als Konjunktion; jedes
Konjunkt braucht explizite Unterstützung durch eine Invariante.

#### 3. Fehlendes `decreases` {#3-missing-decreases}

Schleifenterminierung wird bei komplexen Schleifen nicht automatisch
bewiesen. Geben Sie eine explizite `decreases measure;`-Klausel an.

#### 4. Quantoren-Probleme {#4-quantifier-trouble}

`forall x: Int. P(x)` — unbeschränkt — zwingt den Solver dazu,
Instanziierungen zu synthetisieren. Beschränken Sie ihn:

```verum
forall i in 0..n. P(i)               // hat Schranken
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. Nichtlineare Arithmetik {#5-nonlinear-arithmetic}

Verschiedene Solver-Adapter unterscheiden sich in ihrer Stärke bei
nichtlinearer Arithmetik. Der Capability-Router leitet nichtlineare Ziele
bereits an den stärksten verfügbaren Adapter weiter; reicht das dennoch
nicht aus, eskalieren Sie:

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` fügt auf dem formalen SMT-Portfolio eine tiefere
Invarianten-Synthese hinzu, und `@verify(reliable)` gleicht Solver-Urteile
über mehrere Adapter hinweg ab. Andernfalls liefern Sie Lemmata, die das
Schließen linearisieren.

#### 6. Der Helfer wurde nie reflektiert {#6-the-helper-never-reflected}

Ruft das Prädikat einen Helfer auf, muss sich dieser Helfer für die
Reflektion qualifizieren (rein, einzelner Ausdruck, parametrisiert).
Andernfalls sieht der Solver eine uninterpretierte Funktion, die er nicht
entfalten kann — und das Ziel ist unbeschränkt statt schwer. Die
Reflektionswarnungen nennen das Blatt, das fehlgeschlagen ist.

Siehe [Logikfunktionen](/de/docs/cookbook/logic-functions).

#### 7. Zu viele Beweispflichten in einer Funktion {#7-too-many-obligations-in-one-function}

Teilen Sie die Funktion auf. Jede Beweispflicht wird unabhängig gelöst;
kleinere Ziele sind leichter.

### Leitfaden — „Solver läuft in ein Timeout“ {#playbook-solver-times-out}

1. **Budget erhöhen** (vorübergehend, um zu prüfen, ob es sich um ein
   hartes Limit handelt):

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **Rumpf vereinfachen**. Zwischenberechnungen in Hilfsfunktionen mit
   eigenen Verträgen auslagern. Konjunktive Nachbedingungen aufteilen.

3. **Strategie eskalieren**:

   ```verum
   @verify(thorough)    // formales SMT-Portfolio + vollständige Invariantenprüfung
   @verify(reliable)    // Solver-übergreifende Übereinstimmung über mehrere Adapter
   @verify(certified)   // Beweiszertifikat, erneut vom Beweiskernel geprüft
   ```

   Der Capability-Router leitet nichtlineare Ziele sowie String- und
   Finite-Model-Finding-Ziele bereits an den stärksten verfügbaren Adapter
   und LIA-/Bitvektor-/Array-Ziele an den günstigsten — Sie müssen also
   kein Backend festpinnen; das Eskalieren der Strategie ist der richtige
   Hebel.

4. **Induktive Hinweise liefern**:

   ```verum
   // Lemma separat beweisen; im Hauptbeweis verwenden.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **`assume` nur als letztes Mittel als `unsafe`-Prämisse einsetzen**
   (bevorzugen Sie wann immer möglich ein bewiesenes `lemma` oder ein
   geprüftes `assert(...)` — ein falsches `assume` führt zur Laufzeit zu
   undefiniertem Verhalten):

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: Aufrufer-Invariante garantiert hier `condition_that_holds`.
   unsafe { assume(condition_that_holds); }
   // ... Rest der Funktion ...
   ```

### Leitfaden — „Gegenbeispiel ist seltsam“ {#playbook-counter-example-is-weird}

„Seltsam“ bedeutet meist eines von:

- **Integer-Überlauf**: `Int` ist 64-Bit-breit; das Gegenbeispiel kann Werte
  nahe `Int.MAX` enthalten. Fügen Sie explizite Schranken hinzu.
- **NaN / Unendlich**: Gleitkommazahlen erlauben NaN, das ≠ zu allem ist.
  Verwenden Sie eine `is_finite()`-Wächterbedingung.
- **Leere Sammlung**: Größe null bricht viele Invarianten. Fügen Sie eine
  `self.len() > 0`-Verfeinerung hinzu oder behandeln Sie den leeren Fall.
- **Ghost-Feld**: ein Feld, dessen Wert unbeschränkt ist. Fügen Sie eine
  Invariante hinzu, die es mit beobachtbarem Zustand verknüpft.

### Leitfaden — „Solver-Widerspruch“ {#playbook-solver-disagreement}

Bei `@verify(reliable)` prüfen mehrere Solver-Adapter dieselbe
Beweispflicht und müssen übereinstimmen. Liefern zwei widersprüchliche
Urteile, deutet das eher auf einen potenziellen Solver-Bug als auf einen
Fehler in Ihrem Code hin. Vorgehen:

1. **Rohe Abfragen und Protokoll-Trace inspizieren** mit
   `verum verify --dump-smt <DIR>` und `verum verify --solver-protocol`.
2. **Auf Timeouts prüfen** — manchmal tritt `unknown` unter Ressourcenlimits
   bei den verschiedenen Adaptern unterschiedlich zutage.
3. **Einen Bug-Report** mit dem minimalen Reproduzierer melden — sowohl bei
   Verum als auch beim jeweiligen Upstream-Solver-Maintainer.

### Allgemeine Tipps {#general-tips}

- **Klein anfangen**: Beweisen Sie erst eine kurze Funktion vollständig,
  bevor Sie `@verify(formal)` projektweit einsetzen.
- **Inkrementelles Beweisen**: Beweisen Sie Teilbehauptungen als benannte
  `lemma`s, auf die das Haupttheorem `apply` anwenden kann.
- **Cache-Bewusstsein**: Wenn Sie nur den Rumpf ändern und der Solver
  plötzlich klagt, versuchen Sie `verum smt-stats --reset`.
- **Debug-Infos ausgeben**: Führen Sie `VERUM_TRACE_PROOFS=1 verum verify <file>`
  für Taktiksuch-Traces aus, `verum verify --solver-protocol <file>`, um
  jeden Solver-Befehl und jede Antwort (`[→]` / `[←]`) auf `stderr` zu
  protokollieren, oder
  `verum verify --profile-obligation --function <name> <file>`, um jede
  Vertragsklausel einer Funktion zeitlich zu vermessen.

### Siehe auch {#see-also}

- **[Verifikation → SMT-Routing](/de/docs/verification/smt-routing)** —
  welcher Solver was übernimmt.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** — wenn SMT
  nicht ausreicht, schreiben Sie einen Beweis.
- **[Architektur → Verifikationspipeline](/de/docs/architecture/verification-pipeline)**
  — interne Architektur des SMT-Verifikationssubsystems.
