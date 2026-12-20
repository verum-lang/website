---
title: Einen SMT-Fehlschlag debuggen
description: "Wenn der Solver Ihre Beweispflicht nicht beweisen kann — ein Diagnose-Leitfaden."
locale: "de"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e498a9611cf152aa"
slug: "/de/docs/cookbook/smt-debug"
---

# SMT-Fehlschläge debuggen {#debugging-smt-failures}

Sie haben `@verify(formal)` zu einer Funktion hinzugefügt, der Compiler
meldet, dass der Solver die Nachbedingung nicht beweisen kann, und Sie
wissen nicht warum. Diese Seite ist der Leitfaden dafür.

### Die vier Zustände {#the-four-states}

| Solver-Antwort | Bedeutung | Ihr nächster Schritt |
|---|---|---|
| `unsat` | Beweispflicht ist wahr | nichts — Kompilierung läuft weiter |
| `sat` + Gegenbeispiel | **falsch** — die Beweispflicht kann verletzt werden | Code korrigieren oder Vertrag abschwächen |
| `unknown` | in der Zeit nicht entscheidbar / zu schwer | Beweispflicht vereinfachen |
| Timeout | nicht innerhalb von `solver_timeout_ms` fertig | vereinfachen oder Zeitbudget erhöhen |

### Das Gegenbeispiel lesen {#read-the-counter-example}

`verum verify` gibt einen Bericht pro Funktion aus, keine quellzeilenverankerte
Diagnose. Direkt erfasst (nicht rekonstruiert) von
`fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`, einer minimalen
Verletzung einer Nachbedingung:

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

`thorough` lässt die verfügbaren Solver-Adapter und die taktikbasierte
Beweissuche parallel gegeneinander antreten und übernimmt den ersten
Erfolg. Andernfalls liefern Sie Lemmata, die das Schließen linearisieren.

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
   @verify(thorough)    // lässt SMT-Schicht + Beweissuche parallel laufen
   @verify(certified)   // thorough + orthogonale Kreuzvalidierung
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

5. **`assume` sparsam einsetzen**, um den Suchraum zu beschneiden:

   ```verum
   if !likely_to_help { return result; }
   assume(condition_that_holds);       // Hinweis an den Solver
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

### Leitfaden — „Portfolio-Widerspruch“ {#playbook-portfolio-disagreement}

Bei `@verify(thorough)` treten mehrere Adapter gegen dieselbe
Beweispflicht an. Liefern zwei widersprüchliche Urteile, deutet das eher
auf einen potenziellen Solver-Bug als auf einen Fehler in Ihrem Code hin.
Vorgehen:

1. **Jede Strategie einzeln erneut ausführen**, um zu sehen, welcher Adapter
   welches Urteil geliefert hat.
2. **Auf Timeouts prüfen** — manchmal wird `unknown` wegen Ressourcenlimits
   von einem Werkzeug als `sat` und von einem anderen als `unsat` gemeldet.
3. **Einen Bug-Report** mit dem minimalen Reproduzierer melden — sowohl bei
   Verum als auch beim jeweiligen Upstream-Solver-Maintainer.

### Allgemeine Tipps {#general-tips}

- **Klein anfangen**: Beweisen Sie erst eine kurze Funktion vollständig,
  bevor Sie `@verify(formal)` projektweit einsetzen.
- **Inkrementelles Beweisen**: Beweisen Sie Teilbehauptungen als benannte
  `lemma`s, auf die das Haupttheorem `apply` anwenden kann.
- **Cache-Bewusstsein**: Wenn Sie nur den Rumpf ändern und der Solver
  plötzlich klagt, versuchen Sie `verum smt-stats --reset`.
- **Debug-Infos ausgeben**:
  `verum verify --trace obligation_id=push_postcond#1` zeigt die
  SMT-Interaktion Schritt für Schritt.

### Siehe auch {#see-also}

- **[Verifikation → SMT-Routing](/de/docs/verification/smt-routing)** —
  welcher Solver was übernimmt.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** — wenn SMT
  nicht ausreicht, schreiben Sie einen Beweis.
- **[Architektur → Verifikationspipeline](/de/docs/architecture/verification-pipeline)**
  — interne Architektur des SMT-Verifikationssubsystems.
