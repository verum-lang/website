---
sidebar_position: 3
title: Graduelle Verifikation
description: Die dreizehnstufige Leiter von Laufzeitzusicherungen bis zu kreuzvalidierten Beweiszertifikaten und Kohärenzprüfungen.
locale: "de"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/de/docs/foundations/gradual-verification"
---

# Graduelle Verifikation {#gradual-verification}

Verifikation in Verum ist ein **Spektrum**, kein Modus. Ein einziges Programm erstreckt sich typischerweise über die dreizehn Strategien — `runtime` bei Prototypen, `formal` bei Geschäftslogik, `certified` auf jener einen Seite Code, die stimmen muss, weil sonst die Rakete vom Himmel fällt.

Diese Seite erklärt die Leiter, ihre Semantik, ihre Kosten und wann man eine Sprosse höher steigt.

## Schnellstart {#quick-start}

Kombinieren Sie einen verfeinerten Typ, eine geprüfte Funktionsnachbedingung und ein per SMT entlastetes Theorem in einem einzigen ausführbaren Modul:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## Prinzip: Absicht, nicht Backend {#principle-intent-not-backend}

`@verify(...)` nimmt eine **Strategie**, keinen Solver-Namen. Der Compiler delegiert auf Basis der Zielform über seinen Capability-Router an einen einzelnen Adapter, das Portfolio, Synthese oder reine Taktiksuche. Wenn eine künftige Version ein besseres Backend hinzufügt, ändern sich Ihre Annotationen nicht.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

Das Attribut `@verify(formal)` sagt „verwende, was immer funktioniert“. Der Router untersucht die Theorie der Verpflichtung — lineare Ganzzahlarithmetik, quantorenfreie Arrays, Bitvektoren — und wählt entsprechend einen Adapter aus.

Siehe [verification/smt-routing](/de/docs/verification/smt-routing) für die Dispatch-Regeln.

## Die dreizehn Strategien {#the-thirteen-strategies}

Die eigene Aufzählung der Grammatik (`grammar/verum.ebnf`):

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**Absicht**: „zur Laufzeit prüfen“.

- `assert`, `requires`, `ensures` und Verfeinerungsprädikate werden zu **Laufzeit-Panics**.
- Kein SMT. Kein statischer Beweis.
- Kosten: Nanosekunden bis Mikrosekunden pro Aufruf; die Prüfung entfällt, wenn `debug_assert` verwendet wird und ein Release-Build vorliegt.
- Einsatz: Prototypen, explorativer Code, heißer Code, bei dem die Invariante noch nicht vollständig bekannt ist.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures werden zur Laufzeit geprüft
}
```

### `static` {#static}

**Absicht**: „prüfen, was das Typsystem leisten kann“.

- Datenfluss: ungenutzter veränderlicher Zustand, uninitialisierte Lesezugriffe, fehlende Match-Zweige.
- CBGR: Referenzstufen (siehe [language/cbgr](/de/docs/language/cbgr)).
- Verfeinerungstypisierung, sofern das Prädikat SMT-nativ und entscheidbar ist.
- Für nicht-triviale Verpflichtungen läuft kein Solver — diese werden zu Laufzeitprüfungen.
- Kosten: nur Kompilierungszeit; aktivierbar über `@verify(static)`,
  `[verify].default_strategy = "static"` oder `verification = "static"` in
  einem Build-Profil.
- Einsatz: überall dort, wo die statischen Prüfungen des Compilers ausreichen.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // keine Prüfung auf Division durch null nötig
}
```

### `formal` {#formal}

**Absicht**: „jede Verpflichtung mit der SMT-Engine beweisen“.

- Alle SMT-entladbaren Ziele werden an den Solver gesendet.
- Der Solver läuft mit dem konfigurierten Timeout (`[verify].solver_timeout_ms`
  beträgt standardmäßig 10 000 ms in `verum.toml`; `verum verify --timeout`
  verwendet auf der CLI standardmäßig 120 s).
- Unerfüllbare Ziele werden zu Kompilierungsfehlern mit einem Gegenbeispiel.
- Kosten: 10 ms – 10 s pro Verpflichtung.
- Einsatz: Geschäftslogik, Domäneninvarianten, kritische Funktionen in regulären Diensten.
- Dies ist **die empfohlene Startstufe**. Sie fängt den Großteil der Verifikationsgewinne ab, ohne die Kompilierungszeiten auszubremsen.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**Absicht**: „hier ist mein Taktikbeweis — prüfe ihn nach“.

Historisch ein Alias von `formal`; heute eine **eigenständige** Strategie:

- Die Nutzerin oder der Nutzer liefert einen `proof { … }`-Taktikblock; der vertrauenswürdige Kernel prüft ihn nach.
- Unbegrenzte Nutzerzeit, mechanisch geprüftes Ergebnis; erlaubt Induktion und alles Weitere, was SMT allein nicht erreicht (ν = ω + 1 — die erste Sprosse, die reines SMT dominiert).
- Einsatz: Theoreme (im Unterschied zu Code-Verträgen), alles mit Induktion oder einer Lemma-Zerlegung.

### `fast` {#fast}

**Absicht**: „beweise schnell so viel wie möglich; stufe den Rest zur Laufzeitprüfung herab“.

- SMT mit engem Timeout (`0,3×` des Basiswerts `[verify].solver_timeout_ms`).
- Verpflichtungen, die das Timeout überschreiten, werden stillschweigend zu Laufzeitprüfungen herabgestuft.
- Der Compiler protokolliert Verifikationszeiten und Kostenaufschlüsselungen (siehe `verum verify --profile --show-cost`).
- Kosten: 3× schneller als `formal` bei der Kompilierung; null zusätzliche Laufzeitkosten für bewiesene Verpflichtungen, geringe Kosten für herabgestufte.
- Einsatz: iterative Entwicklungsschleifen, CI auf Branches, wenig kritischer Code, bei dem die Build-Zeit den Hauptengpass bildet.

Zielkonflikt: Sie könnten Code mergen, den die strengere Strategie abgelehnt hätte. Führen Sie vor dem Release `@verify(formal)` auf `main` aus.

### `complexity_typed` {#complexitytyped}

**Absicht**: „entlade die Polynomialzeit-Verpflichtungen innerhalb einer Bounded-Arithmetic-Theorie“.

- Bounded-Arithmetic-Verifikation: Die Verpflichtung wird durch das auf Pragma-Ebene gewählte Stratum `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` geleitet.
- Sitzt auf der Leiter strikt zwischen `fast` und `formal` (ν = 3).
- CI-Budget ≤ 30 s; UNKNOWN stuft wie `fast` auf eine konservative Annahme herab.
- Einsatz: komplexitätssensitiver Code, bei dem die *Ressourcenschranke selbst* Teil des Vertrags ist (Polynomialzeit-Garantien, Machbarkeitsbeweise).

### `thorough` {#thorough}

**Absicht**: „wirf alles parallel darauf“.

- Lässt verfügbare Solver-Adapter und eine Taktiksuchstrategie parallel um die Wette laufen.
- Der erste erfolgreiche Abschluss gewinnt.
- Fehlgeschlagene Strategien werden mit anderen Taktiken, Lemmasätzen und Heuristiken erneut versucht.
- Erfordert die vollständige Spezifikationsdisziplin: verpflichtende `decreases`-, `invariant`- und `frame`-Klauseln (ν = ω · 2).
- Kosten: 2× langsamer als `formal` in der Kompilierungszeit; null zusätzliche Laufzeitkosten.
- Einsatz: schwierige Ziele, die `formal` nicht schließen konnte; verifikationsintensive Module; der Verfeinerungsdurchlauf vor einem Release.

### `reliable` {#reliable}

**Absicht**: „zwei unabhängige Solver müssen übereinstimmen“.

Historisch ein Alias von `thorough`; heute eine **eigenständige** Strategie:

- Führt `thorough` aus und verlangt anschließend, dass **unabhängige Verifikations-Engines** übereinstimmend UNSAT zurückgeben; jede Uneinigkeit stuft auf UNKNOWN herab (ν = ω · 2 + 1).
- Kosten: ≈ 2× `thorough`.
- Einsatz: Ergebnisse, deren Zuverlässigkeit zitiert wird — Review-Gates, Absicherung gegen Solver-Bugs, Gegenprüfung vor `certified`.

### `certified` {#certified}

**Absicht**: unabhängig prüfbare Nachweise für eine exakte Aussage verlangen.

Ein Strategiename allein liefert diesen Nachweis noch nicht. Prüfen Sie die tatsächliche Nachweisart und das Checker-Ergebnis im Bericht. Übereinstimmung zwischen Solvern, eine strukturelle Zertifikatshülle oder ein Quell-Provenienz-Datensatz ist kein nativer Beweisterm. Es gibt kein allgemeines fremdes Zertifikatsarchiv, das von `verum check --export-proofs` ausgegeben wird.

Die [nativen Replay-Profile](/de/docs/tooling/native-proof-replay) bieten einen konkreten Prüfpfad für ihre zugelassenen Urteile. Ihre exakten Quellprofile unterscheiden abhängige logische Theoreme von endlichen Funktionsrumpf-Verträgen. Erfolgreiches Replay erfordert, dass die tatsächliche Aussage und das Zertifikat beide nativen Algorithmen unter der gewählten Grundlage und den gesetzten Grenzen bestehen. Nicht unterstützte Aussagen und Ressourcenerschöpfung sind explizite Nicht-Erfolge.

Der [Export fremder Projektbeweise](/de/docs/verification/proof-export) bleibt nicht verfügbar, bis die vollständige typisierte Quellaussage und der Beweis durch die Übersetzung getragen werden können. Ein Verifikationslabel begründet keine regulatorische Zertifizierung und keine Entsprechung zwischen bewiesenem Quellcode und ausführbarem Verhalten.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**Absicht**: „verifiziere nicht nur die Behauptung (α), sondern auch ihre Kohärenz mit dem Laufzeitverhalten (ε)“.

Die Kohärenzfamilie prüft zwei Artefakte gegeneinander — das statische α-Zertifikat und die ε-Seite (die Behauptung über das Laufzeitverhalten, die bei `@enact(epsilon = ...)` angebracht ist):

- **`coherent_static`** — die α-Seite wird im `certified`-Stil verifiziert, die ε-Seite wird über die *symbolische* ε-Behauptung entladen; kein Laufzeitmonitor. Polynomiell; CI-Budget ≤ 60 s (ν = ω·2 + 3).
- **`coherent_runtime`** — α-Seite `certified`, ε-Seite zur Laufzeit geprüft über die Laufzeit-ε-Monitorschicht (beachten Sie, dass `verum audit --coherent` derzeit einen ausstehenden Status meldet, während die vollständige Kernel-Verifikation der Kohärenzregel abgeschlossen wird). Trace-beschränkt; CI-Budget ≤ 5 min (ν = ω·2 + 4).
- **`coherent`** — die strenge Form: **sowohl** die α-Artikulation als auch die ε-Koordinate werden zur Kompilierungszeit entladen und der Kernel prüft beide Zertifikate nach. Einfach-exponentiell; CI-Budget ≤ 30 min (ν = ω·2 + 5).

Gestützt durch die Kohärenzmaschinerie `verum_kernel::eps_mu` (siehe [Aktisches Dual](../verification/actic-dual.md) und [graduelle Verifikation im Abschnitt Verifikation](../verification/gradual-verification.md)). Einsatz: Beweiskorpora und Kernel, bei denen eine statisch bewiesene Behauptung nachweislich zur ausführbaren Semantik passen muss und nicht bloß neben ihr existiert.

### `synthesize` {#synthesize}

**Absicht**: „prüfe nicht meine Implementierung; generiere eine aus der Spezifikation“.

- Behandelt die Spezifikation als Syntheseproblem.
- Erzeugt einen Funktionsrumpf, der die angegebenen `requires`- / `ensures`-Klauseln bzw. die Typsignatur beweisbar erfüllt.
- Nützlich für einfachen algebraischen Code, Lookup-Tabellen und Zustandsautomaten, die von Hand zu mühsam zu schreiben sind.
- Kosten: such­tiefen­begrenzt — 5× `formal` in praktischen Fällen.
- Einsatz: Boilerplate-Generierung, Probleme nach dem Muster „Ich weiß, was ich will, aber nicht, wie ich hinkomme“.

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // Rumpf vom Compiler synthetisiert
}
```

Die Synthese-Engine ist begrenzt; komplexe Syntheseziele (mit Existenzquantoren oder Rekursion) schlagen derzeit fehl. Schreiben Sie den Code lieber selbst und nutzen Sie `formal`, sofern die Funktion nicht wirklich mechanisch ist.

## Standard ohne `@verify`-Annotation {#default-without-a-verify-annotation}

Nicht annotierte Funktionen folgen dem aktiven Projektprofil und den
Manifest-Vorgaben: Die Profile `application` und `systems` verwenden sowohl in
`dev` als auch in `release` standardmäßig **`runtime`**, während das Profil
`research` standardmäßig **`formal`** (`dev` / `test`) und **`certified`**
(`release`) verwendet. Unabhängig davon ist `[verify].default_strategy` in
`verum.toml` standardmäßig auf **`"formal"`** eingestellt (mit
`solver_timeout_ms = 10000`).

Um die projektweiten Verifikationsstandards explizit zu konfigurieren:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## Eine realistische Mischung {#a-realistic-mixture}

```verum
// Heißer Pfad, aggressiv bewiesen
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Domänenlogik; SMT mit voller Kraft
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Gewöhnlicher Code — folgt dem Standard des aktiven Profils
public fn format_duration(d: Duration) -> Text { ... }

// Prototyp-Code; später verfeinern
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Jede Annotation ist explizit. Beim Review können Sie nach Strategielabels scannen und fragen: „Warum steht das noch auf `runtime`?“ oder „Verdient diese Funktion `certified`?“.

## Die Leiter hinaufsteigen {#moving-up-the-ladder}

Der Aufstieg ist **mechanisch**:

1. Beginnen Sie bei `runtime`. Schreiben Sie Zusicherungen. Testen Sie.
2. Prüfen Sie `verum verify --profile --show-cost` (oder `verum verify --ladder`) — es meldet Laufzeiten pro Funktion, Kostenaufschlüsselungen und Urteile je Strategie.
3. Annotieren Sie heiße Invarianten mit Verfeinerungstypen oder `ensures`-Klauseln.
4. Steigen Sie auf `@verify(formal)` um; der Compiler erzeugt SMT-Verpflichtungen.
5. Eskalieren Sie für den kritischen Ausschnitt auf `@verify(thorough)` oder `@verify(certified)`.

Bei jedem Schritt **ändert sich der Code nicht** — nur die Garantie ändert sich.

## Kostenübersicht {#costs-summary}

| Strategie        | Kompilierungszeit vs. Basislinie | Laufzeitkosten        |
|------------------|----------------------------------|-----------------------|
| `runtime`        | gleich                           | Panic-Prüfung pro Aufruf |
| `static`         | gleich (Basislinie)              | null                  |
| `fast`           | +5–15 % pro Funktion             | einige Panic-Prüfungen |
| `complexity_typed` | begrenzt (≤ 30 s CI-Budget)    | null (UNKNOWN stuft ab wie `fast`) |
| `formal`         | +20–50 % pro Funktion            | null                  |
| `proof`          | Zeit für selbst verfasste Taktiken; Kernel-Nachprüfung ist schnell | null |
| `thorough`       | +50–150 % pro Funktion           | null                  |
| `reliable`       | ≈2× `thorough` (zwei Solver)     | null                  |
| `certified`      | +200–500 % pro Funktion          | null                  |
| `coherent_static` | polynomiell (≤ 60 s CI-Budget)  | null                  |
| `coherent_runtime` | ≤ 5 min CI-Budget              | ε-Monitor auf verfolgten Pfaden |
| `coherent`       | einfach-exponentieller Worst Case | null                 |
| `synthesize`     | +500 %+ pro Funktion             | null                  |

Relativ zu einer vollständig unverifizierten Basislinie. Reale Zahlen hängen von der Zielkomplexität ab; rechnen Sie bei gut abgestimmten Projekten eher mit 10× und in den seltenen pathologischen Fällen mit 100×.

## Was graduell *nicht* bedeutet {#what-gradual-does-not-mean}

Graduelle Verifikation bedeutet nicht „mehr zahlen, um mehr zu bekommen“. SMT-Entladung ist **zur Laufzeit kostenlos** — bewiesene Verpflichtungen werden vollständig entfernt.

Was Sie bezahlen, sind Kompilierungszeit und der kognitive Aufwand, die Invariante zu formulieren. Das *Produkt* — die Binärdatei — wird oft **kleiner**, wenn mehr bewiesen ist, weil redundante Laufzeitprüfungen wegfallen.

Graduell bedeutet auch keine **Kontinuität** des Vertrauens: Eine `runtime`-Funktion wird von einem `formal`-Aufrufer nicht teilweise vertraut. Die eigene `formal`-Annotation des Aufrufers bedeutet „beweise deine Verpflichtungen“; stammen einige davon aus einem `runtime`-Aufrufziel, betrachtet der Solver sie als Axiome — was in der Beweisausgabe und in jedem elaborierten `.vproof`-Zertifikat klar markiert ist (nachgeprüft über `verum check-proof`).

## Zusammenspiel von `@verify`-Strategien über Aufrufgrenzen hinweg {#interaction-with-verify-strategies-across-call-boundaries}

Wenn eine `@verify(formal)`-Funktion eine `@verify(runtime)`-Funktion aufruft:

- Das `ensures` des Aufrufziels wird zu einer **Annahme zur Kompilierungszeit** im Kontext des Aufrufers.
- Das `requires` des Aufrufziels muss an der Aufrufstelle weiterhin entladen werden (durch die Strategie des Aufrufers).

Dies ist die einzige Stelle, an der Strategien nicht strikt additiv sind — aber es ist der richtige Standard. Er ermöglicht die Architektur „formaler Kern, Laufzeit-Hülle“: Hüllenfunktionen verwenden `runtime`, beweisen nichts, aber ihre Signaturen speisen die Beweise des Kerns.

## Werkzeuge {#tooling}

- **`verum check`** — Typprüfung und statische Prüfungen unter der aktiven Konfiguration ausführen.
- **`verum check -Z verify.default_strategy=formal`** (oder **`verum build --verify formal`**) — die Standard-Verifikationsstrategie vorübergehend über die CLI überschreiben.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — Verifikationszeiten pro Funktion, Kostenaufschlüsselungen und Urteile der 13-Strategien-Leiter melden (`--export <PATH>` übergeben, um JSON zu speichern).
- **[Natives Beweis-Replay](/de/docs/tooling/native-proof-replay)** — prüft ein exaktes natives Urteil oder eine unterstützte Quelldeklaration unter einem expliziten Profil.

Siehe [tooling/cli](/de/docs/tooling/cli) für die vollständige Befehlsübersicht.

## Siehe auch {#see-also}

- **[Ingenieurprinzipien](/de/docs/foundations/principles)** — Prinzip 4.
- **[verification/gradual-verification](/de/docs/verification/gradual-verification)** — die Mechanik, wie Strategien sich zusammensetzen.
- **[verification/smt-routing](/de/docs/verification/smt-routing)** — wie der Router Backends auswählt.
- **[verification/proofs](/de/docs/verification/proofs)** — ein durchgearbeitetes Beispiel, das eine Funktion die Leiter hinaufstuft.
- **[language/proof-dsl](/de/docs/language/proof-dsl)** — Beweise auf Theorem-Ebene, die die Strategien `formal` / `certified` stützen.
