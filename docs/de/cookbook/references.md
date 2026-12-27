---
title: "Wann &checked T vs. &T vs. &unsafe T verwenden"
description: "Drei Referenzstufen, eine Entscheidung."
locale: "de"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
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
  `&checked T` an. Kann die Escape-Analyse das Nicht-Entkommen nicht
  beweisen, lehnt der Compiler die Hochstufung ab, statt stillschweigend
  auf eine Laufzeitprüfung zurückzufallen.
- **Nein, und ich bin bereit, es selbst zu beweisen** → `&unsafe T`.

### 3. Andernfalls {#3-otherwise}

`&T`. Bei **1,2–1,7 ns** (deutlich unterhalb des 15-ns-Ziels) ist die
Prüfung in nahezu jedem Code unsichtbar.

## Schnellstart {#quick-start}

Verwenden Sie standardmäßige `&T`-Referenzen für gewöhnliche APIs und explizites
`&checked T`, wenn Sie eine Escape-Verifikation zur Kompilierzeit ohne
Laufzeit-Overhead wünschen:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## Vergleich der drei Stufen {#three-tier-comparison}

| Tier | Syntax | Kosten pro Dereferenzierung | Sicherheitsautorität | Typische Auslöser / Anwendungsfälle |
|---|---|---|---|---|
| **Tier 0** | `&T` / `&mut T` | ~1,2–1,7 ns (Ziel &lt; 15 ns) | CBGR-Generations- + Epochenprüfung zur Laufzeit | Standard für über 90 % des Codes; Referenzen in Kollektionen, Rückgaben oder über opake Grenzen hinweg |
| **Tier 1** | `&checked T` / `&checked mut T` | 0 ns | Escape-Analyse zur Kompilierzeit | Heiße innere Schleifen und numerische Kernel, bei denen ein versehentliches Entkommen einer Ausleihe einen Kompilierfehler auslösen soll |
| **Tier 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Vom Aufrufer dokumentierter `// SAFETY:`-Nachweis | FFI-Grenzen, eigene Allokatoren in `core.mem` und verifizierte sperrfreie Datenstrukturen |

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

Kann die Escape-Analyse nicht nachweisen, dass eine `&checked T`-Referenz
innerhalb der Lebensdauer ihres Ziels bleibt — etwa weil sie in einem
veränderlichen Feld gespeichert wird, den Gültigkeitsbereich verlässt oder
eine opake Grenze überschreitet —, lehnt der Compiler die Hochstufung ab.
Behalten Sie an solchen Stellen `&T` bei, strukturieren Sie den Code so um,
dass die Ausleihe nicht entkommt, oder verwenden Sie `&unsafe T` mit einer
expliziten Sicherheitsbegründung. Siehe
[Tooling → LSP](/de/docs/tooling/lsp#diagnostics) zur Darstellung von
Compiler-Diagnosen.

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

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tier 0** = `&T` mit einer CBGR-Laufzeitprüfung.
- **Tier 1** = `&checked T` (explizit oder automatisch hochgestuft).
- **Tier 2** = `&unsafe T`.

Eine niedrige Hochstufungsrate in einer heißen Funktion bedeutet, dass
der Compiler die Prüfung beibehalten musste. Prüfen Sie die Ursache —
häufige von `--escape` gemeldete Gründe sind:

- Die Referenz verlässt den Gültigkeitsbereich oder wird in einem
  veränderlichen Feld gespeichert.
- Sie überschreitet eine `async`/`await`- oder
  Ausnahmebehandlungsgrenze.
- Sie wird an eine externe Funktion oder eine opake Grenze (Closures,
  Protokollobjekte) übergeben.
- Die Allokation dominiert nicht alle Verwendungen oder die Konfidenz
  liegt unterhalb des Hochstufungsschwellenwerts.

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

`Shared<T>` speichert ein referenzgezähltes Heap-Handle; `&T` trägt eine
16 Byte große `ThinRef` (Zeiger + Generation + Epoche/Caps) oder eine
32 Byte große `FatRef`. Bei langlebigen Records drückt der Besitz eines
`Shared<T>` die Eigentumsgrenze sauber aus und vermeidet Referenzen auf
Tier 0.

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
