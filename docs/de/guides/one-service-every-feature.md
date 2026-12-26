---
sidebar_position: 8
title: Ein Dienst, jedes Feature
description: Eine Paket-Registry, gebaut mit den Features, die Verum bietet und die meisten Sprachen nicht haben — jedes verdient sich seinen Platz anhand einer realen Regel.
locale: "de"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/de/docs/guides/one-service-every-feature"
---

# Ein Dienst, jedes Feature {#one-service-every-feature}

Eine Paket-Registry ist ein guter Ort, um zu zeigen, wofür Verum gedacht ist. Sie hat Regeln,
die zählen und leicht zu formulieren sind: Eine veröffentlichte Version geht niemals
rückwärts, ein Upload-Token wird einmal verbraucht, eine Signatur muss protokolliert werden,
Zeit ist ein Eingabeparameter statt einer impliziten Umgebungsgröße. Jede Regel unten wird
im Typsystem ausgedrückt oder vom Compiler bewiesen, und jeder Abschnitt
nennt, was die Alternative gekostet hätte.

Nichts davon ist bloße Wunschvorstellung — die Snippets unten sind fokussierte
Auszüge aus einem kompilierten, ausführbaren Paket-Registry-Dienst ohne
Speicher- und Hilfs-Boilerplate, soweit er für das gezeigte Feature nicht
relevant ist.

## Die Invariante lebt im Typ {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

Ein *Verfeinerungstyp* trägt sein Prädikat mit sich. `Component` ist nicht „ein `Int`,
den wir im Konstruktor validieren“ — es sind die ganzen Zahlen, die nicht
negativ sind, und der Compiler weiß das überall dort, wo der Typ erscheint.

Die Alternative ist ein Smart-Konstruktor samt Kommentar, und die Invariante
muss an jeder Verwendungsstelle erneut etabliert werden, weil der Typ sie vergessen
hat.

## Die zentrale Regel wird bewiesen, nicht getestet {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` wird von der formalen Verifikations-Engine für **alle** Eingaben entladen. Eine Testsuite
nimmt Stichproben; dies hier nicht.

Beide Funktionen transportieren Fakten auf Record-Ebene über die Beweisgrenze hinweg:

- `rank` nimmt einen Record entgegen, dessen *Felder* Verfeinerungen tragen (`v.major >= 0`,
  `v.minor >= 0`, `v.patch >= 0`). Der Verifizierer propagiert jede Feldverfeinerung in den
  Beweiskontext, sodass die Linearkombination als nicht-negativ bewiesen wird, ohne die
  Einschränkungen in `requires` wiederholen zu müssen.
- `bump_patch` gibt ein Record-Literal zurück und formuliert seine Nachbedingung über ein
  Feld von `result`. Explizite `field: value`-Initialisierer in einem zurückgegebenen
  Record-Literal binden jedes Feld von `result` direkt, sodass auch `result.patch > v.patch`
  statisch entladen wird.

Wenn eine Nachbedingung nicht gilt, lehnt der Compiler nicht einfach ab —
er gibt die Werte zurück, die sie brechen:

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

Das ist der Unterschied zwischen „Ihr Beweis ist fehlgeschlagen“ und „Hier ist Ihr
Gegenbeispiel.“

## Das Verbrauchen eines Tokens ist eine Compile-Time-Eigenschaft {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

Das erneute Abspielen eines Publish-Tokens ist ein Supply-Chain-Angriff. `affine` macht die
zweite Verwendung zu einem **Kompilierfehler**, abgefangen dort, wo der Fehler geschrieben wird —
statt einer Eindeutigkeitsbedingung, die erst auf der anderen Seite eines
Netzwerkaufrufs entdeckt wird, nachdem die zweite Anfrage bereits akzeptiert wurde.

## Der Verlust eines Audit-Datensatzes ist ebenfalls ein Kompilierfehler {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum trennt zwei Verpflichtungen, die die meisten Sprachen zusammenwerfen:

| Modifikator | Verpflichtung | Verwerfen (Drop) |
|---|---|---|
| `affine` | höchstens einmal | erlaubt — der Client hat aufgegeben |
| `linear` | genau einmal | **abgelehnt** — der Datensatz ginge verloren |

```
error<E303>: linear value `r` must be consumed exactly once
```

Rusts Move-Semantik liefert Ihnen die erste Zeile. Die zweite — ein Wert, der
nicht stillschweigend verworfen werden darf — ist das, was ein Transparenz-Log braucht, und es ist
eine andere Garantie.

## Der Compiler entscheidet, was rein (`pure`) ist {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

Berechnungseigenschaften — darunter `Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `Divergent` und `FFI` — werden **aus dem Rumpf abgeleitet**. `pure` ist kein Versprechen, das der
Compiler auf Treu und Glauben hinnimmt; es ist eine Behauptung, die er prüft:

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

Beachten Sie, was *nicht* abgelehnt wird: Eine `pure fn` darf ihren eigenen lokalen Variablen zuweisen. Eine
Schleife, die in `let mut acc` akkumuliert, ist genauso rein wie das `fold`, zu dem sie sich
umschreiben lässt, weil kein Aufrufer das beobachten kann. Berechnungseigenschaften
verfolgen beobachtbare Seiteneffekte, nicht syntaktische Veränderlichkeit.

In Haskell erfolgt diese Schichtung von Hand mit Monad-Transformern. Hier wird sie
inferiert, und die Annotation wird gegen die Inferenz geprüft.

## Zeit ist eine Eingabe, keine Umgebungstatsache {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

Die `using [Clock]`-Klausel ist Teil der Signatur: Ein Leser sieht, welche
Umgebungsfähigkeiten eine Funktion benötigt, und ein Test stellt eine feste Uhr bereit,
ohne den getesteten Code anzufassen.

Das ist Dependency Injection als Sprachkonstrukt statt als
Framework. Kein Container, keine Globalen, keine Reflection — und die Anforderung
ist im Typ sichtbar.

## Eine Größe ist Teil des Typs {#a-size-is-part-of-the-type}

Eine Registry speichert Digests. Ein vollständiger Digest ist 32 Byte lang und eine Anzeigevorschau
8 Byte, und sie zu verwechseln ist die Art von Fehler, die damit endet, dass sich zwei
Pakete eine Adresse teilen.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

Das Übergeben des kurzen Digests, wo der lange erwartet wird, ist ein Kompilierfehler,
und der Compiler nennt die Breiten:

```
error<E400>: Type mismatch: expected '32', found '8'
```

Kein Laufzeit-Assert, kein Kommentar über der Konstanten, keine Review-Konvention.
C++ erreicht das mit Templates und bezahlt in Diagnosen;
die meisten Sprachen erreichen es überhaupt nicht.

## Eine Aussage über das Design ist eine Deklaration {#a-claim-about-the-design-is-a-declaration}

`requires` und `ensures` beschreiben, was eine einzelne Funktion verspricht. Sie
können nicht beschreiben, was das Design als Ganzes garantiert — „eine erneute Veröffentlichung kann
ein Paket niemals rückwärts bewegen“ ist eine Aussage über die *Beziehung*
zwischen zwei Operationen, und es gibt keine einzelne Funktion, an die man sie hängen könnte.

In den meisten Sprachen lebt eine solche Aussage in einem Designdokument und driftet auseinander.
Hier ist sie eine Deklaration, die der Compiler entlädt:

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

Das zweite Konstrukt ist die Regel, die eine Registry falsch macht, wenn sie eine
Version mit zu wenig Platz in eine Ganzzahl packt: `1.2.1000` darf
`1.3.0` nicht überholen. Als Theorem wird die Feldbreite zu einer *bewiesenen*
Eigenschaft der Kodierung statt eines Kommentars neben einer Konstanten —
ändern Sie die `1000` in `rank`, und der Build hält an.

Ein Beweis, der nicht fehlschlagen kann, beweist nichts, daher hier die Gegenprobe.
Das Erweitern der Schranke auf `patch < 2000` lässt `patch = 1500` zu, die Behauptung
gilt nicht mehr, und das Theorem wird abgelehnt:

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

Theoreme werden zur Kompilierzeit entladen. Nichts führt sie aus; was läuft, ist
gewöhnlicher Code, der sich auf das verlässt, was sie etabliert haben.

## Drei Referenzstufen, pro Verwendung gewählt {#three-tiers-of-reference-chosen-per-use}

Ein Registry-Mirror gibt Paketbytes heraus. Sie pro Anfrage zu kopieren ist
Verschwendung; einen rohen Zeiger herauszugeben ist die Art, wie Mirrors CVEs bekommen. Die meisten
Sprachen beantworten das einmal, für das gesamte Programm:

- ein Garbage Collector — sicher, und Sie zahlen bei jeder Allokation für immer;
- C — kostenlos, und das Sicherheitsargument lebt in einer Review-Konvention;
- Rust — kostenlos und sicher, aber die Lebensdauer muss bei jedem Schritt beweisbar sein,
  sodass Formen, die es nicht beweisen kann, nicht ausdrückbar sind.

Verum macht daraus eine Entscheidung pro Referenz, mit einem sicheren Standard:

```verum
type Blob is { name: Text, size: Int };

// Stufe 0 — nichts hingeschrieben, und die Referenz ist generationsgeprüft
pure fn describe(b: &Blob) -> Text { b.name }

// Stufe 1 — derselbe Zugriff mit PER BEWEIS entfernter Prüfung
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| Stufe | Syntax | Kosten | Wer trägt das Argument |
|---|---|---|---|
| 0 | `&T` | `< 15 ns` Budget | die Laufzeit — ein Generationenvergleich beim Dereferenzieren |
| 1 | `&checked T` | 0 | der Compiler — die Escape-Analyse hat es bewiesen |
| 2 | `&unsafe T` | 0 | Sie, und es steht im Code |

`&checked` ist eine stärkere Aussage als `&T`, keine schwächere: Eine Referenz,
die der Compiler nicht beweisen kann, **lässt sich so nicht schreiben**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

Die Stufenmenge ist ebenfalls geschlossen — `&totallyfake T` ist ein Parse-Fehler, kein
unbekannter Modifikator, der stillschweigend ignoriert wird.

Entscheidend ist die Richtung der Beweislast. Stufe 0 ist das, was Sie bekommen, wenn Sie
nichts schreiben, sodass der unbedachte Fall der sichere ist, und der Wechsel
auf eine günstigere Stufe bewusst, lokal und für jeden Leser sichtbar bleibt.

## Was unterm Strich herauskommt {#what-this-adds-up-to}

Jedes Feature oben hat etwas ersetzt: einen Validierungskommentar, einen Test, der
Stichproben nimmt, eine Datenbank-Constraint, eine Code-Review-Konvention, ein Mocking-Framework,
eine globale Variable. Das ist der Punkt — nicht, dass die Sprache viele
Features hat, sondern dass jedes eine Aufgabe übernimmt, die die Alternative schlecht
erledigt hat.
