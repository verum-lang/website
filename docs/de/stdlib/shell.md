---
sidebar_position: 26
title: "core.shell — Typisiertes Shell-Scripting"
description: "Verums Shell-Scripting-Framework — getaggte sh#\"...\"-Literale, typisierte Pipeline / Transducer, GitCmd- / DockerCmd-DSLs, CBGR-verwaltete FDs, berechtigungstypisierter Shell-Kontext."
status: regression-only
slug: "/de/docs/stdlib/shell"
locale: "de"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — Typisiertes Shell-Scripting {#core-shell-typed-shell-scripting}

`core.shell` ist Verums Shell-Scripting-Framework. Es ist das praktische
Äquivalent zu `bash` / `zsh` / `fish` zuzüglich der Typdisziplin, die Verum
für Systemaufgaben mitbringt: Jeder Befehl ist ein typisiertes `ShellResult`,
jeder Dateideskriptor ist eine CBGR-verwaltete Ressource, jede Berechtigung ist
eine typisierte Capability und jeder externe Befehl akzeptiert einen
`MockLayer` für Tests.

Das Framework zielt auf Skripte in Shell-Größenordnung (`bash`-Ersatzarbeiten),
ohne die Verifikationsgarantien aufzugeben, die Verum als Systemsprache
auszeichnen. Ein 20-zeiliges `core.shell`-Skript erhält Verfeinerungstypen,
Capability-Disziplin und optionale formale Verifikation zusammen mit der
gewohnten Shell-Ergonomie.

## 1. Oberfläche mit einem Import {#1-single-import-surface}

```verum
mount core.shell.*;
```

Nach dieser einen `mount`-Zeile hat der Aufrufer Zugriff auf:

- `sh#"..."` — Shell-Dispatch über getaggtes Literal (auf Parser-Ebene)
- `sh()` / `sh_check()` / `run()` — funktionsbasierte Executoren
- `Executor` — Befehlsausführer mit Timeout-, Retry- und Abbruch-Unterstützung
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — Nebenläufigkeit
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — Streaming
- `Pipeline<A,B>` — typisierter Builder für flüssige Pipelines
- `Transducer<A,B>` — komponierbare Stream-Operatoren
- `GitCmd` / `DockerCmd` — typisierte Befehls-DSLs
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — eingebaute Befehle
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — CBGR-verwaltete Ressourcen
- `ShellContext` / `PermissionSet` / `MockLayer` — DI-Primitive
- `Escaper` / `ShellEscape` / `ShellRaw` — Escape-Protokoll
- `ShellResult` / `ShellError` — Rückgabe- / Fehlertypen

## 2. Die drei Executor-Funktionen {#2-the-three-executor-functions}

| Funktion | Rückgabewert | Verhalten |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Führt Shell-Text aus und erfasst Stdout, Stderr sowie den Exit-Status. Ein Dispatch-Fehler erzeugt ein Ergebnis mit Exit-Code 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Führt Shell-Text aus und gibt Dispatch-Fehler an den Aufrufer zurück. Ein abgeschlossener Kindprozess behält seinen Exit-Status. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Übergibt eine `List<Text>` von Argumenten direkt an das Programm und erfasst dessen Ausgabe. |

Verwenden Sie `result.code()`, `result.stdout()` und `result.stderr()`, um
einen abgeschlossenen Prozess zu inspizieren. Ein Aufruf von `result.ok()`
wandelt einen nicht erfolgreichen Exit in `ShellError.NonZeroExit` mit Befehl,
Status und Stderr um.

### Einen Befehl wiederholen {#retrying-a-command}

`Executor.new().sh(&command).await` und `Executor.new().run(&program, args).await`
geben den Status des abgeschlossenen Kindprozesses zurück, einschließlich eines
Exit-Status ungleich null. Konfigurieren Sie `with_retry(policy)`, um einen
solchen Exit als `ShellError.NonZeroExit` zu behandeln. Das Prädikat erhält den
Fehler, solange ein weiterer Versuch verfügbar ist. Der erste Dispatch zählt auf
das Limit mit. Ein späterer erfolgreicher Versuch liefert seine eigene Ausgabe
zurück. Ein abgelehnter oder erschöpfter Wiederholungsversuch gibt den letzten
Fehler zurück.

`with_timeout(duration)` legt eine gemeinsame Frist über alle Versuche und
Backoff-Wartezeiten hinweg an. `with_cancel(token)` akzeptiert zudem einen
Abbruch durch den Aufrufer. Beides kann die Wiederholungsverzögerung
unterbrechen. Wird ein laufender Befehl abgebrochen, beendet der Executor den
Kindprozess und liefert `ShellError.Cancelled`.

Ein Aufrufer in einem anderen Modul kann eine `ShellError`-Variante konstruieren
oder deren benannte Felder in einem `match` binden. Jede Variante identifiziert
den zugehörigen Befehl in einem öffentlichen Feld `command: Text`.

| Variante | Weitere öffentliche Felder |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Dateisystem-Globbing {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` liefert sortierte
`PathBuf`-Werte für Treffer unterhalb eines expliziten Basisverzeichnisses.
`glob`, `glob_files` und `glob_dirs` verwenden das aktuelle Arbeitsverzeichnis
des Prozesses und schließen Namen aus, die mit einem Punkt beginnen.
`glob_with_hidden` erlaubt dem Aufrufer, diese einzuschließen. `glob_files`
wählt reguläre Dateien aus und `glob_dirs` wählt Verzeichnisse aus. Ein Link
kann entsprechend der Art seines Ziels treffen. Die Traversierung betritt echte
Verzeichnisse und überspringt den Abstieg über Links, einschließlich Links auf
Vorfahren. Ein ungültiges Muster liefert `ShellError.SpawnFailed`.

`*` bleibt innerhalb einer Pfadkomponente. Ein abschließendes `**` kann den
gesamten restlichen Pfad einschließlich Trennzeichen erfassen. In `**/file`
trifft das Präfix null oder mehr vollständige Verzeichniskomponenten. Das Muster
trifft `file` sowie `src/file` und schließt `profile` aus. Der Platzhalter `?`
trifft genau ein Byte.

## 3. Shell-Dispatch über getaggte Literale {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` konstruiert einen `ShellCommand`-Wert, ohne ihn sofort auszuführen;
rufen Sie `.run().await` oder `.run_check().await?` zur Ausführung auf. Jede
`${expr}`-Interpolation wird automatisch über `Escaper` / `ShellEscape`
maskiert, sodass eingebettete Werte als einzelne sichere Shell-Tokens erhalten
bleiben. Verwenden Sie `$unsafe{expr}` innerhalb eines `unsafe`-Blocks nur, wenn
Sie bewusst vertrauenswürdige Shell-Syntax einfügen möchten.

## 4. Typisierte Pipelines + Transducer {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` liefert eine `Pipeline<Text, Text>`, deren Befehlsstufen über
Shell-Pipes (`|`) verbunden werden und deren Zeilenstufen (`with_filter`,
`with_map`, `with_take`, `with_drop`, `with_transducer`) in deklarierter
Reihenfolge auf der erfassten Standardausgabe laufen. Ein
`core.base.iterator.Transducer<A, B>` transformiert einen Reducer über `B`
in einen Reducer über `A`. Jeder Aufruf wählt seinen Akkumulatortyp.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` konsumiert
die Liste in Eingabereihenfolge. Die Identitätstransformation reicht jedes
Element an die Senke (Sink) weiter. Die Rückgabe von `ReduceResult.Reduced(acc)`
stoppt vor dem nächsten Element. Eine leere Liste gibt den Anfangsakkumulator
zurück, ohne die Senke aufzurufen.

Übergeben Sie `counter` als Senke, um Elemente ausgehend von einer
Anfangs-Ganzzahl zu zählen.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` gibt das Element frei und liefert `ReduceResult.Continue(())`.
Ein synchroner Reducer erfordert eine synchrone Bereinigung für seinen Eingabetyp.

Für einen zustandsbehafteten Fold übergeben Sie die Operation und den Zustand
des Aufrufers getrennt an
`transduce_stateful(inputs, operation, &mut state, initial, sink)`.
Die Operation erhält die Senke und den veränderlichen Zustand einmalig vor dem
ersten Element. Der zurückgegebene Reducer verarbeitet Elemente der Reihe nach
und stoppt bei `Reduced`. `StatefulTransducer.new(initial_state, operation)`
paart beide zur Speicherung. Verwenden Sie
`let (mut state, operation) = stage.into_parts();`, um beide per Wert
zurückzugewinnen und den Zustand nach dem Fold zu inspizieren. Hält der
Akkumulator eine Referenz, muss deren Referent lebendig bleiben, solange das
Ergebnis verwendet wird.

## 5. Typisierte Befehls-DSLs — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` und `DockerCmd` sind SUMMENTYPEN mit Record-Varianten, keine
Fluent-Builder: Sie benennen den Unterbefehl und füllen seine Felder. Sie führen
auch selbst nichts aus — `render()` erzeugt den gequoteten Befehlstext, und
`sh` führt ihn aus. Es gibt auf keinem der beiden Typen ein `.run()` und keinen
Konstruktor `GitCmd.log()` / `DockerCmd.build(..)`.

```verum
mount core.shell.{GitCmd, GitLogFormat, DockerCmd, DockerImage, sh};

let cmd = GitCmd.Log {
    format:    GitLogFormat.Oneline,   // Oneline | Short | Medium | Full | Custom(Text)
    max_count: Maybe.None,
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
};
let log = sh(&cmd.render()).await.ok()?;

let build = DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],   // ein FELD, kein `.build_arg`-Schritt
};
let img = sh(&build.render()).await.ok()?;
```

Der Wert der DSL liegt im RENDERING: Jedes Feld durchläuft die Quoting-Regeln
des Hosts (`render_for(flav)` wählt einen anderen `ShellFlavour`), sodass ein
Branch-Name oder ein Tag mit Leerzeichen oder Anführungszeichen nicht aus seinem
Argument ausbrechen kann.
Jedes Variantenfeld entspricht einem typisierten Flag oder Operanden, sodass
falsch geschriebene Namen bereits zur Kompilierzeit als Fehler auffallen.

## 6. CBGR-verwaltete Ressourcen {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` und `SharedFd` besitzen ihre
Betriebssystem-Handles und geben sie beim Verlassen des Gültigkeitsbereichs
automatisch frei (`close`, `unlink`, Freigabe der Advisory-Sperre) — ohne
`defer`-Zeremonie.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // Exklusive Sperre wird für die Lebensdauer von `lock` gehalten
    do_critical_work();
}  // Sperre wird hier automatisch freigegeben
```

## 7. Shell-Berechtigungen {#7-shell-permissions}

Ein `PermissionSet` enthält getrennte Regeln für das Starten von Programmen, das
Lesen und Schreiben von Pfaden, das Kontaktieren von Hosts sowie den Zugriff auf
Umgebungsvariablen. Erstellen Sie eine Richtlinie mit `PermissionSet.deny_all()`
und aktivieren Sie jede benötigte Capability. Jede `with_*`-Methode ersetzt die
Allowlist dieser Capability. Eine leere Liste lehnt alle Anfragen für diese
Capability ab.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Übergeben Sie die Richtlinie an `ShellContext.with_permissions`. Der
Befehlsausführer prüft das Programm vor dem Start und gibt
`ShellError.PermissionDenied` zurück, wenn die Prüfung fehlschlägt.
Programmregeln akzeptieren einen exakten Befehl oder dessen Basisnamen.
Umgebungsregeln vergleichen den vollständigen Variablennamen.

Verwenden Sie `with_fs_read` und `with_fs_write` für Pfadregeln. Beide
Prüfungen vergleichen einen absoluten Pfad nach lexikalischer Normalisierung.
Ein literales Verzeichnis deckt seine Nachkommen ab. Glob-Muster wie
`/project/out/*.log` wählen passende Pfade aus. Symbolische Links werden vom
Dateisystem aufgelöst, wenn der Aufrufer den Pfad verwendet.

Verwenden Sie `with_net` für exakte Hosts, Wildcard-Domains sowie IPv4- oder
IPv6-Netze. Hängen Sie einen Port an, um eine Regel einzuschränken, zum
Beispiel `*.example.invalid:443` oder `[::1]:22`. Ein Aufrufer, der Port null
übergibt, fordert eine reine Host-Prüfung an.

`core.shell.permissions.parse_frontmatter` liest `// !@permission(...)`-Direktiven,
beginnt mit einer Deny-All-Richtlinie und sammelt die aufgeführten Freigaben ein.
Ein Skript ohne Direktive erhält `PermissionSet.unrestricted()`. Für durch die
CLI auf Tier 0 und Tier 1 AOT durchgesetzte Skriptberechtigungen verwenden Sie
den TOML-Frontmatter-Block `// /// script` mit `permissions = [...]` sowie
`verum run --allow` / `--deny-all` (siehe
[Skriptmodus](../getting-started/script-mode.md#frontmatter)).

## 8. `MockLayer` — testbare Shell-Skripte {#8-mocklayer-testable-shell-scripts}

Die Mock-Schicht wird aus einer Liste von `MockResponse`-Einträgen aufgebaut und
über einen statischen Konstruktor an einen `ShellContext` übergeben — es gibt
keinen verkettbaren `.mock(pattern, output)`-Builder:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` und
`MockResponse.failure(pattern, stderr, code)` sind die beiden Konstruktoren.
Ein Muster trifft zuerst exakt, dann per Teilstring; `"*"` ist ein Catch-All.
`ShellContext.lenient_mock([..])` ist dasselbe mit deaktiviertem
`strict_no_match`, sodass ein nicht passender Befehl an eine echte Shell
durchgereicht wird, statt einen Fehler auszulösen.

:::caution{title="Noch nicht mit dem Kontextsystem verdrahtet"}
`provide ShellContext = ctx;` erreicht `sh()` / `sh_check()` noch nicht.
Beide lösen ihren Kontext INTERN über den Aufruf `ShellContext.default()`
(`core/shell/exec.vr`) auf, sodass ein bereitgestellter Mock-Kontext zwar
konstruiert, aber anschließend ignoriert wird — der Befehl wird weiterhin real
ausgeführt.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` sagt in seinem
eigenen Kommentar genau dasselbe und ist genau deshalb eine
`typecheck-pass`-Spezifikation: Sie verankert die Konstruktionsoberfläche, die
AUSGELIEFERT ist, und beansprucht nicht den Dispatch, der es nicht ist.

Bis diese Verdrahtung erfolgt, verwenden Sie die Mock-Schicht über einen
explizit übergebenen `ShellContext` und lesen die Ergebnisse aus `ShellResult`
— `.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Hintergrundjobs {#9-background-jobs}

Rufen Sie `background(command)` oder `background_with_grace(command, grace)`
innerhalb eines laufenden asynchronen Tasks auf. Der Job übernimmt das Eigentum
am Befehlstext und gibt sofort ein `JobHandle` zurück. Verwenden Sie
`command()`, um den übermittelten Befehl zu inspizieren, und `is_finished()`, um
seinen Zustand zu prüfen.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

Sowohl `wait()` als auch `kill()` konsumieren das Handle und geben ein
`JobWait`-Future zurück. Ein `await` darauf liefert `Result<ShellResult, ShellError>`.
Ein normales Beenden bewahrt den Exit-Code des Prozesses einschließlich eines
Codes ungleich null zusammen mit Stdout und Stderr. Ein Abbruch wird auf
Anforderung wirksam. Ein laufender Prozess hat die angegebene Kulanzfrist (Grace
Period) zum Beenden, bevor die Runtime die Terminierung erzwingt und ihn
aufräumt (reapt).

`parallel(commands).await` liefert das Ergebnis jedes Befehls in
Eingabereihenfolge. `parallel_bounded(commands, limit).await` hält bis zu
`limit` Befehle gleichzeitig aktiv, sofern das Limit positiv ist. Beide
bewahren den Exit-Status jedes abgeschlossenen Prozesses.

`fail_fast(commands).await` liefert die erfolgreichen Ergebnisse in
Eingabereihenfolge. Schlägt ein Befehl fehl, während ein früherer noch läuft,
bricht die Gruppe ihre Peers ab und wartet auf deren Bereinigung, bevor sie den
zuerst beobachteten Fehler zurückgibt. Ein Exit ungleich null liefert
`ShellError.NonZeroExit` mit dem ursprünglichen Status und Stderr.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` führt die Befehle in
einer Nursery aus und liefert ein Ergebnis pro Eingabe. Ein nicht erfolgreich
beendeter Befehl trägt ein `ShellError.NonZeroExit` an seiner Position bei. Die
Nursery meldet ihre eigenen Task-Fehler über das äußere `Result`.

## 10. Streaming — begrenzte Zeilenleser {#10-streaming-bounded-line-readers}

Rufen Sie `core.shell.stream.stream_lines_bounded(&command, config).await` aus
einer aktiven `AsyncRuntime` auf. Dies startet den Shell-Befehl und liefert
`Result<LineStream, ShellError>`. Der Empfänger liefert Stdout-Zeilen als UTF-8.
Zeilenenden werden entfernt, und eine letzte Zeile kann am EOF enden. Ungültiges
UTF-8 erzeugt ein `ShellError.SpawnFailed` mit dem Befehl.

`StreamConfig.default()` puffert bis zu 256 Zeilen, liest jeweils bis zu
8192 Bytes und begrenzt das gesamte Stdout einschließlich Zeilenenden auf
16 MiB. Ein voller Puffer lässt den Produzenten warten.
`StreamConfig.lossy(capacity)` verwirft bei vollem Puffer die älteste gepufferte
Zeile. `StreamConfig.sampled(capacity, interval)` behält die erste Zeile und
danach alle `interval` Positionen eine Zeile. Kapazität und Intervall müssen
positiv sein.

`stream.collect().await` entleert einen `LineStream` in ein
`Result<List<Text>, ShellError>`. Warten Sie mit `stream.job.wait()` auf den
Exit-Status des Befehls. Der asynchrone Generator `stream_lines(&command)`
nutzt begrenztes Prefetching und hat kein Gesamtbyte-Limit.

### Pfade beobachten {#watching-paths}

`core.shell.watch.watch(pattern)` fragt das aktuelle Verzeichnis alle 200 ms ab.
Verwenden Sie `watch_with(pattern, interval, filter)`, um das Intervall zu
ändern oder einen `WatchFilter` zu konfigurieren. Das primäre Glob und jedes
Filtermuster vergleichen Pfade relativ zum beobachteten Verzeichnis. Verwenden
Sie `/` zwischen Komponenten in einem Glob.

`WatchFilter.default()` überspringt vorhandene Pfade und verwendet ein
Debounce-Fenster von 100 ms. `with_initial(true)` meldet vorhandene Treffer als
`Created`. `with_pattern(pattern)` schränkt die Treffer weiter ein.
`with_debounce(window)` veröffentlicht die Nettoänderungen beim ersten Scan bei
oder nach Ablauf des Fensters. Eine Änderung, die vor diesem Scan rückgängig
gemacht wird, erzeugt kein Ereignis. Ein Null-Fenster veröffentlicht Änderungen
bei dem Scan, der sie beobachtet. Das Polling vergleicht Änderungszeitpunkte mit
Ein-Sekunden-Auflösung.

Starten Sie einen Watcher innerhalb einer aktiven `AsyncRuntime`. Unter macOS
nutzt `watch_native(pattern)` kqueue, um die beim Start passenden Pfade zu
abonnieren. Eine native Umbenennung trägt den vom Betriebssystem gemeldeten
Pfad. Native Änderungen tragen `Maybe.None` für beide Zeitstempel.
Polling-Änderungen tragen `Maybe.Some` mit dem vorherigen und dem aktuellen
Unix-Zeitstempel.

Lesen Sie ein Ereignis mit `handle.receiver.recv_fut().await`. Ein `await` auf
`handle.job.kill()` fordert einen Abbruch an und liefert `ShellError.Cancelled`,
nachdem der Worker stoppt. Der Ereignis-Empfänger schließt, wenn der Worker
beendet wird. Warten Sie auf `handle.job.wait()`, um einen Registrierungs- oder
Dateisystemfehler zu beobachten.

Das native Linux-Backend wählt inotify und schlägt derzeit bei der Kompilierung
fehl. Unter Windows fällt `watch_native` auf den Polling-Watcher zurück, der
`core.io.fs.read_dir` und `core.io.fs.metadata` auf Basis nativer
Windows-Verzeichnissuch-Handles und Dateiinformationsabfragen nutzt.

## 11. Querverweise {#11-cross-references}

- [Cookbook → CLI-Werkzeug](../cookbook/cli-tool.md) — Erstellen einer
  vollständigen CLI-Anwendung mit `core.shell`.
- [Cookbook → Shell-Scripting](../cookbook/shell-scripting.md) —
  Rezepte zu `core.shell`.
- [Tutorials → CLI-Werkzeug](../tutorials/cli-tool.md) — geführte
  Schritt-für-Schritt-Anleitung.
- [Stdlib → io](./io.md) — die Datei-E/A-Grundlage.
- [Stdlib → context](./context.md) — der DI-Mechanismus für `ShellContext`.
- [Sprache → Kontextsystem](../language/context-system.md) —
  die zugrundeliegende Sprachoberfläche.
- [Architekturtypen → Capability](../architecture-types/primitives/capability.md)
  — das architektonische Gegenstück zu `PermissionSet`.
