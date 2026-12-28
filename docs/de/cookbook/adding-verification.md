---
title: "@verify(formal) zu einer bestehenden Funktion hinzufügen"
description: Eine einfache Funktion schrittweise auf der Verifikationsleiter nach oben führen.
locale: "de"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/de/docs/cookbook/adding-verification"
---

# `@verify(formal)` hinzufügen {#adding-verify-formal}

Bestehender Code erhält bereits `@verify(static)` — Datenflussanalyse + CBGR (Capability-basierte Generationenreferenzen) +
grundlegende Verfeinerungen. So stufen Sie eine einzelne Funktion bis zur SMT-Verifikation hoch.

## Schnellstart {#quick-start}

Stufen Sie eine Hilfsfunktion `clamp` mit einer Parameter-Verfeinerung
(`hi: Int { self >= lo }`) und Nachbedingungsklauseln (`where ensures ...`) auf `@verify(formal)` hoch:

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Verifikationsstufen und Schleifenklauseln {#verification-levels-summary}

| Annotation / Klausel | Was geprüft wird | Typische Kosten | Wann sinnvoll |
|---|---|---|---|
| `@verify(runtime)` | Erzeugt nur Laufzeit-Assertions (kein SMT-Aufruf) | 0 ms Kompilierzeit | Frühes Prototyping und dynamische Grenzen |
| `@verify(static)` | Datenfluss-, CBGR- und strukturelle Typprüfungen | &lt; 1 ms | Alltägliche Funktionen (Standard-Schnellpfad) |
| `@verify(fast)` | Capability-geroutetes SMT mit kurzem Timeout (`unknown` blockiert nicht) | ~1–10 ms | Schnelles iteratives Editieren mit direktem Feedback |
| `@verify(formal)` | Vollständiger SMT-Beweis für `requires`, `ensures` und Verfeinerungen | ~5–100 ms | Produktive Invarianten und Geschäftslogik |
| `@verify(thorough)` / `reliable` / `certified` | Portfolio-Rennen, solverübergreifende Übereinstimmung und kernelgeprüfte Zertifikate | 50 ms – Sekunden | Sicherheitskritische Parser, Krypto und Allokatoren |
| `invariant <pred>` / `decreases <expr>` | Induktive Schleifeninvariante + striktes Terminierungsmaß | Mit `@verify(formal)`+ bewiesen | Jede Schleife innerhalb einer formal verifizierten Funktion |

### Ausgangspunkt {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Schritt 1 — Parameterübergreifende Invariante formulieren {#step-1-state-the-cross-parameter-invariant}

Damit `clamp` sinnvoll ist, muss `hi >= lo` gelten. Kodieren Sie dies direkt im Typ:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Aufrufer, die `hi >= lo` nicht beweisen können, erhalten nun einen Kompilierfehler.

### Schritt 2 — Nachbedingung hinzufügen {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Schritt 3 — SMT aktivieren {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Kompilieren und verifizieren:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

Fertig — der Capability-Router hat die Prüfung an die SMT-Schicht delegiert, und die Nachbedingung
ist über jeden Kontrollflusszweig bewiesen.

### Eine Schleife hochstufen — Invarianten hinzufügen {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Drei Bestandteile:

- **`invariant`** gilt beim Schleifeneintritt sowie nach jeder Iteration.
- **`decreases`** nimmt bei jeder Iteration strikt ab — das beweist die Terminierung.
- Die Invariante + die Schleifenabbruchbedingung `!(i < n)` impliziert die Nachbedingung.

### Auf tiefgehende und solverübergreifende Verifikation hochstufen {#graduating-to-thorough-and-cross-solver-verification}

Für das kritische 1 % Ihres Codes gehen Sie über `@verify(formal)` hinaus:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** verbindet vollständige SMT-Verifikation mit
  tiefergehender Prüfung von Schleifen- und Typinvarianten.
- **`@verify(reliable)`** prüft die Verpflichtung über mehrere Solver-Adapter
  hinweg und verlangt deren Übereinstimmung; Uneinigkeit lässt die Verifikation
  mit Diagnosen fehlschlagen.

### Wenn SMT fehlschlägt {#when-smt-fails}

Häufige Fehlerbilder und Lösungen:

**"Timeout after 10000ms (limit 10000ms)"** (Standard-Timeout ist `10_000` ms): unbeschränkter Quantor, starke
Nichtlinearität oder ein Prädikat, das der Solver nicht zerlegen kann.

- Fügen Sie eine Zwischenbehauptung hinzu: `assert(helper_lemma());` — das teilt
  den Beweis auf.
- Lagern Sie ein komplexes Prädikat in eine benannte reflektierte Funktion aus, die der Solver
  wiederverwenden kann.
- Eskalieren Sie zu `@verify(thorough)` (formale Verifikation + vollständige
  Invariantenprüfung) oder `@verify(reliable)` (solverübergreifende
  Übereinstimmung), oder liefern Sie explizite `lemma`-Hinweise und
  Taktikbeweise über `@verify(proof)`.
- Quantoren eingrenzen: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: Der Solver hat eine Eingabe gefunden, die
den Vertrag verletzt.

- Lesen Sie das Gegenbeispiel sorgfältig — manchmal ist der Vertrag
  fehlerhaft, nicht der Code.
- Oder der Code ist für einen Fall falsch, den Sie nicht bedacht hatten.

**"Cannot prove termination"**: fehlendes oder falsches `decreases`.

- Jedes wohlfundierte Maß funktioniert: `n - i`, `xs.len()` oder lexikographische,
  kommagetrennte Maße (`decreases xs.len(), ys.len()`).
- Geben Sie bei ungewöhnlicher Rekursion `decreases measure_fn(&inputs)` an.

### Workflow-Tipp {#workflow-tip}

Beginnen Sie streng und lockern Sie bei Bedarf:

```
@verify(runtime)      →   Prototyp; nur Laufzeit-Assertions
@verify(static)       →   Standard; konservative Datenflussanalyse
@verify(fast)         →   begrenztes SMT
@verify(formal)       →   vollständiges SMT-Portfolio
@verify(proof)        →   benutzerdefinierter Taktikbeweis
@verify(thorough)     →   formal + vollständige Invarianten
@verify(reliable)     →   solverübergreifende Übereinstimmung
@verify(certified)    →   Beweiszertifikat, vom Kernel nachgeprüft
```

Und führen Sie Elemente schrittweise weiter nach unten in der Liste, während der Code reift.

### Siehe auch {#see-also}

- **[Graduelle Verifikation](/de/docs/verification/gradual-verification)**
- **[SMT-Routing](/de/docs/verification/smt-routing)** — wie Solver-Adapter ausgewählt werden.
- **[Tutorial: Verifizierte Datenstruktur](/de/docs/tutorials/verified-data-structure)**
  — vollständiger Durchgang mit Schleifeninvarianten.
