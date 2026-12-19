---
sidebar_position: 13
title: "regions — Tofte-Talpin-Regionenkalkül"
description: "Benutzerseitige Oberfläche für Verums Regionenkalkül-Analyse — Modellierung und Analyse von regionstypisierten Werten, Lebensdauerumgebungen und Escape-Prüfungen."
locale: "de"
canonicalId: "stdlib/security/regions"
canonicalSha256: "0bb3e12e80012899"
slug: "/de/docs/stdlib/security/regions"
---

# `core.security.regions` — Regionenkalkül {#core-security-regions-region-calculus}

## Was ist dieses Modul wirklich? {#what-is-this-module-really}

Dieses Modul ist KEIN Laufzeit-Regionenallokator. Es ist die **benutzerseitige
Oberfläche für Verums Regionenkalkül-Analyse** — ein kleines Werkzeugset aus
Typen und Funktionen, mit dem Sie Lebensdauern, Regionenmengen und das
Escape-Soundness-Gate *modellieren* können, das der Compiler unter der Haube
verwendet.

Der eigentliche Laufzeitallokator (Bump-Pointer, generationenbasierte Arena)
befindet sich in **[`core.mem.arena`](/de/docs/stdlib/mem)** und der
anfragebezogene Arena-Pool von Weft unter
[`core.net.weft.arena_pool`](/de/docs/stdlib/net/weft/overview). Diese Datei ist
die Formalisierung der Regionentheorie, die neben diesen Modulen steht — damit
Analysen, Tests und benutzerdefinierte Verifikationsdurchläufe programmatisch
über Regionen sprechen können.

### Zwei Dinge, die beide „Regionen“ genannt werden {#two-things-that-both-get-called-regions}

| Konzept | Wo | Was es ist |
|---|---|---|
| **Regionstypisierte Arena** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool` | Ein aktiver Bump-Pointer-Allokator mit Masseninvalidierung in $O(1)$. Wird zur Laufzeit verwendet. |
| **Regionenkalkül** | `core.security.regions` (diese Datei) | Tofte-Talpin-Algebra: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, Escape-Prüfung. Wird vom Typsystem, von Verifikationsdurchläufen und in der Metaprogrammierung verwendet. |

Wenn Sie gewöhnlichen Anwendungscode schreiben und einen Arena-allokierten
Gültigkeitsbereich wünschen, benötigen Sie das Erstere — lesen Sie die
Dokumentation zu [`mem`](/de/docs/stdlib/mem) und
[Weft arena_pool](/de/docs/stdlib/net/weft/overview).

Wenn Sie eine Compiler-Erweiterung, einen statischen Analysator oder einen
Verifikationsdurchlauf entwickeln, der über regionstypisierte Werte schließen
muss, ist dieses Modul Ihr Werkzeugkasten.

## Tofte-Talpin-Kalkül — 30-Sekunden-Auffrischung {#tofte-talpin-calculus-30-second-refresher}

Ein Regionenkalkül gibt jeder Allokation einen *Namen* — eine Region — und
stellt sicher, dass Referenzen ihre Region niemals überleben. Ursprünglich von
Tofte & Talpin (1997) für ML eingeführt, bildet er die theoretische Grundlage
hinter Verums Lebensdauerverfolgung.

```
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // Region ρ wird hier freigegeben
```

Das Typsystem benötigt drei Konzepte:

1. **Lebensdauern** — symbolische Namen für Regionen (`ρ`, `σ`, …).
2. **Regionenmengen** — die Regionen, von denen ein Typ abhängt.
3. **Escape-Prüfung** — eine Funktion, die einen Wert mit Region `ρ`
   zurückgibt, muss von einer aufrufenden Stelle aus aufgerufen werden, deren
   Gültigkeitsbereich `ρ` einschließt.

Dieses Modul stellt Ihnen jedes dieser Konzepte als Verum-Datentypen zur
Verfügung.

---

## API {#api}

### Lebensdauern und Regionenmengen {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Eine abstrakte Region — eine benannte Lebensdauer.
public type Lifetime is { name: Text };

/// Konstruiert eine Lebensdauer aus ihrem Namen.
public fn region(name: Text) -> Lifetime;

/// Eine Menge von Regionen — deterministische Ordnung macht Hashing
/// und Vergleiche vorhersagbar.
public type LifetimeSet is { regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Lebensdauerumgebungen — „welche Regionen sind gerade im Gültigkeitsbereich“ {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Legt eine neue Region in den Gültigkeitsbereich — modelliert das Betreten von `letregion`.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Lebensdauertypisierte Werte {#lifetime-typed-values}

```verum
/// Ein Typ gepaart mit der Menge der Regionen, von denen er abhängt.
/// `payload` ist eine druckbare Darstellung ("List<Int>", "Tree"),
/// die als Text gehalten wird, weil dieses Modul gegenüber dem konkret
/// analysierten Typsystem agnostisch ist.
public type LifetimeType is {
    payload: Text,
    regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Escape-Prüfung — das Soundness-Gate {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { region: Lifetime, returned_type: Text };

/// Gibt genau dann Ok zurück, wenn jede Region, von der der Typ abhängt,
/// in der Umgebung der aufrufenden Stelle liegt. Escape meldet die
/// verletzende Region und den Typ, der sie aus dem Gültigkeitsbereich tragen würde.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

## Schnellbeispiel — Modellierung einer `letregion`-Escape-Prüfung {#quick-example-modelling-a-letregion-escape-check}

```verum
mount core.security.regions.{
    region, region_set, region_env, region_type,
    check_no_escape, EscapeVerdict,
};

// Die Umgebung der aufrufenden Stelle enthält die Regionen ρ und σ.
let env = region_env([
    region("ρ".into()),
    region("σ".into()),
]);

// Der zurückgegebene Wert hängt von Region τ ab — die sich NICHT
// in der Umgebung der aufrufenden Stelle befindet.
let returned = region_type(
    "List<Int>".into(),
    region_set([region("τ".into())]),
);

match check_no_escape(returned, env) {
    EscapeVerdict.Ok =>
        print("safe: no escape"),
    EscapeVerdict.Escape { region: r, returned_type: t } =>
        print(f"ERROR: {t} would carry region {r.name} out of scope"),
}
// → ERROR: List<Int> would carry region τ out of scope
```

Kombinieren Sie `region_env_push` mit `region_set_union`, um das Betreten und
Verlassen von `letregion`-Gültigkeitsbereichen, die Regionenmenge eines
Produkttyps (Vereinigung der Regionen jeder Komponente) usw. zu modellieren.

---

## Wann verwende ich dies direkt? {#when-do-i-use-this-directly}

**Selten.** Anwendungscode berührt dieses Modul nicht — Sie verwenden Regionen
über die Sprachkonstrukte `letregion` / `@lifetime`, und der Compiler ruft
`check_no_escape` unter der Haube auf.

Legitime direkte Verwendungszwecke:

- **Schreiben eines Verifikationsdurchlaufs**, der über Region-Escapes schließt
  — Ihr Durchlauf berechnet `LifetimeType`-Werte und fragt `check_no_escape` ab.
- **Implementieren einer DSL**, die Regionenverfolgung in benutzerdefinierte
  Typkonstruktoren einbettet.
- **Akademische Arbeit** — Reproduzieren von Tofte-Talpin-Soundness-Beweisen
  in Verum.

Für alltägliche, arena-gestützte Allokationen mit begrenztem Gültigkeitsbereich
greifen Sie zu [`core.mem.arena`](/de/docs/stdlib/mem) (dem eigentlichen
Bump-Pointer-Allokator) oder
[`core.net.weft.arena_pool`](/de/docs/stdlib/net/weft/overview)
(anfragebezogener Arena-Pool).

---

## Beziehung zu CBGR und `@lifetime` {#relationship-to-cbgr-and-lifetime}

Verum verfügt über drei komplementäre Speicherdisziplinen:

| Disziplin | Kosten pro Dereferenzierung | Garantie |
|---|---|---|
| Standard-[CBGR](/de/docs/language/cbgr) | 1,2–1,7 ns (Entwurfsziel ≤ 15 ns) | Sicherheit durch Generationenreferenzen; behandelt heterogene Lebensdauern |
| `@lifetime('r)` + Regionen (dieser Kalkül) | 0 ns | Nicht-Entkommen zur Compile-Zeit; homogene Lebensdauern |
| Rohes `&unsafe T` | 0 ns | Vom Aufrufer zugesicherte Sicherheit; Notausstieg |

Die Laufzeit sieht die Region niemals — die Codegenerierung löscht den Kalkül,
nachdem die Escape-Prüfung gelaufen ist. Regionen geben Ihnen die Leistung
roher Zeiger **mit** Sicherheit zur Compile-Zeit, vorausgesetzt, die Lebensdauer
Ihrer Daten passt in einen Gültigkeitsbereich.

In der Praxis verwenden Wefts anfragebezogene Pfade Regionen; langlebige
Geschäftsobjekte verwenden CBGR. Beide arbeiten zusammen.

---

## Sicherheitsaspekt — warum Regionen in `core.security` liegen {#security-angle-why-regions-live-in-core-security}

Der Kalkül untermauert die Garantie zur Compile-Zeit, dass sensible Daten
nicht *durch Wiederverwendung von Speicher* nach außen dringen können:

1. **Scope-lokale Bereinigung.** Wefts Anfrage-Arena wird beim Abschluss einer
   Anfrage zurückgesetzt; der Regionenkalkül beweist, dass keine Referenz in
   diese Arena die Anfrage überlebt.
2. **Isolation.** Regionstypisierte Referenzen sind *auf Typebene nicht
   übertragbar* — ein Handler kann kein `&'req Token` an eine Hintergrundaufgabe
   weitergeben.
3. **Audit.** Jeder regionstypisierte Parameter in einer Funktionssignatur ist
   ein Compile-Zeit-Vertrag darüber, welche Speichergrenze die Funktion
   respektiert.

Betrachten Sie den Regionenkalkül als „die typisierte Manifestation eines
Anfrage-Gültigkeitsbereichs“ — Laufzeit-Arenen *implementieren*
Gültigkeitsbereiche, der Kalkül *beschreibt* sie.

---

## Dateistruktur {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/regions.vr` | Oberfläche des Tofte-Talpin-Kalküls |

## Verwandte Module {#related-modules}

- [`core.mem.arena`](/de/docs/stdlib/mem) — der Laufzeit-Bump-Pointer-Allokator,
  der Regionen im Speicher implementiert.
- [`core.net.weft.arena_pool`](/de/docs/stdlib/net/weft/overview) — anfragebezogener
  Arena-Pool auf Basis von `GenerationalArena`.
- [`labels`](/de/docs/stdlib/security/labels) — Laufzeit-Klassifikations-Tags
  und explizite Flussvergleiche, getrennt von Speicherregionen.
- [`language/cbgr`](/de/docs/language/cbgr) — das Standardspeichermodell, das
  Regionen ergänzen.

## Referenzen {#references}

- Tofte & Talpin, „Region-based memory management“ (1997) — das
  Originalpapier.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, „Region-based memory
  management in Cyclone“ (2002) — Cyclones Regionensystem, das das Design von
  Verum stark beeinflusst hat.
- Tofte, Birkedal, Elsman, Hallenberg, „A retrospective on region-based memory
  management“ (2004) — Lehren aus 30 Jahren.
