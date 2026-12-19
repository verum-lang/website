---
sidebar_position: 2
title: Kompilierungsmodell
description: Wie Verums Compiler Metaprogrammierung plant — Mehrpass-Architektur, Meta-Sandbox, Determinismusgarantien.
locale: "de"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "286138f115111709"
slug: "/de/docs/language/meta/compilation-model"
---

# Das Kompilierungsmodell der Metaprogrammierung {#the-metaprogramming-compilation-model}

Metaprogrammierung ist in Verum kein nachträglicher Zusatz; der Compiler ist
darum herum entworfen. Diese Seite liefert die grundlegende Erklärung dafür,
**wie** Code zur Kompilierzeit ausgeführt wird, **wann** er ausgeführt wird,
**was** er tun darf und **warum** diese Einschränkungen existieren. Wenn Sie ein
Makro, ein Derive oder einen Literal-Handler schreiben möchten, sollten Sie
diese Seite vor allem anderen im Abschnitt zur Metaprogrammierung lesen.

## Das Henne-Ei-Problem {#the-chicken-and-egg-problem}

Eine naive Kompilierungspipeline sieht wie folgt aus:

1. Die gesamte Quelldatei parsen.
2. Jeden Bezeichner gegen eine vollständig befüllte Symboltabelle auflösen.
3. Jeden Ausdruck typprüfen.
4. Makros expandieren… Moment.

Wenn die Makroexpansion zuletzt kommt, wie soll Schritt 2 einen Aufruf eines
Makros auflösen, das noch nicht expandiert wurde? Wenn die Makroexpansion
zuerst kommt, wie soll das Makro die Typen untersuchen, aus denen es Code
generieren muss?

Verum löst dies durch ein **Mehrpass-Kompilierungsmodell**, das die übliche
Reihenfolge umkehrt und eine dateiübergreifende Registrierung vor jeder
funktionsbezogenen Typprüfung durchführt. Die Reihenfolge lautet:

### Durchlauf 1 — Parsen + Registrieren {#pass-1-parse-register}

Jede Datei im Cog (und seine transitiven Abhängigkeiten) wird parallel
geparst. Jeder Worker in Durchlauf 1:

- Baut den AST für seine Datei auf.
- Durchläuft die Top-Level-Deklarationen und registriert jedes `type`, `fn`,
  `meta fn`, `context`, `protocol` und `@meta_macro` in einer
  **Meta-Registry**, die über den vollqualifizierten Pfad indiziert ist.
- Erfasst die Attributliste, generischen Parameter und die Signatur jedes
  Elements — jedoch *nicht* seinen Rumpf.
- Erfasst, welche `@-Attribut`-Aufrufe in der Datei vorkommen und welche
  Argumente sie erhalten.

Am Ende von Durchlauf 1 kennt der Compiler jeden Namen, den das Programm
definiert, jedes Makro, das er aufrufen muss, und jede Stelle, an der ein
Aufruf erscheint — aber noch nicht, was ein Funktionsrumpf tut.

### Durchlauf 2 — Makros expandieren {#pass-2-expand-macros}

Die Meta-Registry aus Durchlauf 1 dient nun als Orakel für die Auflösung
während der Expansion. Für jeden `@-Attribut`-Aufruf im Programm gilt:

1. Die `meta fn` des Makros in der Registry nachschlagen.
2. Die Argumente des Aufrufs als Token-Bäume parsen.
3. Die Meta-Funktion in der **Meta-Sandbox** (siehe unten) mit diesen Tokens
   als Eingabe ausführen.
4. Einen `TokenStream` als Ausgabe empfangen.
5. Die Ausgabe anstelle des ursprünglichen Aufrufs wieder in den AST einfügen
   (Splicing).

Die Expansion erfolgt bei Verschachtelung von unten nach oben (*bottom-up*)
und wird bis zum Fixpunkt iteriert, wenn die Ausgabe eines Makros weitere
Makroaufrufe enthält. Der Compiler erzwingt eine maximale Expansionstiefe, um
unkontrollierte Rekursion zu verhindern; siehe **Kompilierungszeit-Budget**
unten.

### Durchlauf 3 — Semantische Analyse {#pass-3-semantic-analysis}

Erst nachdem jedes Makro expandiert ist, führt der Compiler Typinferenz,
Verfeinerungsprüfung, CBGR-Analyse, Kontextprüfung und den Rest der
semantischen Pipeline auf dem **vollständig expandierten AST** aus. Alles, was
Programmierende in Fehlermeldungen sehen, und alles, was der LSP in
Hover-Tooltips anzeigt, arbeitet auf dieser expandierten Form.

### Warum diese Reihenfolge wichtig ist {#why-this-order-matters}

- **Dateiübergreifende Namensauflösung funktioniert** ohne separates
  Build-System: Ein Makro in Datei *A* kann einen Typ referenzieren, der in
  Datei *B* definiert ist, weil Durchlauf 1 die Typen aus *B* registriert hat,
  bevor Durchlauf 2 die Makroaufrufe in *A* expandiert hat.
- **Die für Makros verfügbaren Typinformationen** sind präzise: `TypeInfo.fields_of<T>()`
  innerhalb eines Derive sieht die Felder, die tatsächlich deklariert wurden,
  nicht irgendeinen halbfertigen Platzhalter.
- **Fehler zeigen auf die richtige Stelle**: Ein Typfehler innerhalb eines
  generierten Funktionsrumpfs verweist auf die `quote { ... }`-Zeile, die ihn
  erzeugt hat, nicht auf die Aufrufstelle. Die Span-Mapping-Maschinerie
  verfolgt die Herkunft durch jeden Splice hindurch.

### Dateiübergreifende Auflösung in der Praxis {#cross-file-resolution-in-practice}

```verum
// Datei: domain/user.vr
pub type User is { id: Int, name: Text, email: Text };

// Datei: api/endpoints.vr
mount domain.user;

@derive(Serialize, Deserialize)       // Durchlauf 1 registriert @derive,
pub type UserDto is User;             // Durchlauf 1 registriert UserDto,
                                      // Durchlauf 2 expandiert @derive unter
                                      // Verwendung der Felder von User (aus
                                      // domain/user.vr) und der Deklaration
                                      // von UserDto
```

Ein Ein-Durchlauf-Compiler würde erfordern, dass die Dateien manuell geordnet
oder Typen manuell vorwärtsdeklariert werden. Verum verlangt keines von
beidem.

## Die Meta-Sandbox {#the-meta-sandbox}

Eine `meta fn` läuft innerhalb des Compilers. Könnte eine Meta-Funktion
Netzwerk-I/O ausführen, die Uhr lesen oder beliebige Subprozesse starten, wäre
die Ausgabe des Compilers keine reine Funktion seiner Eingaben mehr — zwei
Builds desselben Quellcodes auf zwei Maschinen könnten unterschiedliche
Binärdateien erzeugen. Für eine Sprache, deren Cog-Distributionsmodell auf
deterministischer Kompilierung und beweisführenden Artefakten beruht, wäre das
inakzeptabel.

Verum erzwingt für jede Meta-Funktion eine **Sandbox**. Die Sandbox wird auf
**drei Ebenen** durchgesetzt: Parser, Interpreter und Type-Checker. Eine
einzelne Ebene zu umgehen reicht nicht aus, um sie zu verletzen.

### Was die Sandbox erlaubt {#what-the-sandbox-allows}

| Kategorie             | Erlaubte Operationen                                                 |
|-----------------------|----------------------------------------------------------------------|
| Arithmetik            | Alle Operatoren, alle numerischen Typen                              |
| Collections           | `List`, `Map`, `Set`, `Text` — vollständige APIs                     |
| Quoting               | `quote { ... }`, `unquote`, Manipulation von Token-Bäumen            |
| Reflexion             | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`      |
| Diagnosen             | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `abort`       |
| Hygiene               | `Hygiene.gensym`, `call_site`, `def_site`                            |
| Build-Assets          | `BuildAssets.load_text`, `load_bytes` — *auf das Projektverzeichnis beschränkt* |
| Cache                 | `MacroState.cache_get` / `cache_put` — indiziert über Eingabe-Fingerabdruck |
| Parallele Berechnung  | `meta async fn` für CPU-gebundene parallele Arbeit zur Kompilierzeit |

### Was die Sandbox verbietet {#what-the-sandbox-forbids}

| Kategorie             | Verbotene Operationen                                                |
|-----------------------|----------------------------------------------------------------------|
| Netzwerk-I/O          | `tcp_connect`, `http.get`, `udp_bind`, alles, was einen Socket überquert |
| Datei-I/O (außerhalb) | Jeder Pfad außerhalb des Projektverzeichnisses oder seiner deklarierten Asset-Wurzeln |
| Uhrzeit / Zufall      | `Clock.now`, `Random.next`, `Time.monotonic` — nicht-deterministisch |
| Prozessstart          | `Process.spawn`, `Command.run`, FFI auf `execve`                     |
| Veränderliche Globals | Existieren von vornherein nicht; jeder Versuch, eines zu synthetisieren, wird abgefangen |
| Thread-Erzeugung      | Bloßes `spawn` wird abgelehnt; nur `meta async fn` ist erlaubt, und nur für CPU-gebundene parallele Arbeit |

Die Sandbox ist **keine Berechtigungsprüfung zur Laufzeit**. Verbotene
Operationen werden *statisch abgelehnt* — sobald ein Meta-Funktionsrumpf eine
solche referenziert, löst der Parser oder Interpreter einen `SandboxError`
aus, der den verbotenen Aufruf benennt und auf die zulässige Alternative
verweist.

### Determinismusgarantien {#determinism-guarantees}

Aufgrund der Sandbox gelten die folgenden Garantien:

1. **Durch die Eingabe bestimmte Ausgabe.** Eine Meta-Funktion, die mit
   denselben Token-Baum-Eingaben und denselben `BuildAssets`-Inhalten
   aufgerufen wird, liefert bei jedem Build und auf jeder Maschine Bit für Bit
   dieselbe Ausgabe.
2. **Cache-fähig.** Der inkrementelle Kompilierungscache kann die Eingaben
   einer Meta-Funktion mit einem Fingerabdruck versehen und ihre frühere
   Ausgabe unverändert wiederverwenden. `MacroState.cache_put` ist ein
   *expliziter* Cache, den die `meta fn` steuert; der Compiler führt außerdem
   einen *impliziten* Cache über den vollständigen Eingabe-Fingerabdruck.
3. **Reproduzierbare Builds.** Zwei Builds desselben Cogs auf zwei
   verschiedenen Maschinen (oder im Abstand von zwei Tagen auf derselben
   Maschine) erzeugen identische VBC-Ausgaben. Beweiszertifikate, Byte-Offsets
   und eingebettete Metadaten stimmen vollständig überein.
4. **Sicher zu verteilen.** Da die VBC-Payload eines Cogs eine reine Funktion
   seines Quellcodes ist, kann ein Cog-Konsument das Beweiszertifikat gegen
   den Quellcode validieren, ohne der Build-Maschine des Autors vertrauen zu
   müssen.

### `BuildAssets` — die eng begrenzte Datei-I/O-Ausnahme {#buildassets-the-narrow-file-i-o-exception}

Lesezugriffe auf Dateien sind ein Sonderfall. Ein Build-Skript, das `VERSION`
lädt oder ein Schema einbettet, ist ein legitimes, gängiges Muster. Der
`BuildAssets`-Kontext stellt eine bereichsbezogene Datei-I/O-API bereit:

```verum
meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(&f"failed to read VERSION: {e}", Span.current());
            TokenStream.empty()
        }
    }
}
```

Semantik:

- Pfade werden immer relativ zur Manifest-Wurzel des Cogs oder zu einem im
  Abschnitt `[assets]` von `verum.toml` explizit aufgeführten Verzeichnis
  aufgelöst. Absolute Pfade und Pfade mit `..`-Segmenten werden abgelehnt.
- Lesezugriffe werden im Abhängigkeitsgraphen des Builds protokolliert. Das
  Bearbeiten eines Assets invalidiert jedes Makro, das `BuildAssets` nutzt und
  es gelesen hat.
- Es existiert keine Schreib-API. Meta-Funktionen können das Dateisystem nicht
  verändern.

## Asynchrone Meta-Funktionen {#meta-async-functions}

Eine `meta async fn` ist die einzige Möglichkeit, Arbeit zur Kompilierzeit
parallel auszuführen. Sie ist für **CPU-gebundene** Meta-Berechnungen gedacht,
die sich zerlegen lassen — etwa fünfzig unabhängige Derives für fünfzig Typen
oder das Parsen von fünfzig GraphQL-Schemas.

```verum
meta async fn generate_all<T: TypeList>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let types = T.enumerate();
    let streams = types.iter()
        .par_map(|t| generate_one(t).await)   // führt Meta-Arbeit parallel aus
        .collect();
    TokenStream.concat(streams)
}
```

Die Sandbox-Regeln werden innerhalb von `meta async` nicht gelockert.
Insbesondere **kann** `meta async fn` nicht verwendet werden, um I/O
nebenläufig auszuführen — weil sie überhaupt kein I/O ausführen kann. Der
Compiler erzwingt dies auf Typebene: Innerhalb einer Meta-Funktion liegen
`Http`, `FileSystem`, `Database` und andere Laufzeitkontexte nicht im Scope.

## Der Meta-Linter {#the-meta-linter}

Über die harte Sandbox hinaus warnt ein statischer Analysedurchlauf vor
Mustern, die *erlaubt, aber verdächtig* sind. Beispiele:

- Ein Derive-Makro, das ein privates Feld des Typs liest, für den es ableitet.
  Meist ein Fehler im Derive.
- Eine Meta-Funktion, die sich selbst rekursiv ohne Basisfall expandiert. Der
  Compiler erzwingt ohnehin ein Tiefenlimit, der Lint fängt es jedoch früher ab.
- Ein Attribut-Makro, dessen Ausgabe einen `@-Aufruf` enthält, der auf der
  aktuellen Stufe nicht aufgelöst werden kann.
- Eine `meta fn`, die trotz der Sandbox beobachtbar nicht-deterministisch ist
  — etwa weil sie sich auf die Iterationsreihenfolge einer `Map` mit
  untypisiertem Schlüssel verlässt.

Linter-Befunde erscheinen in der Ausgabe von `verum build` sowie im LSP. Der
aktive Satz wird unter `[meta.linter]` in `verum.toml` konfiguriert; einzelne
Prüfungen können mit `@allow(...)`-Attributen an der Deklarationsstelle der
Meta-Funktion stummgeschaltet werden. Die maßgebliche Liste der
Diagnosekategorien finden Sie auf der Seite [Diagnosen](./error-codes).

## Beobachtbarkeit — `--show-expansions` {#observability-show-expansions}

:::note{title="Nicht implementiert"}

`--show-expansions` ist kein Flag, das `verum build` oder `verum check` heute
akzeptiert — beide antworten mit `error: unexpected argument '--show-expansions' found`.
Der folgende Abschnitt beschreibt das vorgesehene Werkzeug.

:::

Code zur Kompilierzeit ist vor Laufzeit-Debuggern naturgemäß verborgen. Das
Übergeben von `--show-expansions` an `verum build` (oder `verum check`) gibt
den Quellcode nach der Expansion für jeden Makroaufruf im Build aus, wobei
generierte Tokens mit einem Kommentar wie
`/* generated by @derive(Clone) at src/user.vr:3 */` markiert sind, der auf
den Aufruf zurückverweist.

Dieselbe Information steht interaktiv über den LSP bereit — fahren Sie mit
dem Mauszeiger über einen Makroaufruf, um seine Expansion direkt im Editor zu
sehen.

## Kompilierungszeit-Budget {#compilation-time-budget}

Metaprogrammierung hat Kosten, und diese Kosten sind sichtbar. Es gelten vier
Grenzen:

- **Zeitlimit** — ein einzelner Aufruf einer Meta-Funktion erhält
  standardmäßig ein Budget von 10 Sekunden.
- **Speicherlimit** — der Heap einer einzelnen Meta-Funktion ist standardmäßig
  auf 256 MB begrenzt.
- **Tiefenlimit** — die Rekursion von Meta-Funktionen ist standardmäßig auf
  eine Tiefe von 256 Aufrufen begrenzt.
- **Determinismusprüfung** — falls der Cache für inkrementelle Kompilierung
  jemals meldet, dass zwei Aufrufe mit identischen Fingerabdrücken
  unterschiedliche Ausgaben erzeugt haben, bricht der Build ab, statt das
  Ergebnis zu cachen. Dies ist ein Sicherheitsnetz; ein Treffer deutet auf
  einen Compiler-Fehler hin.

Jedes Limit lässt sich pro Funktion über ein Meta-Attribut anpassen, das auf
die Meta-Funktion selbst angewendet wird:

```verum
@meta[recursion_limit = 1000]
meta fn deep_walker(node: AstNode) -> TokenStream { ... }

@meta[timeout = 60_000]        // 60 Sekunden
@meta[memory   = 1024]         // 1 GB
meta fn heavy_codegen(schema: Text) -> TokenStream { ... }
```

Diese Grenzen in der Produktion anzuheben ist selten die richtige Antwort;
meist bedeutet es, dass das Makro Zwischenergebnisse über
`MacroState.cache_*` zwischenspeichern oder in mehrere kleinere Aufrufe
aufgeteilt werden sollte. Wird ein Limit erreicht, benennt die Diagnose die
betroffene Meta-Funktion, ihr konfiguriertes Budget und die Stelle, an der das
Budget erschöpft war.

## Siehe auch {#see-also}

- **[Makroarten](./macro-kinds)** — Derive, Attribut, funktionsartig,
  deklarativ — die vier Oberflächenformen und wann welche zu verwenden ist.
- **[Quote und Hygiene](./quote-and-hygiene)** — wie `quote { ... }`
  Token-Bäume konstruiert und wie das Hygienemodell unbeabsichtigte Erfassung
  verhindert.
- **[Staging](./staging)** — N-stufige Quotes, `lift`, stufenübergreifende
  Referenzen.
- **[Token-Stream-API](./token-api)** — die Typen `TokenStream`, `Ident`,
  `Literal` und `Span`, die Meta-Funktionen manipulieren.
- **[Fehlercodes](./error-codes)** — jeder M4xx-, M5xx- und ML6xx-Code, den
  das Meta-Subsystem ausgibt.
