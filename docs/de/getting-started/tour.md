---
sidebar_position: 5
title: Sprachtour
description: Eine zehnminütige Tour durch Verum – Typen, Protokolle, Verfeinerungen, Referenzen, Kontexte, Nebenläufigkeit, Verifikation und Metaprogrammierung.
locale: "de"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/de/docs/getting-started/tour"
---

# Sprachtour {#language-tour}

Zehn Minuten. Elf Kernfunktionen. Ohne Umschweife. Ein schneller Syntax-Überblick –
jedes Codebeispiel ist echtes Verum, kein Pseudocode, doch einige spätere
Abschnitte sind gekürzt, um ein einzelnes Feature im Fokus zu behalten.

## In 30 Sekunden ausprobieren {#try-it-in-30-seconds}

Kopieren Sie dieses eigenständige Programm in `tour.vr` und führen Sie `verum run --interp tour.vr` aus:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Betrachten Sie die elf folgenden Abschnitte als Landkarte; folgen Sie dem
verlinkten Kapitel am Ende der Seite für die vollständige, ausgearbeitete Version jedes Features.

## 1. Typen und Funktionen {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` deklariert einen Record.
- Funktionsrümpfe sind Ausdrücke; der letzte Ausdruck wird zurückgegeben.
- Kein abschließendes Semikolon beim Rückgabeausdruck.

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
- `Heap<T>` ist eine besessene Heap-Allokation. `Tree<T>` ist selbstreferenziell
  und daher indirekt.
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

- `type P is protocol { ... }` ist eine Schnittstelle.
- `implement<T: Bound> P for X { ... }` stellt die Implementierung bereit.
- `&Self` ist der Empfängertyp; kein unnötiges `self:`.

## 4. Verfeinerungstypen {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT entlädt die Verfeinerung auf dem Ergebnis
}
```

Verfeinerungsprädikate sind Teil des Typs. Sie werden an den
Grenzen geprüft, an denen Werte von uneingeschränkten in verfeinerte Typen fließen, und
zur Laufzeit entfernt, wenn der Beweis gelingt. Der SMT-Capability-Router
(`verum_smt::SmtBackendSwitcher`) wählt das Backend – einen einzelnen Adapter oder
ein Portfolio – basierend auf dem Theorienmix des Prädikats.

## 5. Dreistufige Referenzen {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* < 15 ns CBGR-Zielprüfung */ }
fn proven (x: &checked T) { /* 0 ns — vom Compiler verifiziert */ }
fn escape (x: &unsafe T)  { /* 0 ns — manueller Sicherheitsbeweis erforderlich */ }
```

Beginnen Sie mit `&T`. Profilieren Sie. Wenn die Escape-Analyse beweist, dass eine Referenz
nicht baumeln (dangling) kann, stufen Sie sie zu `&checked T` hoch. Verwenden Sie `&unsafe T` nur, wenn
Sie eine Verpflichtung haben, die der Compiler nicht verifizieren kann, und bereit sind,
sie durch Inspektion zu erfüllen. Die CBGR-Prüfung (Capability-basierte Generationenreferenzen) lebt in `verum_cbgr`
mit einem Design-Budget von `< 15 ns`.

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

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Keine globalen Variablen. Kein `@Autowired`. Kontexte werden in der Signatur deklariert,
durch den Aufrufgraphen propagiert und entfernt, wenn sie statisch aufgelöst sind.

## 7. Async + strukturierte Nebenläufigkeit {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` und `.await`.
- `nursery { ... }` ist ein Geltungsbereich für strukturierte Nebenläufigkeit: Alle gestarteten
  Tasks werden zusammengeführt (joined) oder abgebrochen, bevor `nursery` zurückkehrt.
- Kontexte fließen automatisch über `spawn` hinweg.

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
- `invariant` und `decreases` ermöglichen die automatische Entladung der Schleife.
- `@verify(formal)` fordert Verifikation auf SMT-Ebene an. Verum bietet
  **13 Verifikationsstrategien** entlang einer monotonen Leiter – `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent` und `synthesize` – sowie den audit-verfolgten `assume`-Notausgang
  (inspizieren Sie Beweis- und Axiomeninventare mit
  `verum audit --proof-honesty` sowie externe Postulate mit
  `verum audit --framework-axioms`). Siehe
  [Graduelle Verifikation](/de/docs/verification/gradual-verification).

## 9. Abhängige Typen und Theoreme {#9-dependent-types-and-theorems}

Abhängige Typen lassen Typen von Werten abhängen, und `theorem`-Deklarationen
ermöglichen es, algebraische Eigenschaften direkt neben gewöhnlichem Code zu formulieren und zu prüfen:

```verum
/// Abhängiges Paar (Σ-Typ): ein längenindizierter Vektor.
type SizedVec is n: Int, data: [Int; n];

/// Abhängige Funktion (Π-Typ): Rückgabetyp hängt vom Wert des Arguments ab.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Σ-Typen (`n: Int, data: [Int; n]`) und Π-Typen (`[Int; n]`) koexistieren
  mit Verfeinerungstypen und gewöhnlichen Generics.
- `requires` / `ensures` hängen geprüfte Verträge direkt an Funktionen
  und Theoreme an.
- `proof by ...` ruft integrierte Taktiken auf – darunter `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt` sowie höhere Domänentaktiken
  (`cubical`, `category_simp`, `category_law`, `descent_check`). Siehe den
  [Taktik-Katalog](/de/docs/reference/tactics).

## 10. Metaprogrammierung {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` generiert deterministische Protokoll-Implementierungen für
  `Clone`, `PartialEq`, `Eq`, `Hash` sowie (für nicht-leere Records) `Ord`
  und `Default`. Siehe [Abgeleitete Implementierungen](/de/docs/language/meta/derives).
- `meta fn` läuft zur Kompilierzeit mit derselben Verum-Syntax und demselben
  Typsystem; `quote { ... }` konstruiert AST-Fragmente hygienisch.
- Integrierte Kompilierzeit-Meta-Funktionen (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) verwenden alle das `@`-Präfix
  – niemals `!` im Rust-Stil.

## 11. Der vertrauenswürdige Kernel {#11-the-trusted-kernel}

Alle Beweisarbeit – Taktiken, SMT-Entladung, kubische Reduktionen und
explizit zitierte `@framework(id, "citation")`-Axiome – erzeugt Beweisterme,
die von `verum_kernel` geprüft werden, dem Kernel im LCF-Stil, der der
**einzige** vertrauenswürdige Prüfer in Verums Stack ist. Er unterliegt einem
Audit-Budget für eine einzelne Prüferperson bzw. eine einzelne Sitzung und liefert eine umfangreiche
Lib-Testsuite aus, die jede Typregel absichert.

```bash
$ verum audit --framework-axioms    # alle postulierten externen Axiome auflisten
$ cargo test -p verum_kernel        # Testsuite des vertrauenswürdigen Kernels erneut ausführen
```

Ein Fehler irgendwo außerhalb des Kernels äußert sich als „gültiges Programm
abgelehnt“ oder „Zertifikat-Replay fehlgeschlagen“, niemals als „falsches Theorem
akzeptiert“. Siehe **[Architektur → vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**.

## Vertiefung: Formale Beweise & kubische HoTT {#going-deeper-formal-proofs-cubical-hott}

Sobald Sie mit alltäglichem Verum (Records, Protokollen,
Verfeinerungen, Kontexten und `requires` / `ensures`-Verträgen) vertraut sind, können Sie
jederzeit tiefere Schichten der formalen Verifikation hinzuschalten, wenn eine Domäne dies
erfordert:

- **[Formale Beweise](/de/docs/verification/proofs)** – strukturierte
  Induktion, rechnerische (`calc`) Ketten, `have` / `show`-Schritte und
  benutzerdefinierte Taktiken.
- **[Kubisch & HoTT](/de/docs/verification/cubical-hott)** – Pfadtypen
  (`HottPath<T>(a, b)`), `transport`, `hcomp` und berechenbare
  Univalenz für höheres Gleichungsschließen.
- **[Framework-Axiome](/de/docs/verification/framework-axioms)** –
  mit Zitationen versehene externe mathematische Postulate, auditiert mit
  `verum audit --framework-axioms`.

## Wie es weitergeht {#where-to-next}

Jedes oben genannte Feature hat ein eigenes Kapitel:

- **Mentales Modell & Rosetta-Stein**: [/docs/getting-started/mental-model](/de/docs/getting-started/mental-model)
- **Typen**: [/docs/language/types](/de/docs/language/types)
- **Verfeinerungstypen**: [/docs/language/refinement-types](/de/docs/language/refinement-types)
- **Abhängige Typen**: [/docs/language/dependent-types](/de/docs/language/dependent-types)
- **Referenzen & Speicher**: [/docs/language/memory-model](/de/docs/language/memory-model)
- **Kontextsystem**: [/docs/language/context-system](/de/docs/language/context-system)
- **Async**: [/docs/language/async-concurrency](/de/docs/language/async-concurrency)
- **Graduelle Verifikation** (13 Strategien + `assume`, 2-Schicht-Dispatch): [/docs/verification/gradual-verification](/de/docs/verification/gradual-verification)
- **Formale Beweise**: [/docs/verification/proofs](/de/docs/verification/proofs)
- **Kubisch & HoTT**: [/docs/verification/cubical-hott](/de/docs/verification/cubical-hott)
- **Framework-Axiome** (Vertrauensgrenze): [/docs/verification/framework-axioms](/de/docs/verification/framework-axioms)
- **Vertrauenswürdiger Kernel** (TCB im LCF-Stil): [/docs/architecture/trusted-kernel](/de/docs/architecture/trusted-kernel)
- **Metaprogrammierung**: [/docs/language/meta/overview](/de/docs/language/meta/overview)
