---
sidebar_position: 13
title: "regions — Tofte-Talpin-Regionenkalkül"
description: "Algebraische Datentypen und Escape-Prüffunktionen zur Modellierung von Tofte-Talpin-Regionen, Lebensdauerumgebungen und Regionenmengen."
status: partial
status_detail: "Ring 5 (domain). core-tests/security/regions besteht im Interpreter; Laufzeit-Generationen-Arenen befinden sich in core.mem.arena, und die native AOT-Parität wird separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/de/docs/stdlib/security/regions"
---

# `core.security.regions` — Regionenkalkül {#core-security-regions-region-calculus}

**Ring 5 (`domain`) — Algebraisches Tofte-Talpin-Regionenkalkül-Modell**

## Was ist dieses Modul wirklich? {#what-is-this-module-really}

Dieses Modul ist **kein** Laufzeit-Regionenallokator und **kein** automatischer
Compiler-Durchlauf. Es ist ein eigenständiges **algebraisches Werkzeugset** aus
gewöhnlichen Verum-Datentypen und reinen Funktionen, mit dem Sie
Tofte-Talpin-Lebensdauern, Regionenmengen, Lebensdauerumgebungen und die
Escape-Soundness-Prüfung programmatisch *modellieren* können.

Der eigentliche Laufzeit-Bump-Pointer-Allokator befindet sich in
**[`core.mem.arena`](/de/docs/stdlib/mem)** (`GenerationalArena`), und der
anfragebezogene Arena-Pool von Weft liegt in
[`core.net.weft.arena_pool`](/de/docs/stdlib/net/weft/overview)
(`ArenaPool`). `core.security.regions` ist das begleitende algebraische Modell —
nützlich für Analysen, Tests, DSLs und benutzerdefinierte Verifikationswerkzeuge,
die Regionenmengen als explizite Werte betrachten.

### Zwei Dinge, die beide „Regionen“ genannt werden {#two-things-that-both-get-called-regions}

| Konzept | Wo | Was es ist |
|---|---|---|
| **Laufzeit-Generationen-Arena** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Ein aktiver Bump-Pointer-Allokator mit Masseninvalidierung in O(1) durch Erhöhung der Generation. Wird zur Laufzeit verwendet. |
| **Regionenkalkül-Modell** | `core.security.regions` (dieses Modul) | Tofte-Talpin-Algebra als gewöhnliche Laufzeit-Datentypen: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` und `check_no_escape`. |

Wenn Sie gewöhnlichen Anwendungscode schreiben und einen Arena-allokierten
Gültigkeitsbereich wünschen, verwenden Sie die Laufzeitallokatoren in
[`core.mem.arena`](/de/docs/stdlib/mem) oder
[Wefts `arena_pool`](/de/docs/stdlib/net/weft/overview).

Wenn Sie einen statischen Analysator, eine DSL oder eine Testumgebung
entwickeln, die regionstypisierte Werte modelliert und Escape-Bedingungen
explizit prüft, stellt dieses Modul die entsprechenden Datenstrukturen bereit.

## Schnellstart {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // Die Umgebung der aufrufenden Stelle beginnt mit den Regionen ρ und σ und betritt dann die innere Region τ.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // Ein zusammengesetzter Wert hängt sowohl von ρ als auch von τ ab.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // Sicher innerhalb von inner_env (τ lebt noch), wird aber bei Rückgabe an outer_env abgelehnt.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Tofte-Talpin-Kalkül — 30-Sekunden-Auffrischung {#tofte-talpin-calculus-30-second-refresher}

In einem Regionenkalkül wird jede Allokation mit dem Namen einer *Region*
markiert, und Referenzen dürfen niemals die Region überleben, der ihr Ziel
gehört. Ursprünglich von Tofte & Talpin (1997) für ML eingeführt, dreht sich der
klassische Kalkül um drei Konzepte:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // Region ρ wird hier freigegeben
```

1. **Lebensdauern** — symbolische Namen für Regionen (`ρ`, `σ`, …).
2. **Regionenmengen** — die Regionen, von denen ein Typ abhängt.
3. **Escape-Prüfung** — ein zurückgegebener Wert, dessen Typ von Region `ρ`
   abhängt, ist nur dann gültig, wenn die Umgebung der aufrufenden Stelle `ρ`
   einschließt.

`core.security.regions` repräsentiert jedes dieser Konzepte als gewöhnliche
Verum-Typen. Verum selbst stellt **keine** `letregion`-Syntax und keinen vom
Compiler erzwungenen `@lifetime`-Regionendurchlauf bereit; Aufrufe von
`check_no_escape` sind explizite Bibliotheksaufrufe Ihres Analyse-Codes.

---

## API {#api}

Alle vier Record-Typen (`Lifetime`, `LifetimeSet`, `LifetimeEnv` und
`LifetimeType`) sowie `EscapeVerdict.Escape` legen ihre Felder als `public`
frei, neben den unten aufgeführten Konstruktor- und Mengenoperations-Helfern.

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
public type Lifetime is { public name: Text };

/// Konstruiert eine Lebensdauer aus ihrem Namen.
public fn region(name: Text) -> Lifetime;

/// Eine Menge von Regionen auf Basis von List<Lifetime>.
/// `region_set_union` und `region_env_push` bewahren die Einfügereihenfolge und deduplizieren nach Namen.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Lebensdauerumgebungen — „welche Regionen sind gerade im Gültigkeitsbereich“ {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Legt eine neue Region in den Gültigkeitsbereich — modelliert das Betreten eines Regionsbereichs.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Lebensdauertypisierte Werte {#lifetime-typed-values}

```verum
/// Ein Typ gepaart mit der Menge der Regionen, von denen er abhängt.
/// `payload` ist eine druckbare Darstellung ("List<Int>", "Tree"),
/// als Text gehalten, damit das Modell gegenüber dem analysierten Typsystem agnostisch bleibt.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Escape-Prüfung — das Soundness-Gate {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Gibt genau dann Ok zurück, wenn jede Region, von der der Typ abhängt,
/// in der Umgebung der aufrufenden Stelle liegt. Escape meldet die
/// verletzende Region und den Typ, der sie aus dem Gültigkeitsbereich tragen würde.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

Kombinieren Sie `region_env_push` mit `region_set_union` (wie im [Schnellstart](#quick-start) gezeigt), um das Betreten und Verlassen verschachtelter Gültigkeitsbereiche zu modellieren oder die Regionenmenge eines Produkttyps als Vereinigung der Regionenmengen seiner Komponenten zu berechnen.

---

## Wann verwende ich dies direkt? {#when-do-i-use-this-directly}

Anwendungscode ruft `core.security.regions` nur selten direkt auf. Legitime
direkte Verwendungszwecke sind:

- **Schreiben eines Analyse- oder Verifikationswerkzeugs**, das Region-Escapes
  modelliert — berechnen Sie `LifetimeType`-Werte und fragen Sie
  `check_no_escape` ab.
- **Implementieren einer DSL**, die abstrakte Regionsbereiche im Userspace
  verfolgt.
- **Lehre oder Arbeit mit formalen Methoden** — Experimentieren mit
  Tofte-Talpin-Escape-Prädikaten in Verum.

Für alltägliche, arena-gestützte Allokationen mit begrenztem Gültigkeitsbereich
verwenden Sie [`core.mem.arena`](/de/docs/stdlib/mem) (`GenerationalArena`) oder
[`core.net.weft.arena_pool`](/de/docs/stdlib/net/weft/overview) (`ArenaPool`).

---

## Beziehung zu CBGR und Speicher-Arenen {#relationship-to-cbgr-and-memory-arenas}

Verums aktive Disziplinen zur Speichersicherheit sind die drei Referenzstufen
von CBGR sowie Laufzeit-Generationen-Arenen — getrennt von diesem algebraischen
Modul:

| Mechanismus | Kosten pro Dereferenzierung | Garantie |
|---|---|---|
| Standard-[CBGR](/de/docs/language/cbgr) (`&T`) | < 15 ns Entwurfsbudget (typischerweise 1–2 ns) | Laufzeit-Sicherheit über Generation + Epoche für beliebige Lebensdauern |
| Hochgestuftes `&checked T` | 0 ns | Nicht-Entkommen zur Compile-Zeit, bewiesen durch Escape-Analyse |
| Rohes `&unsafe T` | 0 ns | Vom Aufrufer zugesicherte Sicherheit; expliziter Notausstieg |
| `core.mem.arena.GenerationalArena` | O(1) Massen-Reset | Generationengeprüfte Bump-Pointer-Arena zur Laufzeit |
| `core.security.regions` (dieses Modul) | Expliziter Aufruf | Tofte-Talpin-Datenmodell auf Bibliotheksebene; nicht implizit vom Compiler erzwungen |

Lebensdauer-Tokens wie `'a` werden in Funktionssignaturen zur besseren
Lesbarkeit oder Migration geparst, jedoch vom Compiler verworfen und lösen
keine Regionenprüfung aus. Verlassen Sie sich nicht allein auf
Lebensdauer-Syntax oder die Typen aus `core.security.regions`, um hängende
Referenzen zu verhindern — stützen Sie sich auf `&T`, `&checked T` und
Generationen-Arenen.

---

## Sicherheitsaspekt — warum Regionen in `core.security` liegen {#security-angle-why-regions-live-in-core-security}

Bereichsgebundene Arenen und Escape-Analysen adressieren eine wiederkehrende
Klasse von Lecks durch Speicherwiederverwendung:

1. **Scope-lokale Bereinigung.** Das Zurücksetzen einer anfragebezogenen
   `GenerationalArena` erhöht deren Generation, sodass veraltete Handles bei
   der Generationenprüfung fehlschlagen, statt den Speicher einer anderen
   Anfrage zu lesen.
2. **Explizite Escape-Modellierung.** Werkzeuge auf Basis von
   `core.security.regions` können prüfen, ob ein mit anfragebezogenen Regionen
   markierter Wert in eine langlebigere Umgebung gelangen würde, bevor der
   Fluss zugelassen wird.
3. **Klare Trennung der Zuständigkeiten.** Laufzeit-Arenen übernehmen Allokation
   und Invalidierung; `core.security.regions` stellt das abstrakte
   Escape-Prädikat neben [`core.security.labels`](/de/docs/stdlib/security/labels)
   bereit.

---

## Dateistruktur {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/regions.vr` | Algebraisches Tofte-Talpin-Modell (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Verwandte Module {#related-modules}

- [`core.mem.arena`](/de/docs/stdlib/mem) — der Laufzeit-Bump-Pointer-Allokator
  (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/de/docs/stdlib/net/weft/overview) — anfragebezogener
  Arena-Pool auf Basis von `GenerationalArena`.
- [`labels`](/de/docs/stdlib/security/labels) — Laufzeit-Klassifikations-Tags
  und explizite Flussvergleiche, getrennt von Speicherregionen.
- [`language/cbgr`](/de/docs/language/cbgr) — das dreistufige
  Referenzsicherheitsmodell.

## Referenzen {#references}

- Tofte & Talpin, „Region-based memory management“ (1997) — das
  Originalpapier.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, „Region-based memory
  management in Cyclone“ (2002) — Cyclones Regionensystem.
- Tofte, Birkedal, Elsman, Hallenberg, „A retrospective on region-based memory
  management“ (2004).
