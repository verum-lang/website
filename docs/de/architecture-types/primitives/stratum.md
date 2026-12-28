---
sidebar_position: 8
title: "Stratum — logisches Zulässigkeitsstratum"
description: "Das Primitiv MsfsStratum: das logische Zulässigkeitsprofil eines Cogs (LFnd / LCls / LClsTop / LAbs — konstruktiv / klassisch / klassisch+Reflexion / absolut). LAbs ist nach AFN-T α bedingungslos unzulässig (AP-011)."
slug: "/de/docs/architecture-types/primitives/stratum"
locale: "de"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — logisches Zulässigkeitsstratum {#stratum-logical-admissibility-stratum}

Ein **Stratum** in ATS-V ist das **logische Zulässigkeitsprofil** eines
Cogs: welche Schlussprinzipien sein Inhalt verwenden darf und wie es über
den Stratum-Verband komponiert. Das Stratum-Primitiv beantwortet *„Wie viel
logische Festlegung trägt dieses Cog?“*

:::info{title="Namensentlehnung — nicht die MSFS-Stratifizierung von 𝔐"}
Die Variantennamen `LFnd` / `LCls` / `LClsTop` / `LAbs` sind aus MSFS
entlehnt ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
doch das ATS-V-Stratum misst **etwas anderes**. In MSFS selbst
klassifizieren die Strata Objekte des Modulraums `𝔐` **nach Rolle** —
`L_Fnd` = reichhaltige Foundations (R1)–(R5), `L_Cls` = *Klassifikatoren*
(M1)–(M5) (Metarahmen wie ∞-Kosmoi oder Univalent Foundations, nicht
„klassische Systeme“), `L_Cls^⊤` = maximale Klassifikatoren — wohingegen
das ATS-V-Stratum die *logische Schlussfestlegung* eines Cogs abstuft:
konstruktiv → klassisch → klassisch + Reflexion → absolut. Die beiden
Leitern berühren sich nur an der Spitze: `LAbs` ist hier unzulässig,
*weil* AFN-T dort `L_Abs = ∅` beweist. Für die artikelgetreue
MSFS-Koordinate eines Theorems siehe
[MSFS-Koordinate](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Vier Strata, geordnet nach steigender logischer Festlegung:

| Stratum | Tag (`stratum_tag`) | Lesart | Zulässigkeit (`stratum_is_admissible`) |
|---------|---------------------|--------|----------------------------------------|
| **`LFnd`** | `"l_fnd"` | Fundamentale Stufe — konstruktiver Basisinhalt | `true` (Standard) |
| **`LCls`** | `"l_cls"` | Klassische Stufe — klassische Schlussprinzipien | `true` |
| **`LClsTop`** | `"l_cls_top"` | Klassische Spitzenstufe — klassisches Schließen mit Top-Level-Reflexion | `true` |
| **`LAbs`** | `"l_abs"` | Absolute Stufe — absolute / reflexive Quantifizierung | `false` — **bedingungslos unzulässig** nach AFN-T α (MSFS-Theorem 5.1) |

## 1. Warum eine Stratifizierung? {#1-why-a-stratification}

Die MSFS-Disziplin adressiert eine Grundfrage formaler Grundlagen: Wer in
der Beweisstärke aufsteigt, gewinnt stärkere Schlussprinzipien, geht aber
auch stärkere metatheoretische Verpflichtungen ein. Explizite
Stratifizierung hält starke Inhalte *adressierbar* und verhindert zugleich,
dass eine unqualifizierte Behauptung die unmögliche absolute Grenze
erreicht.

Verums `MsfsStratum` macht diese Stratifizierung erstklassig. Das Stratum
eines Cogs wird in `@arch_module(stratum: ...)` deklariert und durch
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
sowie die Korpus-Invariante [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim)
durchgesetzt.

## 2. Die vier Strata im Detail {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — fundamental {#2-1-lfnd-foundational}

Die Basisstufe. Inhalte auf dieser Stufe:

- verwenden konstruktives Schließen ohne klassische Axiome (LEM, AC);
- sind unter jedem `Foundation`-Profil zulässig.

Dies ist das Standard-Stratum in `shape_default_for_unannotated()`. Die
meisten Anwendungs- und Standardbibliotheks-Cogs bleiben auf `LFnd`.

### 2.2 `LCls` — klassisch {#2-2-lcls-classical}

Die klassische Stufe. Inhalte auf dieser Stufe:

- dürfen klassische Prinzipien (wie LEM oder AC) verwenden;
- passen natürlich zu klassischen Foundations (`ZfcTwoInacc`, `Cic`);
- unter rein konstruktiven Foundations (`Hott`, `Cubical`) sollten
  klassische Annahmen als explizite Bedingungen oder Brücken isoliert
  werden.

### 2.3 `LClsTop` — klassisch mit Top-Level-Reflexion {#2-3-lclstop-classical-with-top-level-reflection}

Die klassische Spitzenstufe fügt Top-Level-Reflexion hinzu — das Schließen
über Reflexionsprinzipien am oberen Ende der zulässigen Leiter:

- kombiniert klassische Prinzipien mit Reflexionsturm-Entladung (siehe
  [Reflexionsturm](../../verification/reflection-tower.md));
- ist das höchste zulässige Stratum in ATS-V
  (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — absolut {#2-4-labs-absolute}

Die absolute Stufe repräsentiert uneingeschränkte absolute
Quantifizierung, von der AFN-T α (MSFS-Theorem 5.1) beweist, dass sie
gleichmäßig leer ist (`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` liefert bedingungslos `false`
  (fixiert durch `stratum_l_abs_unique_inadmissible()` in
  `core.architecture.types` und `msfs_stratum_l_abs_is_inadmissible` in
  `verum_kernel::arch`);
- das Deklarieren von `stratum: MsfsStratum.LAbs` lässt bedingungslos
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  mit Schweregrad `Error` sowie die Korpus-Invariante
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim) fehlschlagen.

Die Variante existiert in `MsfsStratum` genau deshalb, damit ein Versuch,
die absolute Grenze zu beanspruchen, darstellbar, parsbar und deterministisch
vom Prüfer zurückweisbar ist, statt stillschweigend ignoriert zu werden.

## 3. Die Stratum-Zulässigkeitsprüfung {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) löst mit
Schweregrad `Error` aus, wann immer ein Cog `stratum: MsfsStratum.LAbs`
deklariert:

```verum
// FEHLER: löst ATS-V-AP-011 AbsoluteBoundaryAttempt aus (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Diagnosezusammenfassung:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

Die Behebung besteht stets darin, ein zulässiges Stratum aus
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` passend zur
tatsächlichen Schlussdisziplin des Cogs zu wählen.

## 4. Warum `LAbs` keine Ausnahmeregel hat — Helfer und Komposition {#4-why-labs-has-no-override-helpers-and-composition}

Anders als stufenübergreifende Aufrufe (`@bridge_tier`) oder
Foundation-übergreifende Nahtstellen (`@framework(bridge_corpus, ...)`)
lässt `MsfsStratum.LAbs` **kein** Ausnahmeattribut und keine
Zertifikats-Hintertür zu: AFN-T α beweist, dass das Stratum leer ist,
weshalb sowohl die Einzel-Cog-Prüfung (`AP-011`) als auch die korpusweite
Prüfung (`CorpusInvariant.NoLAbsClaim`) es bedingungslos zurückweisen.

Bei paarweiser Komposition `compose(A, B)` in
`verum_kernel::arch_composition`:

- Ist entweder `A.stratum` oder `B.stratum` gleich `LAbs`, wird die
  Komposition mit `AP-011 AbsoluteBoundaryAttempt` zurückgewiesen.
- Andernfalls nimmt das komponierte Shape das **Infimum (Meet)** (`min`)
  auf der zulässigen Kette `LFnd < LCls < LClsTop`: Beispielsweise ergibt
  die Komposition eines `LFnd`-Cogs mit einem `LCls`-Cog `LFnd`.

Reine Datenhelfer in `core.architecture.types` (gespiegelt auf
`verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` für `LAbs`,
  `true` für `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — Korrektheits-Pin, der
  zusichert, dass `LAbs` die einzige unzulässige Variante ist.

## 5. Die Audits zur MSFS-Koordinate und Foundation-Ausrichtung {#5-the-msfs-coordinate-and-foundation-alignment-audits}

Die Cog-bezogene `(Foundation, MsfsStratum)`-Deklaration von ATS-V arbeitet
mit Verums MSFS-Koordinatenmaschinerie auf Theoremebene zusammen:

- **`verum audit --arch-corpus`** durchläuft jedes annotierte Cog, gibt
  dessen `foundation`- und `stratum`-Tags aus und führt die im Korpus
  verdrahteten Anti-Pattern-Prüfungen aus — einschließlich
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (unzulässiges `LAbs`) und
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (Cog-übergreifende Foundation-Abweichungen). Die Rumpf-gegen-Deklaration-Foundation-Prüfung
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  läuft in `phase_ats_v` des Compilers (beachten Sie, dass
  `verum audit --arch-corpus` `foreign_foundation_constructs` leer lässt).
- **`verum audit --coord`**, **`--coord-consistency`** und
  **`--no-coord`** berechnen und validieren die theorembezogene
  MSFS-Koordinate `(Framework, ν, τ)` über Beweisterme (siehe
  [MSFS-Koordinate](../../verification/msfs-coord.md)).

Empfohlene Paarungsdisziplin für `(Foundation, Stratum)`:

| Foundation | Stratum | Typischer Lifecycle |
|------------|---------|---------------------|
| `ZfcTwoInacc` | `LFnd` | Jeder zulässige Status (`Definition`, `Conditional`, `Postulate`, `Theorem` mit CVE-Closure) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` mit expliziten klassischen Annahmen |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` unter Reflexionsturm-Entladung |
| `Hott` / `Cubical` | `LFnd` | Konstruktiver univalenter/kubischer Inhalt |
| Beliebig | `LAbs` | **Verboten** (`AP-011` und `CorpusInvariant.NoLAbsClaim`) |

## 6. Stratum und das Muster der Registermischung {#6-stratum-and-the-register-mixing-pattern}

Stratum (`MsfsStratum`) und
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) sind
getrennte, sich ergänzende Prüfungen:

- **`MsfsStratum`** stuft die *logische Schlussfestlegung* eines Cogs ab
  (`LFnd` / `LCls` / `LClsTop` / verbotenes `LAbs`), durchgesetzt durch
  `AP-011` und `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** setzt das antiphilosophische Registerverbot
  von CVE L6 durch (`verum_kernel::arch_anti_pattern::check_register_mixing`):
  Formale Theoreme dürfen verbotene epistemische Register
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) nicht als
  tragende Rechtfertigung zitieren — unabhängig davon, welches zulässige
  Stratum das Cog belegt.

Selbst auf `LCls` oder `LClsTop` müssen tragende Rechtfertigungen
strukturell, Kernel-entladen oder formal über `@framework(...)` zitiert
bleiben.

## 7. Standardverhalten des Stratums {#7-default-stratum-behaviour}

Cogs ohne explizites `stratum:`-Feld fallen über
`shape_default_for_unannotated()` auf `MsfsStratum.LFnd` zurück. Dies ist
die konservativste zulässige Stufe — Cogs bleiben standardmäßig konstruktiv
und optieren bei Bedarf explizit in `LCls` oder `LClsTop` hinein.

## 8. Ausgearbeitetes Beispiel — Multi-Stratum-Projekt {#8-worked-example-multi-stratum-project}

```verum
// LFnd-Stratum: Produktionscode, konstruktive Basis
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// LCls-Stratum: klassischer Inhalt in klassischen Theoremen
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop-Stratum: klassisch mit Top-Level-Reflexion
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

Das Korpus-Audit durchläuft jedes annotierte Cog und gibt dessen
Foundation, Stratum, Mounts und Anzahl an Verstößen aus:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

Eine Zeile pro Cog, wobei die Spalte `Stratum` das kanonische Tag (`l_fnd`,
`l_cls`, `l_cls_top`) anzeigt. Übergeben Sie `--format json`, um das Feld
`stratum` programmatisch aus `target/audit-reports/arch-corpus.json` zu
inspizieren oder zu aggregieren.

Den Großteil der Cogs auf `LFnd` zu halten ist die gesunde Ausgangsbasis;
der Aufstieg auf `LCls` oder `LClsTop` sollte bewusst und explizit
erfolgen.

## 9. Querverweise {#9-cross-references}

- [Foundation-Primitiv](./foundation.md) — das metatheoretische Profil, das
  mit Stratum gepaart wird.
- [Lifecycle-Primitiv](./lifecycle.md) — die CVE-7-Symbol-Taxonomie.
- [Composition-Primitiv](./composition.md) — Infimum-Semantik (Meet) auf
  `LFnd < LCls < LClsTop`.
- [Corpus-Primitiv](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Anti-Pattern AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  Zitate verbotener epistemischer Register nach CVE L6.
- [Anti-Pattern AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  die kanonische Stratum-Zulässigkeitsprüfung (`stratum ≠ LAbs`).
- [Anti-Pattern AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  Abgleich zwischen Rumpf und deklarierter Foundation.
- [Verifikation → MSFS-Koordinate](../../verification/msfs-coord.md) — die
  theorembezogene `(Framework, ν, τ)`-MSFS-Koordinatenmaschinerie.
- [Verifikation → Reflexionsturm](../../verification/reflection-tower.md) —
  die Reflexionsturm-Diagnosen.
