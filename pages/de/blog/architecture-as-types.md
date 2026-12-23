---
id: "page:/de/blog/architecture-as-types"
slug: "/de/blog/architecture-as-types"
title: "Im Cache steht Version 42. Was bleibt nach dem Neustart?"
description: "Verschieben Sie eine Zeile im Verum-Test und bestätigen Sie zu früh. Warum würde ein neuer Versuch Version 43 anlegen, wenn nur der Anfrageschlüssel fehlt?"
publishedAt: "2026-04-25"
authors: ["Verum Team"]
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "de"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# Im Cache steht Version 42. Was bleibt nach dem Neustart? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum-Entwicklerblog](/de/blog) · 2 / 3 · *Veröffentlicht 2026-04-25 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

Diese Zeile stammt aus einem fehlgeschlagenen Verum-Test. Der Client hat die Bestätigung für Version 42 erhalten. Wer über den Cache liest, bekommt die 42. Wer nur auf den festgeschriebenen Datensatz zugreifen kann, bekommt die 41.

Um diesen Widerspruch zu erzeugen, reicht eine einzige Zeile Code. Wir ziehen die Bestätigung vor den Commit. Dann probieren wir eine zweite Änderung aus, bei der das Dokument erhalten bleibt, aber die für einen erneuten Versuch nötige Information verloren geht. Das Experiment läuft vollständig im Arbeitsspeicher. Wir legen genau fest, welche Daten die jeweilige Unterbrechung überstehen.

## Was haben wir dem Client zugesichert? {#start-with-questions-the-system-must-answer}

Wir betrachten ein Dokument und einen einzigen Schreibprozess. Version 41 enthält `"red"`. Eine Anfrage mit dem Schlüssel 7 soll den Inhalt durch `"blue"` ersetzen. Danach gibt es keine weiteren Änderungen. Wir stellen drei Anforderungen.

- Sobald der Client eine Erfolgsmeldung erhalten hat, muss die Wiederherstellung Version 42 mit dem Inhalt `"blue"` liefern.
- Geht nach dem Commit die Antwort verloren, muss eine erneute Anfrage mit demselben Schlüssel und Inhalt die vorhandene Version 42 wiederverwenden. Derselbe Schlüssel mit anderem Inhalt muss zu einem Konflikt führen.
- Läuft der Schreibvorgang ohne Unterbrechung durch, muss der Client tatsächlich eine Antwort erhalten. Wer nie antwortet, hätte es zu leicht, die erste Bedingung zu erfüllen.

In unserem Modell schreibt ein einziger atomarer Commit Versionsnummer, Schlüssel und Inhalt gemeinsam fest. Im Cache liegt der vorgesehene Datensatz. Beim Schreibprozess übersteht nur `saved` eine simulierte Unterbrechung. Der Client hält mit `ack` selbst fest, ob er eine Bestätigung erhalten hat. Ein Ausfall des Schreibprozesses kann eine bereits erteilte Zusage so nicht zurücknehmen.

## Den Schreibvorgang an drei Stellen unterbrechen {#architectural-analysis-has-a-model-boundary}

Legen Sie in einem leeren Verzeichnis die Datei `tests/recovery.vr` an. Jeder Aufruf von `probe` prüft, was zwei Leser sehen würden, wenn der Schreibvorgang an dieser Stelle abbräche. Dann läuft das Programm weiter bis zur nächsten möglichen Unterbrechung. Die Funktion für den erneuten Versuch erhält nur den verbliebenen Datensatz und die eingehende Anfrage. Ihr Ergebnis gibt den nächsten Schritt vor.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

Der Interpreter gibt drei Zeilen aus und beendet sich erfolgreich.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

Betrachten Sie die ersten beiden Zeilen. Für den Client, der auf eine Antwort wartet, sehen beide Situationen gleich aus. Dasselbe gilt für einen Leser, der den Cache nutzt. Bei einem erneuten Versuch sind aber unterschiedliche Schritte nötig. Vor dem Commit muss der Schreibprozess Version 42 anlegen, nach dem Commit muss er die vorhandene Version 42 wiederverwenden. Ein Test, der nur die zurückgegebene Nummer prüft, könnte diesen Unterschied übersehen. Deshalb prüfen die Assertions sowohl die Variante als auch den zugehörigen Wert, also `Append(42)` oder `Reuse(42)`.

## Wie der Cache einen Schreibfehler verdeckt {#three-axes-three-different-obligations}

Verschieben Sie `ack = true;` vom Ende von `main` direkt vor `probe("queued", cache, saved, ack);`. Lassen Sie die beiden nachfolgenden Prüfaufrufe stehen und führen Sie die Befehle erneut aus.

Der Quelltext besteht weiterhin die Prüfung mit `check`. Der Interpreter gibt die Zeile vom Anfang dieses Artikels aus und endet mit dem Exitcode 1. Die Prüfung von `warm` gelingt. Die erste Prüfung innerhalb von `if ack` schlägt fehl, weil `cold` noch 41 ist. Genau in diesem Zeitfenster könnte eine Erfolgsmeldung einen Ausfall überstehen, bei dem die bestätigten Daten verloren gehen.

Wenn Sie das Beispiel als [Projekttest](/de/docs/tooling/testing) behalten möchten, legen Sie neben dem Verzeichnis `tests` die Datei `Verum.toml` an.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

Der Testläufer erkennt die gesamte Datei als einen Test. Bei vorgezogener Antwort meldet er einen Fehler in `probe`. Verschieben Sie die Zeile an ihre ursprüngliche Stelle und wiederholen Sie den Test. Jetzt sollte der Bericht einen bestandenen Test ausweisen. Fehlt das Manifest, bricht die Testsuche schon vor dem Programmstart ab.

## Wenn nur der Schlüssel verloren geht {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Gehen Sie von der erfolgreichen Fassung aus und ersetzen Sie `saved = cache;` durch `saved = Row { version: 42, key: 6, body: "blue" };`. Starten Sie den Interpreter erneut. Die ersten beiden Ausgabezeilen stimmen mit denen des erfolgreichen Laufs überein. Jetzt scheitert die Prüfung, die `Reuse(42)` erwartet.

Im gespeicherten Datensatz steht noch der Schlüssel der vorherigen Anfrage. Geht erneut eine Anfrage mit Schlüssel 7 ein, nimmt `retry` den ersten Zweig und schlägt `Append(43)` vor. Selbst ein neu gestarteter Leser, der Versionsnummer und Inhalt prüft, hätte den Verlust des Schlüssels übersehen. Das spricht dafür, die Anfrage zusammen mit ihrem Ergebnis in derselben Transaktion zu speichern.

Stellen Sie die ursprüngliche Zuweisung wieder her und entfernen Sie diesmal `ack = true;` ganz. Alle drei Aufrufe von `probe` laufen durch. Erst das abschließende `assert(ack)` schlägt fehl. Diese letzte Prüfung gilt für den konkreten Erfolgsfall in unserem Programm. Wie lange ein echter Client höchstens warten muss, wäre gesondert zu testen.

## Was belegt eine Architekturdeklaration? {#what-the-compiler-actually-checks}

Die beiden Änderungen betreffen die Reihenfolge der Schritte und den Inhalt eines Datensatzes. Für beide reicht dieselbe Schreibberechtigung wie zuvor. Um zu sehen, was ein [Architekturtyp](/de/docs/architecture-types/primitives) erfasst, speichern Sie die folgende Deklaration separat als `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

Suchen Sie im Array `modules` nach `example.publisher`. Das Feld `annotated` hat den Wert true. Unter `shape.requires` steht der Schreibzugriff auf die Datenbank `versions`. Die Datei besteht die Prüfung, obwohl sie keinerlei Schreibvorgang implementiert.

Ersetzen Sie `Lifecycle.Definition` durch `Lifecycle.Theorem("1.0")` und führen Sie den Befehl erneut aus. Der Prüfer meldet `CveIncomplete`. Diese Lebenszyklusphase erfordert einen konstruktiven Zeugen, eine Verifikationsstrategie und ein ausführbares Artefakt. Die geänderte Bezeichnung allein liefert nichts davon. Sie müssen weiterhin festlegen, welche Eigenschaft des Schreibprozesses Sie damit belegen wollen.

## Wo man einen echten Schreibprozess unterbricht {#the-direction-less-annotation-stronger-correspondence}

Im Modell genügt eine Zuweisung, damit sich der gesamte Datensatz wiederherstellen lässt. Suchen Sie beim Test eines echten Speichersystems nach der Operation, deren Vertrag genau das für den untersuchten Ausfall zusichert. Halten Sie den Schreibprozess in getrennten Durchläufen unmittelbar vor und nach dieser Operation an. Protokollieren Sie etwaige Antworten außerhalb des Schreibprozesses, brechen Sie ihn ab und prüfen Sie mit einem neuen Leser die Version, den Inhalt und die Entscheidung beim erneuten Versuch. Lassen Sie in einem Durchlauf die Antwort nach dem Commit verloren gehen.

Das Beispiel ruft weder `fsync` auf noch schreibt es in eine Datei. Bei einem Prozessneustart können Schreibdaten im Cache des Betriebssystems erhalten bleiben. Für eine Aussage über Stromausfälle braucht man eine Testumgebung, die noch nicht auf den Datenträger geschriebene Daten verwerfen kann. Sobald spätere Änderungen möglich sind, reicht der letzte Anfrageschlüssel allein nicht mehr aus, um Wiederholungen älterer Anfragen zu erkennen.

[Das Beispiel mit den Portnummern](/de/blog/verum-examined) zeigt, wie eine nutzlose Funktion einen scheinbar sinnvollen Vertrag erfüllen kann. [Der nächste Beitrag](/de/blog/ai-agents-tests-and-proofs) untersucht, was beim Code-Review selbst dann unbemerkt bleiben kann, wenn man jeden Rückgabewert geprüft hat.
