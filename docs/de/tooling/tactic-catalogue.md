---
sidebar_position: 11
title: Taktikkatalog
description: "Verum-Dokumentation: Taktikkatalog."
locale: "de"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/de/docs/tooling/tactic-catalogue"
---

# `verum tactic` — Taktik-Kombinatorkatalog für den industriellen Einsatz {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

Diese Seite ist die vollständige Referenz für Verums Taktiksystem — geschrieben für Entwicklerinnen und Entwickler, die noch nie ein Theorem bewiesen haben. Wir beginnen bei den Grundlagen (was *ist* eine Taktik? Warum brauchen wir sie?), bauen das Denkmodell des Beweiszielstapels auf und tauchen erst dann in die 15 kanonischen Kombinatoren und ihre algebraischen Gesetze ein.

Am Ende wissen Sie:

- Was ein Beweisziel ist und wie Verum es darstellt.
- Warum Beweise Taktik für Taktik aufgebaut werden, wobei der Kernel jeden Schritt prüft.
- Welche 15 kanonischen Kombinatoren sich zu jedem Verum-Beweis zusammensetzen lassen.
- Welche 12 algebraischen Gesetze der Beweisvereinfacher nutzt, um Taktikausdrücke zu kanonisieren.
- Wie `verum tactic list / explain / laws` den Katalog programmgesteuert bereitstellt.

Wenn Sie Coq / Lean / Isabelle bereits kennen, springen Sie direkt zu **[Die 15 kanonischen Kombinatoren](#the-15-canonical-combinators)**. Wenn Sie noch nie einen Beweis geschrieben haben, beginnen Sie hier.

---

## Schnellstart {#quick-start}

Entladen Sie zwei algebraische Identitätstheoreme mit `proof by auto` im selben
Modul wie ein ausführbares `fn main()`:

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## Was ist eine Taktik? {#what-is-a-tactic}

Ein **Theorem** ist eine Behauptung: „Für jede ganze Zahl `x` gilt: Wenn `x > 0`, dann `succ(x) > 0`.“ Ein **Beweis** ist die Konstruktion, die diese Behauptung rechtfertigt.

In einer Programmiersprache ohne Beweisunterstützung ist die Behauptung nur ein Kommentar. In Verum schreiben Sie das Theorem zusammen mit seinem Beweis, und der **Kernel** — Verums kleiner, vertrauenswürdiger Kern — akzeptiert den Beweis nur dann, wenn jeder Inferenzschritt gültig ist. Sobald der Kernel akzeptiert, gehört das Theorem für immer zum Korpus, und keine spätere Änderung kann es untergraben.

Doch wie *konstruieren* Sie den Beweis? Sie könnten den gesamten Beweisterm von Hand schreiben — jede Variablenbindung, jeden Typaufstieg, jeden Aufruf einer Kernel-Regel. Für ein einzeiliges Theorem ist das machbar; für einen echten Korpus ist es unmöglich zu schreiben. Ein typisches Verum-Theorem erzeugt unter der Haube Dutzende von Kernel-Regel-Anwendungen.

Eine **Taktik** ist eine kleine Anweisung der Form „Führe diesen Beweisschritt auf dem aktuellen Beweisziel aus.“ Beispiele:

- `intro` — „Wenn das Beweisziel `forall x. P(x)` lautet, führe `x` ein und reduziere das Beweisziel auf `P(x)`.“
- `apply succ_pos` — „Das Lemma `succ_pos` beweist etwas, dessen Konklusion zu meinem Beweisziel passt; wende es an.“
- `auto` — „Probiere die Standardautomatisierung: Vereinfachung, Reflexivität, Entscheidungsverfahren usw.“

Sie schreiben Beweise als **Folgen von Taktiken**. Der Kernel schreitet jede Taktik ab, verifiziert ihre Wirkung und akzeptiert entweder (das Beweisziel ist abgeschlossen) oder lehnt ab (ein Fehler teilt Ihnen mit, was schiefgelaufen ist). Sie konstruieren Kernel-Terme niemals direkt — das erledigen die Taktiken für Sie.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // x und die Hypothese x > 0 einführen
        apply add_pos_pos        // succ(x) = x + 1; beide Summanden positiv
        auto                     // alle verbleibenden trivialen Beweisziele schließen
    };
```

Drei Taktiken → vom Kernel akzeptiertes Theorem. Keine rohen Beweisterme weit und breit.

---

## Das Modell des Beweiszielstapels {#the-goal-stack-model}

Wenn der Kernel mit der Prüfung eines Beweises beginnt, präsentiert er Ihnen genau ein **Beweisziel** (Goal): das Theorem, das Sie beweisen möchten (die `ensures`-Klausel kombiniert mit dem lokalen Kontext — Variablen, Hypothesen, Lemmas im Gültigkeitsbereich).

Jede Taktik bewirkt eines von drei Dingen:

1. **Schließt das Beweisziel** — der Kernel markiert den Beweis für dieses Beweisziel als abgeschlossen. Keine weitere Arbeit nötig.
2. **Ersetzt das Beweisziel durch ein kleineres Beweisziel** — z. B. reduziert `intro` auf `P -> Q` das Beweisziel auf `Q` (wobei `P` in den Hypothesenkontext wandert).
3. **Teilt das Beweisziel in mehrere Beweisziele auf** — z. B. erzeugt `split` auf `A ∧ B` zwei Beweisziele: `A` und `B`. Jedes muss getrennt abgeschlossen werden.

Zu jedem Zeitpunkt ist Ihr Beweiszustand also ein **Stapel offener Beweisziele**. Der Beweisrumpf muss mit leerem Stapel enden. Schließt eine Taktik eines von drei Beweiszielen, bleiben zwei übrig; die nächste Taktik arbeitet auf dem obersten Element des Stapels.

Dies ist die Grundlage der **Fokus-Kombinatoren** weiter unten (`all_goals`, `index_focus`, `named_focus`, `per_goal_split`): Mit ihnen lenken Sie die Aufmerksamkeit gezielt auf den Stapel offener Beweisziele statt nur auf das oberste Element.

---

## Was bedeutet „vom Kernel geprüft“? {#what-does-kernel-checked-mean}

Verum folgt dem **LCF-Prinzip**: Nur ein kleiner Kern (der Kernel) ist vertrauenswürdig, Beweisterme zu konstruieren. Jede Taktik, egal wie raffiniert, gibt letztlich eine Anwendung einer Kernel-Regel aus, die der Kernel prüft. Lehnt der Kernel ab, schlägt die Taktik fehl — es gibt keinen Weg, einen fehlerhaften Beweis festzuschreiben.

Das bedeutet:

- Eine fehlerhafte benutzerdefinierte Taktik kann laut fehlschlagen, aber niemals ein falsches Theorem erzeugen.
- Ein von einem LLM erzeugter Beweisschritt (siehe **[LLM-Taktik-Protokoll](/de/docs/tooling/llm-tactic)**) wird vom Kernel erneut geprüft; LLM-Halluzinationen können den Korpus nicht verunreinigen.
- Eine fehlkonfigurierte Automatisierung (`auto` gibt einen falschen Term zurück) wird an der Grenze abgefangen, nicht erst nachdem der Beweis übernommen wurde.

Der Kernel ist klein (eine feste Menge von Inferenzregeln — 17 Typisierungs- und Konversionsregeln im portablen nativen `proof_checker`, 25 auditierte Regeln, die über `verum audit --kernel-rules` ausgegeben werden, sowie 38 typisierte Varianten in `verum_kernel::proof_tree::KernelRule`; siehe **[Vertrauenswürdiger Kernel](/de/docs/verification/trusted-kernel)**). Alles, worüber Sie auf dieser Seite lesen, liegt **außerhalb** des Kernels: Taktiken, Kombinatoren, Vereinfacher, Beweissuche. Dem Kernel ist es gleichgültig, welche Taktik einen Term erzeugt hat; er prüft nur, ob der Term wohlgeformt ist. Diese Trennung macht Verums Vertrauensgrenze so eng.

---

## Warum Kombinatoren? {#why-combinators}

Eine kleine Menge von Taktiken behandelt einzelne Beweisziele, aber Sie müssen sie zusammensetzen: „Mach dies, dann das“; „Versuche dies, falle sonst auf jenes zurück“; „Wiederhole dies, bis sich das Beweisziel nicht mehr ändert“; „Wende dies auf jedes verbleibende Beweisziel an“. Diese Kompositionen sind die **Kombinatoren**.

Verum liefert genau 15 kanonische Kombinatoren, weil sie jedes Kompositionsmuster ohne Überschneidung und ohne Lücke abdecken:

| Bedarf | Kombinator |
|---|---|
| zwei Taktiken nacheinander ausführen | `seq` (`a ; b`) |
| `a` versuchen; schlägt es fehl, `b` versuchen | `orelse` (`a \|\| b`) |
| mehrere Alternativen versuchen, erste funktionierende behalten | `first_of` (`first { … }`) |
| Taktik bis zu einem Fixpunkt ausführen | `repeat` |
| dasselbe, jedoch durch eine Anzahl begrenzt | `repeat_n` |
| Taktik versuchen; bei Fehlschlag nichts tun | `try` |
| sich auf das vollständige Schließen des Beweisziels festlegen | `solve` |
| eine Taktik, die immer ohne Wirkung erfolgreich ist | `skip` |
| eine Taktik, die immer fehlschlägt | `fail` |
| eine Taktik auf jedem offenen Beweisziel ausführen | `all_goals` |
| auf das i-te offene Beweisziel fokussieren | `index_focus` |
| über ein Label auf ein Beweisziel fokussieren | `named_focus` |
| Zweige eins-zu-eins auf die offenen Beweisziele verteilen | `per_goal_split` |
| einen Zwischenfakt im Vorwärtsstil einführen | `have` |
| ein Lemma mit expliziten Argumenten anwenden | `apply_with` |

Zusammen bilden sie eine kleine, vollständige Algebra. Der Beweisvereinfacher nutzt die unten stehenden algebraischen Gesetze, um Taktikausdrücke zu kanonisieren, bevor der Kernel sie zu Gesicht bekommt — `skip ; t` wird zu `t`, `(t || u) || v` wird zu `t || (u || v)` und so weiter.

---

## Durchgängiges Praxisbeispiel {#end-to-end-worked-example}

Beweisen wir ein Theorem von Grund auf und verwenden dabei ausschließlich die kanonischen Kombinatoren.

Die Behauptung: **Für jede ganze Zahl x gilt: Wenn x positiv ist, dann ist auch x + 1 positiv**.

```verum
mount core.proof.tactics.*;          // Standardtaktiken in den Gültigkeitsbereich holen

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // Schritt 1: die Hypothese `x > 0` als benannte Hypothese `h`
        // in den lokalen Kontext einführen.
        intro h

        // Schritt 2: das Beweisziel mittels einfacher Arithmetik umformen.
        // `linarith` ist ein Entscheidungsverfahren für lineare Arithmetik
        // über ganzen Zahlen — es sieht `h : x > 0` und beweist
        // `x + 1 > 0`.
        linarith
    };
```

Zwei Taktiken. Der Kernel arbeitet sie ab:

- `intro h` — sieht `forall x. x > 0 -> x + 1 > 0` (das elaborierte Beweisziel); führt `x` ein und bindet `x > 0` als `h`; neues Beweisziel: `x + 1 > 0`.
- `linarith` — sieht das Beweisziel `x + 1 > 0` mit `h : x > 0` im Gültigkeitsbereich; führt das Entscheidungsverfahren für lineare Arithmetik aus; erzeugt einen geschlossenen Beweis; der Beweiszielstapel ist nun leer.

Beweis abgeschlossen. Der Kernel gibt das Zertifikat aus, der Closure-Hash wird gespeichert (siehe **[Inkrementeller Cache](/de/docs/tooling/incremental-cache)**), und das Theorem gehört dauerhaft zum Korpus.

Wenn Sie eine falsche Taktik schreiben — etwa `apply some_nonsense_lemma` —, erzeugt der Kernel eine strukturierte Ablehnung, die Ihnen mitteilt, welcher Schritt fehlgeschlagen ist und warum. Siehe **[Beweisreparatur](/de/docs/tooling/proof-repair)** für die Engine strukturierter Vorschläge, die aus solchen Ablehnungen umsetzbare Korrekturen macht.

---

## Die 15 kanonischen Kombinatoren {#the-15-canonical-combinators}

Der Katalog ist die **einzige maßgebliche Quelle** für Verums Taktiksystem. IDE-Vervollständigung, Dokumentationsgenerator, Beweisvereinfacher und CI-Formprüfungen lesen alle aus ihm. Der Unterbefehl `verum tactic` stellt den Katalog programmgesteuert bereit.

### Kategorien {#categories}

Die 15 Kombinatoren gliedern sich in 5 konzeptionelle Kategorien:

| Kategorie | Mitglieder | Rolle |
|---|---|---|
| **identity** | `skip`, `fail` | Neutrale Elemente für `seq` / `orelse` (algebraische Neutralität). |
| **composition** | `seq`, `orelse`, `first_of` | Mehrere Taktiken zu einer kombinieren. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | Auswertungsfluss steuern (Schleifen, Soft-Fail, Total-Schließ-Wächter). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | Aufmerksamkeit über den Stapel offener Beweisziele lenken. |
| **forward** | `have`, `apply_with` | Vorwärtsverkettung im Stil von Lean / SSReflect. |

`verum tactic list --category <C>` filtert nach Kategorie; `verum tactic explain <name>` gibt die vollständige Dokumentation zu einem einzelnen Kombinator aus.

### Identität (`identity`) {#identity}

#### `skip` {#skip}

Identitätstaktik. Immer erfolgreich, lässt den Beweiszustand unverändert. Neutrales Element für `seq`: `skip ; t ≡ t ≡ t ; skip`.

Man würde `skip` niemals allein schreiben, aber in bedingten Kombinatoren ist es tragend:

```verum
if has_hypothesis(h) { intro } else { skip }
```

Ist `h` im Gültigkeitsbereich, läuft `intro`; andernfalls kollabiert das Konditional zu einem No-Op.

#### `fail` {#fail}

Immer fehlschlagende Taktik. Neutrales Element für `orelse`: `fail || t ≡ t`. Zwingt den Autor dazu, einen erfolgreichen Zweig in Ketten bereitzustellen, in denen ein Durchfallen auf „nichts tun“ ein Fehler wäre:

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      MUSS das Beweisziel schließen; kein Fallback.
```

### Komposition (`composition`) {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

Sequenzielle Komposition: Führe `t1` aus und anschließend `t2` auf jedem resultierenden Teilziel. Assoziativ; der Vereinfacher kanonisiert auf Rechtsassoziativität.

```verum
intro ; split ; auto
```

Dies führt `intro` aus, dann auf jedem offenen Beweisziel `split` und schließlich auf jedem resultierenden Beweisziel `auto`.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

Auswahl: Versuche `primary`; schlägt es fehl, versuche `fallback`. Der erste Erfolg gewinnt. Wird stark in Dispatch-Ketten eingesetzt:

```verum
ring || nlinarith
```

`ring` ist schnell, behandelt aber nur Ring-Identitäten; `nlinarith` ist langsamer, aber allgemeiner. Zuerst `ring` versuchen; bei Fehlschlag zurückfallen.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

First-Success-Auswahl über eine Liste. Äquivalent zu verschachteltem `orelse`, liest sich aber ab drei Alternativen deutlich besser. Die einelementige Form kollabiert: `first_of([t]) ≡ t`.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// Akzeptiert ebenfalls die Listenform mit Kommas:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### Steuerung (`control`) {#control}

#### `repeat` {#repeat}

Unbeschränkte Wiederholung. Stoppt beim Fixpunkt oder wenn der Rumpf fehlschlägt bzw. keinen Fortschritt erzielt. Terminierung wird durch den „Goal-unchanged“-Detektor der Beweiszustandsverwaltung garantiert — jede Taktik, die den Zustand nicht voranbringt, beendet die Schleife.

```text
repeat { simp ; rewrite_with(assoc) }
```

Dies vereinfacht und schreibt so lange um, bis sich der Term stabilisiert.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

Beschränkte Wiederholung; führt `body` höchstens `count`-mal aus. Zwei algebraische Abkürzungen nutzt der Vereinfacher aus:

- `repeat_n(0, t) ≡ skip` — null Iterationen können keine Arbeit verrichten und kollabieren daher.
- `repeat_n(1, t) ≡ t` — eine einzelne Iteration ist schlicht der Rumpf; Schleifen-Overhead ist erst ab `n ≥ 2` beobachtbar.

#### `try` (`try { t }`) {#try-try-t}

Soft-Fail. Führt `body` aus; schlägt es fehl, bleibt der Beweiszustand unverändert und `try` ist dennoch erfolgreich. Entzuckert zu `t || skip`.

```verum
try { norm_num } ; auto
```

Führt `norm_num` aus, sofern es anwendbar ist; andernfalls bleibt der Zustand unberührt und es geht weiter. Nützlich als „Nice-to-have“-Präfix.

#### `solve` (`solve { t }`) {#solve-solve-t}

**Total-Schließ-Wächter.** Führt `body` aus; bleibt irgendein Beweisziel offen, SCHLÄGT die gesamte Taktik FEHL. Dies ist der stärkste Vertrag, den ein Kombinator deklarieren kann: Er verpflichtet sich dazu, das fokussierte Beweisziel vollständig zu schließen.

```verum
solve { intro ; auto }   // verpflichtet sich, das Beweisziel vollständig zu schließen
```

Algebraisches Gesetz: `solve { skip } ≡ fail`, wann immer noch offene Beweisziele verbleiben. Setzen Sie `solve` an Beweisblättern ein, wo Sie ein vollständiges Schließen erwarten — falls Ihre „Automatisierung“ versehentlich ein Beweisziel offen lässt, macht `solve` dies sichtbar, statt den Beweis stillschweigend nur halb gelingen zu lassen.

### Fokus (`focus`) {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

Wendet `body` unabhängig auf jedes offene Beweisziel an. Schlägt fehl, wenn `body` bei irgendeinem Beweisziel fehlschlägt. Häufig kombiniert mit verzweigenden Taktiken:

```verum
split ; all_goals { auto }
```

Nachdem `split` zwei Beweisziele (`A` und `B`) erzeugt hat, führt `all_goals { auto }` auf jedem davon `auto` aus.

`all_goals { skip } ≡ skip` — `skip` auf jedes Beweisziel anzuwenden ist operational ein No-Op.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

Fokussiert auf das `i`-te Beweisziel (1-basiert). Führt `body` allein auf diesem Beweisziel aus; andere Beweisziele bleiben für später erhalten.

```text
split ; 1: { auto } ; 2: { ring }
```

Nachdem `split` zwei Beweisziele erzeugt hat, läuft `auto` auf dem ersten und `ring` auf dem zweiten.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

Fokussiert auf das Beweisziel mit dem Label `label`. Beweisziel-Labels stammen aus `intro_as`- / `case`-Einführungen.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

Wenn `destruct h` zwei benannte Beweisziele (`left` und `right`) erzeugt, läuft jeder Zweig nur auf dem zugehörigen markierten Teilziel.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

Verteilt Zweige eins-zu-eins auf die offenen Beweisziele. Schlägt fehl, wenn die Anzahl der Beweisziele von der Anzahl der Zweige abweicht — die strenge Übereinstimmung ist beabsichtigt: Das stillschweigende Verwerfen eines Zweigs bei weniger Beweiszielen als erwartet verdeckt Logikfehler.

```verum
split ; [ auto ; ring ]
```

Der erste Zweig behandelt das erste Beweisziel, der zweite Zweig das zweite. Hat `split` drei Beweisziele statt zwei erzeugt, schlägt die Taktik sofort fehl.

### Vorwärts (`forward`) {#forward}

Kombinatoren im Vorwärtsstil führen Zwischenfakten ein, auf die der Rest des Beweises namentlich verweisen kann. Dies steht im Gegensatz zur Rückwärtsverkettung (`intro` / `apply`), die vom Beweisziel rückwärts arbeitet.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

Hypotheseneinführung im Vorwärtsstil. Beweist `T` über `proof`, bindet das Ergebnis als `h` und fährt mit dem ursprünglichen Beweisziel fort.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

Danach steht `h` als Hypothese zur Verfügung, die Sie später im Beweis zitieren können. Schlägt fehl, wenn `proof` `T` nicht abschließt — der gebundene Name gelangt nur bei Erfolg in den Gültigkeitsbereich.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

Lemma-Anwendung mit expliziter Instanziierung. Wird verwendet, wenn die Typinferenz den richtigen Zeugen nicht selbst wählen kann. Die Argumente werden in Deklarationsreihenfolge in die Typvariablen des Lemmas eingesetzt; eine falsche Stelligkeit schlägt sofort fehl.

```text
apply add_comm with [a, b]
```

Entspricht sinngemäß `apply add_comm; instantiate(a); instantiate(b)`, jedoch in einer Zeile.

---

## Die 12 algebraischen Gesetze {#the-12-algebraic-laws}

Der Beweisvereinfacher nutzt diese Identitäten, um Taktikausdrücke vor der Auswertung zu kanonisieren. Sie zu kennen ist hilfreich, wenn Sie einen Beweisterm lesen oder debuggen — der Vereinfacher hat möglicherweise umgeformt, was Sie geschrieben haben.

| Gesetz | Aussage |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

Jedes Gesetz ist im untenstehenden JSON-Schema seinen beteiligten Kombinatoren zugeordnet.

:::note{title="Was „gilt“ bei diesen Gesetzen bedeutet"}
Acht der zwölf Gesetze besitzen ein eigenes Prädikat (`check_andthen_left_identity` und Geschwisterfunktionen in `crates/verum_smt/src/tactic_laws.rs`), das sie anhand struktureller Gleichheit von Kombinatorbäumen entscheidet; die anderen vier werden über `normalize()` geprüft. Eine Unit-Testsuite deckt sie über den primitiven Taktiken ab, und zwei dieser Tests pinnen das Inventar selbst fest — dass `SIMPLIFIER_APPLIES` exakt zwölf Einträge hat und jedes Kataloggesetz darin vorkommt —, sodass kein Gesetz stillschweigend zur bloßen Dokumentation verkommen kann.

Sie werden als **Ersetzungsregel-Identitäten auf der Kombinatoralgebra** geprüft — genau auf der Ebene, auf der der Vereinfacher sie konsumiert. Sie sind nicht maschinell als semantische Äquivalenzen über Beweiszuständen verifiziert: Die Taktik-Kombinatoren besitzen heute keinen Verum-seitigen Beweiskorpus, und `core/proof/tactics/` enthält kein `theorem`.
:::

---

## CLI-Oberfläche {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

Gibt jeden Kombinator im kanonischen Katalog mit einer einzeiligen Semantikzusammenfassung aus. Die JSON-Ausgabe verwendet ein stabiles Schema:

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

Ohne `--category` ist `count` immer 15. Mit `--category <C>` entspricht `count` der Kardinalität dieser Kategorie. Die fünf Kategorien summieren sich auf 15.

### `verum tactic explain <name>` {#verum-tactic-explain}

Vollständige Dokumentation für einen einzelnen Kombinator: Signatur, Semantik, Beispiel, die algebraischen Gesetze, an denen dieser Kombinator beteiligt ist (mit `lhs ≡ rhs`-Darstellung und Begründung) sowie ein stabiler `doc_anchor`, den der Dokumentationsgenerator verwendet.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

Unbekannte Namen erzeugen einen Exit-Code ungleich null:

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

Die 12 kanonischen algebraischen Gesetze als strukturierte Liste. Jedes Gesetz, auf das ein Kombinatoreintrag verweist, MUSS in diesem Inventar vorkommen — der Katalog ist die einzige maßgebliche Quelle sowohl für den Dokumentationsgenerator als auch für den Beweisvereinfacher.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## Mount-Baum der Standardbibliothek {#standard-library-mount-tree}

Die Verum-Standardbibliothek liefert acht themenspezifische Module unter `core.proof.tactics`. Jedes Modul exportiert `tactic`-Deklarationen, die die kanonischen Kombinatoren in domänenspezifische Namen verpacken:

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

Ein Glob-Mount holt die gesamte Bibliothek in den Gültigkeitsbereich:

```verum
mount core.proof.tactics.*;
```

Für jede gekapselte Taktik ist der zugrundeliegende Kombinator auf dieser Seite dokumentiert; für die Wrapper selbst siehe die Modulreferenz unter **[Referenz → Taktiken](/de/docs/reference/tactics)**.

---

## Eigene Kombinatoren zusammensetzen {#composing-your-own-combinators}

Benutzerdefinierte Taktiken, die mit `tactic` deklariert werden, sind First-Class-Konstrukte — sie können andere Taktiken als Argumente entgegennehmen und jeden Kombinator aus dem Katalog aufrufen:

```verum
// Domänenspezifische Abkürzung: erst ring, dann linarith, dann auto versuchen.
tactic algebra_try() {
    first { ring; linarith; auto }
}

// Solve-or-fail-Variante von auto.
tactic auto_solve() {
    solve { auto }
}

// Ein Lemma mit bis zu zwei inferierten Argumenten anwenden.
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

Der Vereinfacher wendet vor der Ausführung die 12 algebraischen Gesetze auf jeden Taktikausdruck an, sodass `algebra_try() ; skip` automatisch zu schlichtem `algebra_try()` kollabiert.

---

## CI-Einsatz {#ci-usage}

Die Form des Katalogs festzuschreiben ist das Standard-CI-Gate:

```bash
# Jeden künftigen Commit blockieren, der einen Kombinator hinzufügt/entfernt,
# ohne den Rest der Toolchain zu aktualisieren.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

Dies fängt eine Fehlerklasse ab, bei der sich eine Taktikoberfläche weiterentwickelt, ohne dass die Vereinfacher- oder Dokumentations-Pipelines entsprechend angepasst werden.

---

## Zusammenfassung des Denkmodells {#mental-model-summary}

- Eine **Taktik** ist eine kleine Anweisung für einen einzelnen Beweisschritt.
- Ein **Beweisrumpf** ist eine Folge von Taktiken, die den Stapel offener Beweisziele bis zur Leere abarbeitet.
- Der **Kernel** verifiziert jeden Schritt; Taktiken außerhalb des Kernels können keine falschen Theoreme konstruieren.
- Ein **Kombinator** setzt Taktiken zusammen: Sequenzierung, Auswahl, Iteration, Fokus, Vorwärtsverkettung.
- Verum liefert 15 kanonische Kombinatoren und 12 algebraische Gesetze, alle abrufbar über `verum tactic`.
- Der Katalog ist die einzige maßgebliche Quelle — IDE / Dokumentation / Vereinfacher / CI lesen alle aus ihm.

---

## Querverweise {#cross-references}

- **[Verifikation → Taktik-DSL](/de/docs/verification/tactic-dsl)** — Oberflächensyntax und Semantik auf Makroebene zum *Schreiben* eigener Taktiken.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** — die Grammatik des Beweisrumpfs und wie Taktiken mit dem Kernel zusammenhängen.
- **[Referenz → Taktiken](/de/docs/reference/tactics)** — vollständige Einzelreferenz für jede `tactic` in `core.proof.tactics.*`.
- **[Auto-Paper-Generator](/de/docs/tooling/auto-paper)** — nutzt das Feld `doc_anchor` für stabile formatübergreifende Hyperlinks.
- **[Beweisentwurf](/de/docs/tooling/proof-drafting)** — wenn Sie bei einem Beweisziel feststecken, fragen Sie die Vorschlags-Engine, welche Taktik als Nächstes anzuwenden ist.
- **[Beweisreparatur](/de/docs/tooling/proof-repair)** — wenn der Kernel eine Taktik ablehnt, fragen Sie die Reparatur-Engine nach gerankten strukturierten Korrekturen.
- **[LLM-Taktik-Protokoll](/de/docs/tooling/llm-tactic)** — die Fail-Closed-Schleife im LCF-Stil, die LLMs Taktiken vorschlagen lässt, ohne die Vertrauensgrenze des Kernels zu gefährden.
- **[Inkrementeller Cache](/de/docs/tooling/incremental-cache)** — sobald ein Beweis akzeptiert ist, wird sein Closure-Hash zwischengespeichert, sodass nachfolgende Läufe die erneute Kernel-Prüfung überspringen.
