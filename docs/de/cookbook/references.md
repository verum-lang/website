---
title: "Wann `&checked T` vs. `&T` vs. `&unsafe T` verwenden"
description: "Drei Referenzstufen, eine Entscheidung."
locale: "de"
canonicalId: "cookbook/references"
canonicalSha256: "4c2f3beb60e872c1"
slug: "/de/docs/cookbook/references"
---

# Referenzstufen — ein Entscheidungsflussdiagramm {#reference-tiers-a-decision-flowchart}

**Fragen Sie sich der Reihe nach:**

### 1. Spielen die 1,2–1,7 ns pro Dereferenzierung eine Rolle? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **Nein** → verwenden Sie `&T`. Standard für über 90 % des Codes.
- **Ja** → weiter.

### 2. Kann der Compiler beweisen, dass die Referenz ihr Ziel niemals überlebt? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **Ja, automatisch** — die Escape-Analyse stuft `&T` zu `&checked T`
  hoch. Kosten: 0 ns. Sie müssen nichts tun.
- **Ja, aber ich möchte es garantieren** — fordern Sie explizit
  `&checked T` an. Kann der Compiler es nicht beweisen, erhalten Sie
  einen Fehler, der genau angibt, was nicht stimmt.
- **Nein, und ich bin bereit, es selbst zu beweisen** → `&unsafe T`.

### 3. Andernfalls {#3-otherwise}

`&T`. Bei **1,2–1,7 ns** ist die Prüfung in nahezu jedem Code
unsichtbar.

---

## Standardfall {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // CBGR-geprüfte Dereferenzierung
}
```

In 95 % der Fälle ist genau das gewünscht. Die Escape-Analyse entfernt
die Prüfung während AOT typischerweise vollständig.

---

## Explizites `&checked T` {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

Verwenden Sie `&checked T`, wenn:

- sich die Funktion auf einem leistungskritischen Pfad befindet (durch
  Profiling bestätigt);
- der Compiler Code ablehnen soll, der Laufzeitprüfungen erfordern
  würde;
- der Aufrufer die Referenz naturgemäß für die gesamte Dauer des Aufrufs
  hält (stack-lokal, keine Speicherung dazwischen).

Kann der Compiler die Sicherheit nicht beweisen, wird die Funktion
abgelehnt — so lautet das Versprechen. Das dazugehörige
Ausgabe-Transkript wurde von dieser Seite entfernt, statt es zu
korrigieren: Jedes auf dieser Website bislang geprüfte Transkript der
Form `error[V####]: ... --> file:line:col` erwies sich als in der Form
erfunden (echte Ausgaben von `verum verify` sind funktionsbezogene
Berichte mit einem rohen Gegenbeispiel, keine quellverankerten Diagnosen
— ein erfasstes Beispiel finden Sie unter
[Tooling → LSP](/de/docs/tooling/lsp#diagnostics)), und genau dieses
Beispiel war zuvor nicht unabhängig reproduziert worden.

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: Aufrufer garantieren dst.len() >= src.len() und dass sich
    // die Bereiche nicht überlappen.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

Verwenden Sie `&unsafe T`, wenn:

- Sie FFI-Wrapper schreiben — Zeiger stammen aus C-Code;
- Sie Primitive in `core.mem` implementieren;
- Sie Null-Kosten benötigen UND der Compiler die Sicherheit nicht
  beweisen kann UND Sie in einem Kommentar begründen können, warum es
  sicher ist.

Jede Verwendung von `&unsafe T` muss begründet werden. Konvention:

```verum
// SAFETY: <die Invariante, auf die Sie sich stützen, und wie sie gewährleistet wird>.
let out: &unsafe T = ...;
```

---

## Hochstufung untersuchen {#promotion-inspection}

```bash
verum analyze --escape
```

```
function             total   tier0   tier1   tier2   promoted
process                  42       3      39       0     39/42 (92.9%)
tight_loop                8       0       8       0      8/8  (100%)
vec_sum                  64      44      18       2     18/64 (28.1%)
```

- **tier0** = `&T` mit einer CBGR-Laufzeitprüfung (Stufe 0).
- **tier1** = `&checked T` (oder hochgestuft, Stufe 1).
- **tier2** = `&unsafe T` (Stufe 2).

Eine niedrige Hochstufungsrate in einer heißen Funktion bedeutet, dass
der Compiler die Prüfung beibehalten musste. Prüfen Sie die Ursache —
häufig liegt es daran, dass:

- die Referenz in einem Record gespeichert wird (unterbricht die
  Escape-Verfolgung);
- sie aus einer Funktion zurückgegeben wird, deren Eingaben sämtlich
  besessen sind (nichts vorhanden, wovon sich ausleihen ließe);
- sie eine opake Funktionsgrenze überschreitet (Closures,
  Protokollobjekte, asynchrone Unterbrechungen).

---

## Idiome {#idioms}

### Kurzlebige Ausleihe in einer Schleife {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item ist &Item, wird hochgestuft
    process(item);
}
```

Fast immer ein kostenloses `&checked`.

### Gespeicherte Referenz → stattdessen besitzen {#stored-reference-own-it-instead}

```verum
// Wird geparst, aber `'a` wird verworfen — es verspricht nichts
type Cache<'a> is { data: &'a Map<Key, Value> };

// Sagen Sie, was Sie meinen: Der Record besitzt ein referenzgezähltes Handle
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` besitzt einen Zeiger + Referenzzähler; `&T` besitzt einen
Zeiger + Generation + Epoche+Capabilities. In der Praxis lässt sich die
`Shared`-Variante besser inlinen.

### Verkettete Methoden {#chained-methods}

```verum
user.address.city.name       // jeder `.`-Zugriff kostet 1,2–1,7 ns, sofern nicht hochgestuft
```

Der Optimierer fasst benachbarte CBGR-Prüfungen typischerweise zu einer
einzigen Validierung am Anfang der Kette zusammen.

---

## Siehe auch {#see-also}

- **[Sprache → CBGR](/de/docs/language/cbgr)** — wie die Prüfung
  funktioniert.
- **[Architektur → CBGR-Interna](/de/docs/architecture/cbgr-internals)**
  — Datenstrukturen, Escape-Analyse, Hochstufungsalgorithmus.
- **[Performance](/de/docs/guides/performance)** — wann selbst
  1,2–1,7 ns ins Gewicht fallen.
