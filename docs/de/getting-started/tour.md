---
sidebar_position: 3
title: Sprachtour
description: "Verum-Dokumentation: Sprachtour."
locale: "de"
canonicalId: "getting-started/tour"
canonicalSha256: "ba56cf3486f03693"
slug: "/de/docs/getting-started/tour"
---

# Sprachtour {#language-tour}

Zwölf Minuten. Zwölf Sprachmerkmale. Kein Ballast. Ein schneller Überblick
über die Syntax — jedes Snippet ist echtes Verum und kein Pseudocode, doch
mehrere Beispiele sind bewusst verkürzt, um das jeweilige Merkmal im Fokus
zu halten (etwa ein Async-Beispiel, das seine eigenen Hilfstypen auslässt).
Betrachten Sie diese Seite als Orientierungskarte, nicht als Vorlage für
Copy-and-Paste; folgen Sie für die vollständige, ausgearbeitete Fassung dem
verlinkten Kapitel unter jedem Abschnitt.

## 1. Typen und Funktionen {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` deklariert einen Record.
- Funktionsrümpfe sind Ausdrücke; der letzte Ausdruck wird zurückgegeben.
- Kein abschließendes Semikolon nach dem Rückgabeausdruck.

## 2. Summentypen {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` deklariert einen Summentyp.
- `Heap<T>` ist eine besessene Heap-Allokation. `Tree<T>` ist
  selbstreferenziell und daher indirekt.
- `match` auf einem Summentyp mit Wildcard-Feldbindung `..`.

## 3. Generics und Protokolle {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` definiert eine Schnittstelle (Protokoll).
- `implement<T: Bound> P for X { ... }` stellt die Implementierung bereit.
- `&Self` ist der Empfängertyp; kein syntaktischer Ballast durch `self:`.

## 4. Verfeinerungstypen {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT weist die Verfeinerung für das Ergebnis nach
}
```

Verfeinerungsprädikate sind Bestandteil des Typs. Sie werden an den Grenzen
geprüft, an denen Werte von einem uneingeschränkten in einen verfeinerten
Typ fließen, und zur Laufzeit entfernt, wenn der Beweis gelingt. Der
SMT-Fähigkeiten-Router (`verum_smt.BackendSwitcher`) wählt das Backend —
einen einzelnen Adapter oder ein Portfolio — anhand des Theorienmixes des
Prädikats aus.

## 5. Dreistufige Referenzen {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* 1,2–1,7 ns CBGR-Prüfung (gemessen) */ }
fn proven (x: &checked T) { /* 0 ns — vom Compiler verifiziert */ }
fn escape (x: &unsafe T)  { /* 0 ns — Sie bürgen für die Korrektheit */ }
```

Beginnen Sie mit `&T`. Messen Sie das Laufzeitprofil. Wenn die
Escape-Analyse beweist, dass eine Referenz nicht baumeln (dangling) kann,
stufen Sie sie auf `&checked T` hoch. Verwenden Sie `&unsafe T` nur dann,
wenn eine Nachweispflicht besteht, die der Compiler nicht verifizieren kann,
und Sie bereit sind, diese durch manuelle Prüfung einzulösen. Die
CBGR-Prüfung (Capability-basierte Generationenreferenzen) befindet sich in
`verum_cbgr` und liegt heute bei gemessenen 1,2–1,7 ns gegenüber einem
Entwurfsziel von 15 ns.

## 6. Explizite Kontexte {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response;
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Keine globalen Variablen. Kein `@Autowired`. Kontexte werden in der
Signatur deklariert, durch den Aufrufgraphen propagiert und bei statischer
Auflösung entfernt.

## 7. Async + strukturierte Nebenläufigkeit {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        handles.iter().map(|h| h.await).collect()
    }
}
```

- `async fn` und `.await`.
- `nursery { ... }` ist ein Gültigkeitsbereich für strukturierte
  Nebenläufigkeit: Alle gestarteten Tasks werden zusammengeführt (joined)
  oder abgebrochen, bevor `nursery` zurückkehrt.
- Kontexte fließen automatisch über `spawn` hinweg mit.

## 8. Verifikation {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` ist eine Nachbedingung.
- `invariant` und `decreases` sorgen dafür, dass die Schleife automatisch
  nachgewiesen wird.
- `@verify(formal)` fordert eine Verifikation auf SMT-Ebene an.

## 9. Abhängige Typen und kubische HoTT {#9-dependent-types-and-cubical-hott}

```verum
/// Abhängiges Paar: eine längenindizierte Liste.
type Vec is n: Int, data: [Int; n];

/// Abhängige Funktion: Der Rückgabetyp hängt vom Wert des Arguments ab.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

/// Path-Typ aus der kubischen HoTT — propositionale Gleichheit ist ein Typ.
mount core.math.hott.{ HottPath, refl, I };

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}
```

Σ-Typen (`n: Int, data: [Int; n]`), Π-Typen (`[Int; n]`, wobei `n` ein
Wert ist) und Path-Typen (`HottPath<T>(x, y)` — der Typ der Pfade von `x`
nach `y`) koexistieren mit Verfeinerungstypen und der übrigen
Oberflächensprache. Die HoTT-Schicht des Kernels (`Transport`, `HComp`,
`Glue`) ist in `verum_smt.cubical_tactic` mit ihren Reduktionsregeln
verdrahtet.

:::caution{title="Der Path-Typ-Teil kompiliert noch nicht"}

Der obige Block mit `HottPath` / `refl` / `I` zeigt die vorgesehene
Oberflächensyntax, kein lauffähiges Beispiel. Wörtlich in eine Datei
kopiert und ausgeführt, bricht er beim Typprüfer ab:

```
error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
  --> main.vr:8:5
 7 │ fn same_value<T>(x: T) -> HottPath<T>(x, x) {
 8 │     refl(x)
   │     ^^^^^^^
```

**Die Ursache liegt in der ausgelieferten Standardbibliothek, nicht im
Sprachmerkmal.** Dieselbe Struktur kompiliert und läuft, wenn sie direkt
in Ihrer eigenen Datei ausgeschrieben wird:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }
```

Betrachten Sie dies als Möglichkeit, *die Opcodes in Aktion zu sehen*,
nicht als funktionsfähigen Path-Typ: `let x: Int = myrefl(7);` wird
ebenfalls akzeptiert und läuft — gibt jedoch `nil` aus, nicht `7`. (Ein
regulärer Typ weist dieselbe Zeile zurück: `let x: Int = wrap(7);` über
einem `Wrapped`-Record ergibt `expected 'Int', found 'Wrapped'`.) Die
Typinferenz hat für diese Namen keinen Zweig, sodass der deklarierte
Rückgabetyp nie gegen den Rumpf geprüft wird — genau das fehlende Stück,
an dem auch die eingebundene Version scheitert, nur dass es hier still
statt laut fehlschlägt.

(Das kompiliert mit `warning<E0410>: unknown meta-function` für jedes
`@builtin_*` — die Liste bekannter Metafunktionen im Parser kennt diese
noch nicht — und läuft trotzdem.)

Was fehlschlägt, ist das archivierte `core.math.hott.refl`, dessen
gespeicherter Rückgabetyp als `Unit` zurückkommt: Fragt man es direkt mit
`let x: Int = refl(7);` ab, lautet die Antwort `expected 'Int', found
'Unit'`. Der Rest der Maschinerie ist vorhanden — die Codegenerierung
bindet die `@builtin_*`-Aufrufe an `CubicalExtended`-VBC-Suboperationen,
der Interpreter implementiert zwölf davon, und `verum_smt.cubical_tactic`
schließt über die Typen.

Σ-Typen, Π-Typen, `Vec` und `replicate` im selben Block sind davon nicht
betroffen und laufen.

Diese Einschränkung betrifft die archivierte Signatur von
`core.math.hott.refl`; die Quelldeklaration allein stellt nicht sicher,
dass der importierte Rückgabetyp erhalten bleibt.

:::

## 10. Framework-Axiome {#10-framework-axioms}

```verum
mount core.math.frameworks.lurie_htt.{ Site, sheafification_is_infinity_topos };
//                                            ^ NIRGENDWO in core/ DEKLARIERT.
//                                              `Site` existiert wirklich; der
//                                              Axiomname jedoch nicht.

/// Ein Theorem, das Lurie HTT 6.2.2.7 als vertrauenswürdiges Postulat heranzieht.
/// Die Abhängigkeit erscheint automatisch in `verum audit --framework-axioms`.
theorem sheaf_topos_on_bures<C: Site>(c: C) -> Bool
    requires c.is_presentable()
{
    proof by {
        apply sheafification_is_infinity_topos;
    }
}
```

`@framework(identifier, "citation")` kennzeichnet Axiome, deren
Rechtfertigung aus externer Mathematik stammt (Lurie HTT, Schreiber DCCT,
Connes-Rekonstruktion, Petz-Klassifikation, Arnold–Mather-Katastrophe,
Baez–Dolan-Kohärenz). Sechs Pakete der Standardbibliothek liefern 36 mit
Quellenangaben versehene Axiome aus. Führen Sie
`verum audit --framework-axioms` aus, um die Vertrauensgrenze jedes
Beweiskorpus aufzulisten — keine versteckten Postulate.

## 11. Metaprogrammierung {#11-metaprogramming}

```verum
@derive(Eq, Ord, Hash, Debug, Clone)
type Version is { major: Int, minor: Int, patch: Int };

meta fn repeat(n: Int, body: TokenStream) -> TokenStream {
    quote { for _ in 0..${n} { ${body} } }
}

fn warmup() {
    @repeat(3, { print("warming"); })
}
```

- `@derive(...)` erzeugt Instanzen mit einer sichtbaren, deterministischen
  Expansion.
- `meta fn` läuft zur Kompilierzeit; `quote { ... }` konstruiert ASTs
  hygienisch.

## 12. Der vertrauenswürdige Kernel {#12-the-trusted-kernel}

All dies — Taktiken, SMT-Nachweise, kubische Reduktionen, Framework-Axiome,
durch `@derive` erzeugter Code — produziert letztlich einen Beweisterm.
Dieser Beweisterm wird von `verum_kernel` erneut geprüft, dem Kernel im
LCF-Stil, der der **einzige** vertrauenswürdige Prüfer im Verum-Stack ist.
Er ist auf das Prüfbudget eines einzelnen Gutachters bzw. einer einzelnen
Sitzung begrenzt und bringt eine umfangreiche Bibliotheks-Testsuite mit,
die jede Typisierungsregel festschreibt.

```bash
$ verum audit --framework-axioms    # Vertrauensgrenze auflisten
$ cargo test -p verum_kernel        # TCB-Testsuite erneut ausführen
```

Ein Fehler irgendwo außerhalb des Kernels äußert sich als „gültiges
Programm abgelehnt“ oder „Zertifikat-Replay fehlgeschlagen“, niemals als
„falsches Theorem akzeptiert“. Siehe **[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**.

## Wie es weitergeht {#where-to-next}

Jedes der oben vorgestellten Merkmale hat ein eigenes Kapitel:

- **Typen**: [/docs/language/types](/de/docs/language/types)
- **Verfeinerungstypen**: [/docs/language/refinement-types](/de/docs/language/refinement-types)
- **Abhängige Typen**: [/docs/language/dependent-types](/de/docs/language/dependent-types)
- **Referenzen & Speicher**: [/docs/language/memory-model](/de/docs/language/memory-model)
- **Kontextsystem**: [/docs/language/context-system](/de/docs/language/context-system)
- **Async**: [/docs/language/async-concurrency](/de/docs/language/async-concurrency)
- **Graduelle Verifikation** (9 Strategien, zweischichtiger Dispatch): [/docs/verification/gradual-verification](/de/docs/verification/gradual-verification)
- **Kubische Typentheorie & HoTT**: [/docs/verification/cubical-hott](/de/docs/verification/cubical-hott)
- **Framework-Axiome** (Vertrauensgrenze): [/docs/verification/framework-axioms](/de/docs/verification/framework-axioms)
- **Vertrauenswürdiger Kernel** (TCB im LCF-Stil): [/docs/architecture/trusted-kernel](/de/docs/architecture/trusted-kernel)
- **Metaprogrammierung**: [/docs/language/meta/overview](/de/docs/language/meta/overview)
