---
sidebar_position: 8
title: "Stratum – Logisches Zulässigkeitsstratum"
description: "Das MsfsStratum-Primitiv: das logische Zulässigkeitsprofil eines Cogs (LFnd / LCls / LClsTop / LAbs – konstruktiv / klassisch / klassisch+Reflexion / absolut). LAbs ist nach AFN-T α unzulässig."
slug: "/de/docs/architecture-types/primitives/stratum"
locale: "de"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "090e61af192a65d7"
---

# Stratum – Logisches Zulässigkeitsstratum {#stratum-logical-admissibility-stratum}

Ein **Stratum** in ATS-V ist das **logische Zulässigkeitsprofil** eines
Cogs: welche Schlussprinzipien sein Inhalt verwenden darf und unter welchen
Foundation-Profilen er folglich zulässig ist. Das Stratum-Primitiv
beantwortet die Frage: *„Wie viel logische Verpflichtung trägt dieses Cog?“*

:::info{title="Namensentlehnung – nicht die MSFS-Stratifizierung von 𝔐"}
Die Variantennamen `LFnd` / `LCls` / `LClsTop` / `LAbs` sind aus MSFS
entlehnt ([Sereda 2026, DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
aber das ATS-V-Stratum misst eine **andere Größe**. In MSFS im engeren
Sinne klassifizieren die Strata Objekte des Moduliraums `𝔐` **nach Rolle** –
`L_Fnd` = reiche Fundierungen (R1)–(R5), `L_Cls` = *Klassifikatoren*
(M1)–(M5) (Meta-Frameworks wie ∞-Kosmoi oder Univalente Fundierungen,
nicht „klassische Systeme“), `L_Cls^⊤` = maximale Klassifikatoren –,
während das ATS-V-Stratum die *Begründungsverpflichtung* eines Cogs
abstuft: konstruktiv → klassisch → klassisch + Reflexion → absolut. Die
beiden Leitern berühren sich nur an der Spitze: `LAbs` ist hier unzulässig,
*weil* AFN-T dort `L_Abs = ∅` beweist. Für die papiergetreue MSFS-Koordinate
eines Theorems siehe [MSFS-Koordinate](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Vier Strata in aufsteigender Reihenfolge der logischen Verpflichtung:

| Stratum | Lesart | Zulässigkeit |
|---------|---------|---------------|
| **LFnd** | Fundamentale Ebene – Basisinhalt | immer zulässig |
| **LCls** | Klassische Ebene – klassisches Schließen | zulässig unter klassischen Fundierungen |
| **LClsTop** | Klassisch-oberste Ebene – klassisch mit Reflexion auf oberster Ebene | zulässig unter Reflexionsturm-Entladung |
| **LAbs** | Absolute Ebene – absolute / reflektive Quantifizierung | **unzulässig** nach AFN-T α (MSFS-Theorem 5.1) |

## 1. Warum eine Stratifizierung? {#1-why-a-stratification}

Die MSFS-Disziplin begegnet einem bekannten Problem der mathematischen
Grundlagenforschung: Wenn man in der beweistheoretischen Stärke aufsteigt,
gewinnt man stärkere Schlussprinzipien, geht aber zugleich ein höheres
Inkonsistenzrisiko ein. Eine saubere Stratifizierung hält starke Inhalte
*adressierbar* (man kann über sie schließen und Ergebnisse über Strata
hinweg transportieren), verhindert jedoch, dass starke Inhalte schwächere
Strata *kontaminieren*.

Verums `MsfsStratum` macht die Stratifizierung erstklassig. Das Stratum
eines Cogs wird deklariert und ist in
[`AP-007 StratumAdmissibility`](../anti-patterns/classical.md#ap-007) tragend.

## 2. Die vier Strata im Detail {#2-the-four-strata-in-detail}

### 2.1 `LFnd` – fundamental {#2-1-lfnd-foundational}

Die Basisebene. Inhalte hier:

- Verwenden ausschließlich konstruktives Schließen.
- Vermeiden klassische Prinzipien (LEM, AC).
- Sind unter jedem Foundation-Profil zulässig.

Dies ist das Standard-Stratum für Anwendungscode. Die meisten Cogs ohne
explizite Stratum-Deklaration fallen auf `LFnd` zurück.

### 2.2 `LCls` – klassisch {#2-2-lcls-classical}

Die klassische Ebene. Inhalte hier:

- Dürfen klassische Prinzipien (LEM, AC) verwenden.
- Sind unter Fundierungen zulässig, die diese Prinzipien erlauben
  (`ZfcTwoInacc`, `Cic`).
- Sind unter rein konstruktiven Fundierungen (`Hott`, `Cubical`) *nicht*
  zulässig.

Ein Cog auf `LCls`, das mit einem `Hott`-fundierten Cog interagiert,
benötigt eine explizite Schlussbrücke.

### 2.3 `LClsTop` – klassisch mit Reflexion auf oberster Ebene {#2-3-lclstop-classical-with-top-level-reflection}

Die klassisch-oberste Ebene fügt Reflexion auf oberster Ebene hinzu – die
Fähigkeit, auf oberster Ebene über das eigene Wahrheitsprädikat der
Metatheorie zu schließen. Inhalte hier:

- Verwenden klassische Prinzipien zuzüglich Reflexion.
- Sind unter Fundierungen zulässig, deren Metatheorie REF^k für das
  erforderliche k erfüllt (siehe [Reflexionsturm](../../verification/reflection-tower.md)).

`LClsTop` ist das stärkste zulässige Stratum ohne das Risiko von Anomalien
durch absolute Quantifizierung.

### 2.4 `LAbs` – absolut {#2-4-labs-absolute}

Die absolute Ebene. Inhalte hier:

- Verwenden absolute / reflektive Quantifizierung.
- Sind nach AFN-T α (MSFS-Theorem 5.1) **unzulässig**.
- Die Deklaration eines Cogs auf `LAbs` löst eine
  Stratum-Zulässigkeitsprüfung aus; diese Prüfung erfordert ein explizites
  Forcing-Erweiterungs-Zertifikat.

In der Praxis liegt kein Produktivcode auf `LAbs`. Die Variante existiert
im Typsystem, um eine versehentliche Eskalation zu *verhindern* – ein Cog,
das `LAbs`-Inhalte erwähnen muss, muss dies über ein explizites
Zulässigkeitszertifikat tun, nicht durch stillschweigende Vererbung.

## 3. Die Stratum-Zulässigkeitsprüfung {#3-the-stratum-admissibility-check}

`AP-007 StratumAdmissibility` wird ausgelöst, wenn ein Nicht-`LAbs`-Cog
Inhalte des `LAbs`-Stratums ohne Zulässigkeitszertifikat erwähnt:

```verum
@arch_module(stratum: MsfsStratum.LFnd)
module my_app.production;

mount core.meta.absolute_reflective;     // <-- illustrativer Name;
                                         //     Inhalt auf LAbs-Stratum

// AP-007 wird ausgelöst: LFnd-Cog erwähnt LAbs-Inhalt.
```

Die Diagnose schlägt eine der folgenden Maßnahmen vor:

1. Den Inhalt in ein `LAbs`-Cog mit einem expliziten
   `@admissibility_certificate(...)`-Attribut verschieben, das das
   Forcing-Erweiterungsargument dokumentiert.
2. Den Inhalt entfernen (Produktivcode benötigt typischerweise keine
   absolute Reflexion).
3. Durch `LClsTop`-Inhalt unter expliziter Reflexionsentladung ersetzen.

## 4. Das Attribut `@admissibility_certificate(...)` {#4-the-admissibilitycertificate-attribute}

Wenn `LAbs`-Inhalte tatsächlich benötigt werden – typischerweise für
fortgeschrittene Beweiskorpora –, macht das Zulässigkeitszertifikat die
Zulassung explizit:

```verum
@arch_module(stratum: MsfsStratum.LAbs)
@admissibility_certificate(
    method:    "forcing extension",
    citation:  "Shoenfield 1971 — absoluteness of forcing",
    condition: "ground model is L (the constructible hierarchy)",
)
module my_app.advanced.absolute_proof;
```

Das Zertifikat:

- Hebt das Unzulässigkeitsverbot nach AFN-T α für genau dieses Cog auf.
- Fügt das Zitat dem Framework-Axiom-Inventar hinzu.
- Wird in der Audit-Chronik des Projekts tragend – die Korrektheit des
  Projekts stützt sich auf das zitierte Absolutheitstheorem.

## 5. Das MSFS-Koordinaten-Audit {#5-the-msfs-coordinate-audit}

`verum audit --bundle` durchläuft jedes annotierte Cog und verifiziert die
*Koordinate* – das Paar `(Foundation, Stratum)`. Die Koordinate muss unter
dem beanspruchten Lifecycle des Cogs zulässig sein:

| Foundation | Stratum | Zulässiger Lifecycle |
|------------|---------|---------------------|
| ZfcTwoInacc | LFnd | jeder |
| ZfcTwoInacc | LCls | Definition / Conditional / Theorem (mit zitiertem LEM/AC) |
| ZfcTwoInacc | LClsTop | Postulate / Conditional |
| ZfcTwoInacc | LAbs | Postulate (mit Zulässigkeitszertifikat) |
| Hott | LFnd | jeder |
| Hott | LCls | Conditional (LEM als klassische Ergänzung zugelassen) |
| Hott | LClsTop | Postulate |
| Hott | LAbs | Postulate (mit Zulässigkeitszertifikat) |

Koordinaten außerhalb dieser Tabelle lösen
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
aus, wenn das Cog die Zugehörigkeit zu `LAbs` beansprucht, oder
[`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026),
wenn der Rumpf Konstrukte aus einer anderen Foundation als der deklarierten
verwendet.

## 6. Stratum und das Muster der Registermischung {#6-stratum-and-the-register-mixing-pattern}

Eine subtile Wechselwirkung: Das Anti-Pattern `AP-006 RegisterMixing`
prüft, dass ein einzelner Beweisrumpf nicht zwei MSFS-*Register*
(α-direkt, ε-indirekt, klassisch, konstruktiv) ohne eine explizite
Registerbrücken-Taktik mischt. Register sind *feinkörniger* als Strata –
ein einzelnes Stratum unterstützt mehrere Register.

Der Zusammenhang:

| Stratum | Zulässige Register |
|---------|---------------------|
| LFnd | α-konstruktiv, ε-konstruktiv |
| LCls | α-klassisch, ε-klassisch sowie die LFnd-Register |
| LClsTop | jedes Register |
| LAbs | jedes Register sowie das absolute Register |

Ein Cog, dessen Stratum mehrere Register zulässt, darf diese verwenden,
aber das Mischen innerhalb eines einzelnen Beweisrumpfes erfordert weiterhin
die Registerbrücken-Taktik.

## 7. Standardverhalten des Stratums {#7-default-stratum-behaviour}

Cogs ohne explizite Stratum-Deklaration fallen standardmäßig auf `LFnd`
zurück. Dies ist der *restriktivste* Standardwert – das Cog kann klassische
Inhalte nicht erwähnen, ohne zuvor entweder:

1. Ein höheres Stratum über `@arch_module(stratum: ...)` zu deklarieren
   oder
2. klassische Inhalte über eine Brücke zu importieren.

Dieser Standardwert macht `LFnd`-Cogs durch Konstruktion sicher.

## 8. Ausgearbeitetes Beispiel – Projekt mit mehreren Strata {#8-worked-example-multi-stratum-project}

```verum
// LFnd-Stratum: Produktivcode, vollständig konstruktiv
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.production.payment;

// LCls-Stratum: klassischer Inhalt in bekannten klassischen Theoremen
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop-Stratum: klassisch mit Reflexion auf oberster Ebene
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

Das Audit durchläuft den Korpus und meldet das Stratum jedes Cogs:

```
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; M cross-cog violations.

  Cog                     Foundation      Stratum   Modality
  ──────────────────────  ──────────────  ────────  ────────
  …
```

Eine Zeile pro Cog, mit einer `Stratum`-Spalte – es gibt weder `--filter`
noch eine Verteilungszusammenfassung; zählen Sie die Spalte aus, wenn Sie
eine benötigen.

Dass der Großteil der Cogs auf `LFnd` liegt, ist der gesunde Zustand. Ein
Aufstieg in der Stratum-Hierarchie ist zulässig, sollte aber bewusst
erfolgen.

## 9. Querverweise {#9-cross-references}

- [Foundation-Primitiv](./foundation.md) – das metatheoretische Profil,
  das mit Stratum interagiert.
- [Lifecycle-Primitiv](./lifecycle.md) – die CVE-7-Symbol-Taxonomie,
  begrenzt durch die Stratum-Stärke.
- [Anti-Pattern AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006).
- [Anti-Pattern AP-007 StratumAdmissibility](../anti-patterns/classical.md#ap-007).
- [Anti-Pattern AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) – die kanonische Stratum-Zulässigkeitsprüfung.
- [Anti-Pattern AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) – Abgleich zwischen Rumpf und deklarierter Foundation.
- [Verifikation → MSFS-Koordinate](../../verification/msfs-coord.md)
  – die operative MSFS-Koordinaten-Maschinerie.
- [Verifikation → Reflexionsturm](../../verification/reflection-tower.md)
  – die Entladungsleiter.
