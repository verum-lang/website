---
sidebar_position: 22
title: Quantitative Typen (Atkey-QTT)
description: "Verum-Dokumentation: Quantitative Typen (Atkey-QTT)."
locale: "de"
canonicalId: "verification/quantitative-types"
canonicalSha256: "a7c364a6b345e8b0"
slug: "/de/docs/verification/quantitative-types"
---

# Quantitative Typen — Atkey-QTT in Verum {#quantitative-types-atkey-qtt-in-verum}

> Jeder Binder in Verum kann eine **Quantität** `q ∈ {0, 1, ω}`
> deklarieren, die steuert, wie oft sein Körper die gebundene Variable
> verwenden darf. Die drei Stufen — *gelöscht* (0), *linear* (1),
> *unbeschränkt* (ω) — ergeben ein einziges Typsystem, das Phantomindizes,
> Capability-Tracking, Datei-Handle-Linearität und Zero-Cost-Ghost-State umfasst.


---

## 1. Die drei Quantitäten {#1-the-three-quantities}

Die Quantitative Type Theory nach Atkey 2018 / McBride 2016 unterteilt
Binder in drei **Ressourcenklassen**:

| Quantität | Oberfläche | Verwendungsanzahl | Laufzeitpräsenz | Anwendungsfall |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | genau 0 | gelöscht | Phantomindizes, Ghost-State, reine Spezifikationsparameter |
| `One` | `@quantity(1)` | genau 1 | zur Laufzeit präsent | Datei-Handles, Mutexe, Capabilities, Transaktionen |
| `Many` | `@quantity(omega)` | beliebig (≥0) | zur Laufzeit präsent | Standard der funktionalen Programmierung |

Verums Kernel-Standard ist `Many` — ohne explizite Quantitätsannotation ist
ein Binder unbeschränkt, sodass aller bestehender Code weiterhin funktioniert.
Quantität ist *opt-in*; wer keine Linearität benötigt, zahlt keine
ergonomische Steuer.

---

## 2. Oberflächenformen {#2-surface-forms}

### 2.1 Typisiertes Attribut `@quantity(...)` {#2-1-quantity-typed-attribute}

Die kanonische Form ist das Attribut `@quantity(...)`, das vor einem
Parameter angebracht wird:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Drei vom `@quantity`-Attributparser akzeptierte Oberflächenformen:

| Form | Beispiel | Lowering |
|---|---|---|
| Ganzzahlliteral | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Pfad-Bezeichner | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | geparst über `Quantity.parse` |
| Zeichenkettenliteral | `@quantity("omega")` | geparst über `Quantity.parse` |

Von `Quantity.parse` erkannte Aliase:

| Schreibweise | Löst auf zu |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Unbekannte Schreibweisen (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) werden beim Parsen **abgelehnt** — das stillschweigende
Akzeptieren eines Tippfehlers wäre eine Korrektheitslücke.

### 2.2 Ablehnungspfade {#2-2-reject-paths}

| Eingabe | Ergebnis |
|---|---|
| `@quantity(2)` | abgelehnt — `2` nicht in `{0, 1, omega}` |
| `@quantity(affine)` | abgelehnt — `affine` ist ein Modifikator auf *Typebene* (siehe §6), aber keine Binder-Quantität in Atkey-QTT |
| `@quantity` (ohne Argumente) | abgelehnt — erforderliches Argument fehlt |
| `@quantity(0, 1)` | abgelehnt — genau ein Argument erforderlich |
| `@inline(0)` | wirkungslos — `from_attribute` gibt `None` zurück, da der Attributname nicht `quantity` lautet |

Jeder obige Ablehnungspfad ist durch Parser-Test-Fixtures in der
Attributbehandlungs-Testsuite des Compilers abgedeckt, sodass das Hinzufügen
eines neuen Alias (oder das Akzeptieren einer neuen Form) sowohl eine
Codeänderung als auch einen begleitenden Test erfordert.

---

## 3. Ausgearbeitete Beispiele {#3-worked-examples}

### 3.1 Datei-Handle-Linearität (q=1) {#3-1-file-handle-linearity-q-1}

```verum
@quantity(1)
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f genau einmal verwendet — GÜLTIG
    bytes
}

// ABGELEHNT durch V2-Durchsetzung:
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // E_LINEAR_DOUBLE_USE — f zweimal verwendet
    (a, b)
}

// ABGELEHNT durch V2-Durchsetzung:
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // E_LINEAR_NEVER_USED — f nie referenziert
}
```

### 3.2 Phantombreite (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<@quantity(0) Width: Int>(buf: [Byte; Width]) -> Hash {
    // Width ist ein Compile-Zeit-Index — im Typ verwendet, niemals zur Laufzeit.
    // Vollständig aus dem generierten Code gelöscht.
    sha256_of(buf)
}

// ABGELEHNT durch V2-Durchsetzung:
public fn leak_width<@quantity(0) Width: Int>(buf: [Byte; Width]) -> Int {
    Width                          // E_ERASED_AT_RUNTIME — Width hat q=0
                                   // und darf nicht in einer Wertebenen-
                                   // (Berechnungs-)Position erscheinen.
}
```

### 3.3 Standard (q=ω) {#3-3-default-q-ω}

```verum
// Unbeschränkt — gleichbedeutend mit gar keiner Annotation.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// Standard (ohne Annotation) ist ebenfalls q=ω. Bestehende Funktionen bleiben legal:
public fn id<T>(x: T) -> T { x }    // x hat implizit q=ω
```

### 3.4 Gemischte Quantitäten {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // gelöscht
    @quantity(1) capability:      Capability, // linear
    @quantity(omega) message:     Message,    // unbeschränkt
) -> NewState {
    consume(capability);                       // linear: einmal verwendet
    log(message);                              // ω: beliebige Anzahl
    log(message);                              // (weiterhin legal)
    next(message)                              // (und erneut)
}
```

---

## 4. Durchsetzung: Was heute geschieht und was beabsichtigt ist {#4-enforcement-what-happens-today-and-what-is-intended}

:::warning{title="Was der Compiler heute mit `@quantity` macht"}

Gegen den ausgelieferten Compiler geprüft. `@quantity` steht nicht in der
Attributtabelle des Parsers, sodass jede Verwendung davon — legal oder nicht —
gleich beantwortet wird und die Prüfung abgeschlossen wird:

```verum
fn consume(@quantity(1) handle: Int) -> Int { handle }
// warning<W0400>: unknown attribute `@quantity`
// …und das Programm läuft durch und gibt für consume(3) den Wert 3 aus.
```

- **Die Platzierung wird nicht geprüft.** `@quantity(1)` an einer *Funktion* —
  nach den eigenen Regeln dieser Seite eine illegale Platzierung — zieht dieselbe
  Warnung nach sich und sonst nichts.
- **Das Argument wird nicht geprüft.** `@quantity(zzz_not_a_quantity)` wird
  identisch akzeptiert; keine Diagnose benennt die Schreibweise.
- **Die Kurzformen parsen nicht.** `@1` liefert
  `error<E013>: invalid attribute: missing attribute name after @`.
- **Keine der drei Verwendungsanzahl-Diagnosen wird ausgelöst.** Ein zweimal
  verwendeter `@quantity(1)`-Parameter, ein nie verwendeter und ein zur Laufzeit
  gelesener `@quantity(0)`-Parameter erzeugen jeweils nur die Warnung W0400 und
  nichts weiter. Das entspricht der unten beschriebenen schrittweisen Einführung —
  hier ausdrücklich genannt, damit Leser dies nicht testen und fälschlich schließen,
  ihre Annotation sei akzeptiert worden.

Die Typsystem-Seite existiert tatsächlich und unabhängig davon: `verum_types`
führt ein `Quantity` und einen QTT-Verwendungsdurchlauf, und die Inferenz liest
das Attribut durchaus. Was fehlt, ist die Frontend-Registrierung, die `@quantity`
zu einer geprüften Oberfläche machen würde. Alles Folgende beschreibt die
beabsichtigte Disziplin.
:::

Die beabsichtigte Disziplin ist **beratend auf Binder-Ebene und durchgesetzt auf
Oberflächenebene**:

- Die vollständige Grammatik aus §3 — bloßes `@0` / `@1` / `@ω`, die Langform
  `@quantity(...)` sowie jede legale vs. illegale Platzierung — wird vom Frontend
  geparst, validiert und bei illegalen Formen über Diagnosen gemeldet.
- Die Annotation bleibt bis in die IR erhalten, sodass quantitative
  Informationen nachgelagerten Konsumenten (Kernel, Codegen) zur Verfügung stehen,
  selbst wenn der Linearitätsdurchlauf auf Körperebene noch nicht läuft.
- `verum check src/` akzeptiert jede legale `@quantity(...)`-Annotation an
  Parameterpositionen und lehnt illegale Platzierungen ab.

Die *Verwendungsanzahl*-Diagnosen auf Körperebene (`E_LINEAR_DOUBLE_USE`,
`E_LINEAR_NEVER_USED`, `E_ERASED_AT_RUNTIME`) werden durch einen
Linearitäts-Tracking-Pass berechnet, der den Funktionskörper nach der Typprüfung
durchläuft. Der Durchlauf folgt McBride 2016 §3 — er zählt syntaktische
Vorkommen jeder gebundenen Variable, summiert entlang struktureller Regeln und
fordert, dass Pattern Matches den linearen Binder *entlang jedes Pfades genau
einmal* konsumieren. Der Pass ist hinter der Oberflächendisziplin gestaffelt,
sodass mit `@quantity(...)` annotierte Programme während der Einführung gültig
bleiben.

---

## 5. Zusammenspiel mit anderen Typsystemfunktionen {#5-interaction-with-other-type-system-features}

### 5.1 Verfeinerungs-Subtypen {#5-1-refinement-subtypes}

Quantität komponiert orthogonal mit Verfeinerungs-Subtypen — die Quantität
verfolgt die *Verwendungsanzahl*, während die Verfeinerung das *Werteprädikat*
verfolgt. Beide können denselben Binder schmücken:

```verum
public fn read_bounded(@quantity(1) buf: Vec<Byte>{len(it) <= 4096}) -> Bytes;
```

Die Regel K-Refine des Kernels (§7.3) und der Linearitäts-Tracking-Pass
(§4.2 oben) operieren ohne Wechselwirkung auf demselben AST-Knoten.

### 5.2 Verfeinerung der linearen Capability {#5-2-refinement-of-the-linear-capability}

Eine `q=1`-Capability mit einer Verfeinerung engt die Verwendungsstelle noch
weiter ein:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction{state == Open},
    amount: Int,
) -> Transaction{state == Closed};
```

Die lineare Disziplin stellt sicher, dass die Transaktion *genau einmal*
konsumiert wird (kein Double-Spend); die Verfeinerung stellt sicher, dass der
Zustand beim Eintritt `Open` und beim Austritt `Closed` ist. Verums Kombination
liefert das, was F\* und Liquid Haskell jeweils nur getrennt leisten.

### 5.3 CBGR-Speichersicherheit {#5-3-cbgr-memory-safety}

Quantitative Typen ergänzen CBGR (Capability-basierte Generationenreferenzen,
§15.1) auf einer anderen Schicht: CBGR erzwingt *zeitliche* Speichersicherheit
(kein Use-after-Free); Quantität erzwingt *Ressourcen*-Disziplin (genau einmalige
Verwendung). Eine Funktion kann sowohl eine CBGR-Referenz als auch einen
linearen Wert entgegennehmen:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [u8],
) -> Result<()>;
```

### 5.4 Effekt- / Kontextsystem {#5-4-effect-context-system}

Quantität ist **unabhängig** vom `using [...]`-Kontextsystem. Ein linearer
Binder kann aus einem kontextgebundenen Funktionsaufruf stammen:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

Der Laufzeit-Kontextgraph ist vollständig vom Binder-Linearitätsgraphen getrennt.

---

## 6. Unterschied zu den Typmodifikatoren `affine` / `linear` {#6-difference-from-affine-linear-type-level-modifiers}

Verum hat *zwei* linearitätsbezogene Oberflächen, die leicht zu verwechseln sind:

| Oberfläche | Ebene | Granularität | Was verfolgt wird |
|---|---|---|---|
| `affine type Foo { ... }` (oder `linear`) | Typdeklaration | pro Typ | die Werte des Typs Foo sind höchstens einmal / genau einmal konsumierbar |
| `fn f(@quantity(1) x: T)` | pro Binder | pro Parameter | diese spezifische Bindung von `x` ist genau einmalig |

Der Typmodifikator (`affine type Foo` oder `linear type Foo`) schränkt den
*Zerstörungsvertrag des Typs* ein — jeder Wert eines affinen Typs trägt über
seine gesamte Lebensdauer hinweg dieselbe „höchstens einmal“-Regel.

Die Quantität auf Binder-Ebene (`@quantity(N)` gemäß dieser Seite) schränkt
*diese spezifische Verwendungsstelle* ein — verschiedene Parameter derselben
Funktion können unterschiedliche Quantitäten haben, selbst wenn ihre Typen
identisch sind.

Beide Oberflächen sind **orthogonal** — eine Funktion kann ein affin typisiertes
Argument mit `q=ω` entgegennehmen (die Funktion verwendet den Wert frei; der
*Aufrufer* muss weiterhin die globale Höchstens-einmal-Regel erfüllen) oder einen
nicht-affinen Typ mit `q=1` (dieses spezifische Vorkommen in dieser Funktion ist
linear; andere Aufrufstellen von Werten dieses Typs sind nicht eingeschränkt).

---

## 7. CLI-Workflow {#7-cli-workflow}

```bash
verum check src/                     # parst + validiert jedes @quantity(...)
verum verify src/                    # Linearitätsdiagnosen auf Körperebene
verum audit --epsilon                # @enact (Actic) ist unabhängig von der Quantität
```

`verum audit --kernel-rules` zählt die derzeit geltenden Kernel-Regeln auf; die
Linearitätsregel (`K-Quant`) tritt dieser Liste bei, sobald der Pass auf
Körperebene sie für ein Modul aktiviert.

---

## 8. Literaturverzeichnis {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — der QTT-Kalkül, dem Verums Oberfläche folgt.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — die operationelle
  Behandlung von `q ∈ {0, 1, ω}` sowie Pattern-Binding-Regeln, die von der
  V2-Durchsetzung verwendet werden.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — Zusammenspiel mit abhängigen Typen.
- Mai, Y. 2017. *On Strict Linearity.* — die Linearitätsdisziplin
  (strikt q=1, keine Abschwächung zu affin), die Verum standardmäßig übernimmt.

---

## 9. Weiterführende Verum-Lektüre {#9-further-verum-reading}

- [Vertrauenswürdiger Kernel](trusted-kernel.md) — die Invariantenschicht auf
  Kernel-Ebene, in die sich die V2-Quantitätsprüfung integrieren wird.
- [Verfeinerungsreflexion](refinement-reflection.md) — Verfeinerungs-Subtypen
  komponieren orthogonal mit Quantität.
- [CBGR](../language/cbgr.md) — Speichersicherheit zur Laufzeit; ergänzt
  Quantität auf einer anderen Schicht.
- 
  — die normative Quelle für diese Seite.
