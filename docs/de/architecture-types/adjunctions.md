---
sidebar_position: 12
title: "Architektonische Adjunktionen"
description: "Vier kanonische Adjunktionen, die der Analysator in Entwurfsschritten erkennt: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/de/docs/architecture-types/adjunctions"
locale: "de"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "7faa7b8403c3c4e9"
---

# Architektonische Adjunktionen {#architectural-adjunctions}

Eine **Adjunktion** im architektonischen Sinne ist ein Paar von Entwurfsschritten,
die *bis auf ein Erhaltungs-/Gewinn-Manifest zueinander invers* sind. Der
ATS-V-Adjunktionsanalysator erkennt vier kanonische Paare im
Entwurfsgraphen des Projekts und meldet jede Instanz mit den
Invarianten, die sie bewahrt, und den Verpflichtungen, die sie aufhebt.

Der Analysator ist Teil der Audit-Pipeline (`verum audit
--adjunctions`) und erzeugt einen strukturierten Bericht, der jedes
erkannte Paar, die beteiligten Cogs und das Erhaltungs-/Gewinn-Manifest
auflistet. Adjunktionen sind *wiederherstellbare Kontrafaktuale* — sie
identifizieren Entwurfsschritte, die das Projekt rückgängig machen oder
wiederholen könnte, ohne das tragende Audit-Urteil zu brechen.

## 1. Die vier kanonischen Adjunktionen {#1-the-four-canonical-adjunctions}

| Linksadjungierter | Rechtsadjungierter | Was der Schritt ausdrückt |
|-------------------|--------------------|---------------------------|
| **Inline** | **Extract** | Eine Funktion einbetten vs. eine Methode in ein eigenes Modul extrahieren |
| **Specialise** | **Generalise** | Eine generische Schnittstelle konkretisieren vs. eine konkrete Schnittstelle zu einer generischen anheben |
| **Decompose** | **Compose** | Ein Cog in Sub-Cogs zerlegen vs. Sub-Cogs zu einem Cog zusammenführen |
| **Strengthen** | **Weaken** | Eine Vorbedingung verschärfen vs. sie abschwächen |

Jedes Paar erfüllt die Adjunktionseigenschaft: Der Linksadjungierte
gefolgt vom Rechtsadjungierten führt zu einem Shape zurück, das *modulo
Erhaltung/Gewinn äquivalent* ist. Der „Modulo“-Anteil — was erhalten
bleibt, was gewonnen wird und was verloren geht — ist die Ausgabe des
Analysators.

## 2. Das Erhaltungs-/Gewinn-Manifest {#2-the-preservation-gain-manifest}

Für jede erkannte Adjunktionsinstanz meldet der Analysator:

- **Erhaltene Invarianten** — die architektonischen Invarianten, die
  auf beiden Seiten der Adjunktion gleichermaßen gelten.
- **Aufgehobene Verpflichtungen** — Beweisverpflichtungen, die eine
  Seite trägt, die andere jedoch nicht.
- **Neu erworbene Verpflichtungen** — neue Beweisverpflichtungen, die
  durch den Schritt eingeführt werden.
- **Netto-Delta** — die Differenz zwischen aufgehobenen und neu
  erworbenen Verpflichtungen.

Eine „freie“ Adjunktion (ohne Netto-Delta) ist die stärkste Klassifikation
— der Schritt ist umkehrbar, ohne das Urteil des Projekts zu ändern.
Eine „verlustbehaftete“ Adjunktion (positives Netto-Delta in einer der
beiden Richtungen) identifiziert einen Schritt, der die tragende
Oberfläche des Projekts verändert.

## 3. Inline ⊣ Extract {#3-inline-extract}

Die Adjunktion Inline / Extract ist die vertrauteste:

- **Inline** (Linksadjungierter) — den Rumpf einer Funktion an ihrer
  Aufrufstelle einfalten. Entfernt eine Indirektionsebene; die Funktion
  hört auf, eine eigenständige Übersetzungseinheit zu sein.
- **Extract** (Rechtsadjungierter) — ein Codefragment zu einer
  eigenständigen Funktion in einem eigenen Cog erheben. Fügt eine
  Indirektionsebene hinzu; führt eine neue Übersetzungseinheit ein.

Die Adjunktionseigenschaft: *Inline gefolgt von Extract* führt die
Funktion wieder in ihre ursprüngliche Gestalt zurück, modulo etwaiger
während des Inlinings erfasster freier Variablen, die beim Extrahieren
neu gebunden werden müssen.

**Erhaltene Invarianten**: Verhalten, Rückgabetyp, Capability-Menge
(Inlining führt keine neuen Capabilities ein; Extraktion entfernt sie
nicht).

**Erworbene/aufgehobene Verpflichtungen**: Extract erwirbt
`composes_with`-Kanten und eine Lifecycle-Deklaration; Inline hebt diese
auf.

**Ausgearbeitetes Beispiel**:

```verum
// VORHER — extrahiert
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.format.user;

public fn format_user(u: &User) -> Text {
    f"User({u.id}, {u.email})"
}

// NACHHER — an der einzigen Aufrufstelle geinlinet
fn render_dashboard(users: &List<User>) -> Text {
    users.iter()
         .map(|u| f"User({u.id}, {u.email})")     // <-- geinlinet
         .collect<Text>()
         .join("\n")
}
```

Der Analysator erkennt den Schritt und meldet:

```
adjunction: Inline ⊣ Extract
  left  (inline):  my_app.dashboard
  right (extract): my_app.format.user

  preserved: [behaviour, return_type, capabilities]
  lifted:   [composes_with("my_app.format.user"),
             lifecycle("my_app.format.user", Definition)]
  acquired: []
  net delta: -2 (move reduces audit surface)
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Die Adjunktion Specialise / Generalise:

- **Specialise** (links) — ein Generikum mit einem bestimmten
  konkreten Typ instanziieren und ein nicht-generisches spezialisiertes
  Cog erzeugen.
- **Generalise** (rechts) — über einen konkreten Typparameter
  abstrahieren und ein generisches Cog erzeugen.

Die Adjunktionseigenschaft: *Generalise gefolgt von Specialise* auf dem
ursprünglichen konkreten Typ führt zu einem verhaltensäquivalenten Cog
zurück, modulo des zusätzlichen Dispatch-Overheads der generischen
Version zur Laufzeit.

**Erhaltene Invarianten**: Verhalten beim spezialisierten Typ,
Capability-Menge, Verfeinerungstyp-Prädikate, die nicht vom
Typparameter abhängen.

**Erworbene Verpflichtungen** (in Richtung Generalise): Das generische
Cog erwirbt Verpflichtungen, den Typparameter unter allen
Instanziierungen zu erfüllen, die das Projekt ausüben könnte.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Die Adjunktion Decompose / Compose:

- **Decompose** (links) — ein Cog entlang einer natürlichen Nahtstelle
  (Grenze, Capability, Lifecycle) in kleinere Sub-Cogs aufteilen.
- **Compose** (rechts) — Sub-Cogs wieder zu einem zusammenführen.

Die Adjunktionseigenschaft: *Decompose gefolgt von Compose* entlang
derselben Nahtstelle führt zu einem äquivalenten Cog zurück, modulo der
eigenständigen Annotationen der Zwischen-Cogs.

**Erhaltene Invarianten**: Gesamtverhalten, gesamte Capability-Menge,
gesamte Grenzinvarianten.

**Erworbene Verpflichtungen** (in Richtung Decompose): Jedes Sub-Cog
erwirbt seine eigene `Shape`-Annotation und seinen eigenen Lifecycle.

**Aufgehobene Verpflichtungen** (in Richtung Compose): Das
zusammengeführte Shape des Cogs wird zu einer einzigen Annotation; die
dazwischenliegenden `composes_with`-Kanten verschwinden.

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Die Adjunktion Strengthen / Weaken operiert auf Verträgen:

- **Strengthen** (links) — eine Vorbedingung verschärfen oder eine
  Nachbedingung abschwächen.
- **Weaken** (rechts) — eine Vorbedingung lockern oder eine
  Nachbedingung verschärfen.

Die Adjunktionseigenschaft ist hier subtiler: Der Schritt ist jeweils
nur in eine Richtung korrekturhaltend (sound). Das Verschärfen der
Vorbedingung ist korrekturhaltend (die Funktion trägt weniger
Verantwortung); das Abschwächen der Nachbedingung ist korrekturhaltend
(die Funktion verspricht weniger). Die inversen Schritte sind *unkorrekt*
(unsound), sofern keine zusätzliche Beweisentlastung geliefert wird.

Der Analysator meldet daher Instanzen von Strengthen ⊣ Weaken *mit
Gerichtetheit* — der Schritt ist erkennbar, aber der Bericht markiert,
ob der Schritt in der gewählten Richtung korrekturhaltend war.

## 7. Die Ausgabe des Audit-Gates {#7-the-audit-gate-output}

`verum audit --adjunctions` erzeugt einen strukturierten Bericht:

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "instances": [
    {
      "adjunction": "Inline ⊣ Extract",
      "left_cog":  "my_app.dashboard",
      "right_cog": "my_app.format.user",
      "preservation": {
        "preserved": ["behaviour", "return_type", "capabilities"],
        "lifted":    ["composes_with", "lifecycle_definition"],
        "acquired":  [],
        "net_delta": -2
      }
    },
    ...
  ],
  "summary": {
    "total_instances":     4,
    "free_adjunctions":    2,
    "lossy_adjunctions":   1,
    "directional_only":    1
  }
}
```

Das Urteil des Gates lautet `recognised`, wenn der Analysator
Adjunktionen gefunden hat, die den kanonischen Mustern entsprechen; das
Urteil allein lässt das Audit nicht bestehen oder scheitern (die meisten
Projekte weisen mehrere erkennbare Adjunktionen auf). Der *Liveness-Pin*
des Gates ist ein synthetisches Shape-Paar, das darauf ausgelegt ist,
bei der Erkennung *durchzufallen*; der Analysator meldet das synthetische
Paar als `unrecognisable` und bestätigt damit, dass der Erkenner
nicht-vakuös ist.

## 8. Adjunktionsketten {#8-adjunction-chains}

Reale Codebasen enthalten Adjunktions*ketten* — Sequenzen verwandter
Schritte. Eine typische Kette:

```
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

Der Analysator erkennt Ketten und meldet sie als einen einzigen
`adjunction_chain`-Eintrag, bei dem Erhaltung/Gewinn pro Schritt über
die gesamte Kette aggregiert werden.

## 9. Warum das wichtig ist {#9-why-this-matters}

Architektonische Evolution ist selten ein einzelner Schritt; sie ist eine
Sequenz verwandter Schritte über die Lebensdauer des Projekts hinweg. Der
Adjunktionsanalysator macht jeden Schritt *erstklassig* — jedes
Inline/Extract-, Specialise/Generalise-, Decompose/Compose- und
Strengthen/Weaken-Paar ist erkennbar, mit dokumentierter Erhaltung und
dokumentiertem Gewinn.

Zwei Konsequenzen:

1. **Refactoring wird auditierbar.** Ein Team, das `--adjunctions` vor
   und nach einem Refactoring ausführt, sieht das exakte
   architektonische Delta. Ein Refactoring, das „frei sein sollte“, aber
   ein positives Netto-Delta erzeugt, hat architektonische Schulden
   eingeführt.
2. **Entwurfsexploration wird systematisch.** Vor der Frage „Soll ich
   diese Methode extrahieren oder einbetten?“ lässt das Team den
   Analysator über beide Kandidaten laufen und vergleicht die
   Erhaltungsmanifeste. Die Entscheidung ist nicht mehr rein ästhetisch.

## 10. Querverweise {#10-cross-references}

- [Kontrafaktisches Schließen](./counterfactual.md) — die zugrunde
  liegende Maschinerie für nicht-destruktive Auswertung.
- [MTAC](./mtac.md) — das modal-temporale Vokabular, das
  `Counterfactually(P)` mit der kontrafaktischen Engine teilt.
- [Audit-Protokoll](./audit-protocol.md) — der `--adjunctions`-Gate-Runner.
- [Anti-Pattern-Übersicht](./anti-patterns/overview.md) — der Katalog,
  mit dem der Adjunktionsanalysator zusammenarbeitet.
