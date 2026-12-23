---
id: "page:/de/blog/verum-examined"
slug: "/de/blog/verum-examined"
title: "Warum Verum Port 0 an einer Stelle zulässt und an einer anderen ablehnt"
description: "Vergleichen Sie zwei Aufrufe der Standardbibliothek, finden Sie den Fehler bei 65535 und sehen Sie, warum der Verifizierer eine Funktion akzeptiert, die jeden Port ablehnt."
publishedAt: "2026-04-17"
authors: ["Verum Team"]
tags: ["scripting", "testing", "contracts", "verification"]
locale: "de"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Warum Verum Port 0 an einer Stelle zulässt und an einer anderen ablehnt {#verum-examined-making-program-intent-checkable}

[Verum-Entwicklerblog](/de/blog) · 1 / 3 · *Veröffentlicht 2026-04-17 · Verum Team*

Wenn Sie mit Verums Standardbibliothek eine IPv4-Socketadresse mit Port 0 erzeugen, können Sie die 0 anschließend wieder auslesen. Übergeben Sie dieselbe Zahl dem Parser für die Shell-Konfiguration, meldet er einen Fehler. Nach welchem der beiden Vorbilder sollen wir Portnummern prüfen?

Unser Konfigurationsfeld soll einen **festen Port** angeben. Damit ist die Regel klar. Wir lassen alle ganzen Zahlen von 1 bis einschließlich 65535 zu und lehnen alle anderen ab. Wir vergleichen eine kleine eigene Funktion mit der Bibliothek, bauen durch den Austausch einer Ziffer einen Fehler ein und legen dem Verifizierer zum Schluss eine viel schlechtere Implementierung vor, deren Korrektheit er beweisen kann.

## Welcher Aufruf lässt die Null zu? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) erzeugt eine Adresse. Der zulässige Bereich schließt die Null ein. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) nimmt eine ganze Zahl entgegen und liefert ein `Result`. Hier liegt die Untergrenze bei eins. Wir können beide Funktionen aufrufen, ohne einen Socket zu öffnen.

Speichern Sie den folgenden Code als `ports.vr`. Die erste Zeile schaltet den [Skriptmodus](/de/docs/getting-started/script-mode) ein. So können die Aufrufe direkt neben den Funktionsdeklarationen stehen.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

Die Adresse besteht die Prüfung. Der Interpreter gibt die folgenden Zeilen aus und beendet sich erfolgreich.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

Wozu brauchen wir `expected`, wenn wir schon zwei Implementierungen miteinander vergleichen können? Würden beide die Null akzeptieren, wären sie sich einig und würden gemeinsam gegen die Konfigurationsregel verstoßen. Jede der beiden Prüfungen vergleicht das Ergebnis mit der im Testfall vorgegebenen Entscheidung.

## Die letzte Ausgabe vor dem Abbruch {#verification-results-have-different-meanings}

Ersetzen Sie nur in `valid_port` den Ausdruck `n < 65536` durch `n < 65535`. Führen Sie dieselben Befehle erneut aus. Beide Ausdrücke haben den Typ `Bool`, daher ist `check` weiterhin erfolgreich. Der Interpreter kommt bis zu diesen beiden Zeilen.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

Die zweite Prüfung in `sample` schlägt fehl und der Prozess endet mit dem Exitcode 1. Achten Sie im Testbericht auf die fehlende Zeile für 65536. Der Fall steht in der Datei, doch der Interpreter hat ihn in diesem Lauf nie erreicht. Stellen Sie den ursprünglichen Vergleich wieder her.

## Bei welcher Eingabe verletzt die Funktion die Regel? {#types-and-contracts-make-requirements-inspectable}

Speichern Sie das Prädikat in einer eigenen Datei namens `policy.vr`. Formulieren Sie die [Nachbedingung](/de/docs/verification/contracts) mit den beiden eingeschlossenen Grenzwerten aus der Anforderung. Behalten Sie im Funktionsrumpf die exklusive Obergrenze bei.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

Im Prüfbericht steht `1 proved`. Um einen Verstoß nachzuweisen, müsste der Verifizierer eine ganze Zahl finden, für die der Rumpf ein anderes Ergebnis liefert, als die Nachbedingung verlangt. Die größte ganze Zahl unter 65536 ist 65535. Am anderen Ende ist eins die kleinste ganze Zahl über null. Die Ausdrücke stimmen innerhalb und außerhalb des gesamten Bereichs überein.

Ändern Sie im Funktionsrumpf in `policy.vr` wieder die letzte Ziffer und lassen Sie `ensures` unverändert. Diesmal schlägt `verify` fehl und nennt das folgende Gegenbeispiel.

```text
n = 65535
result = false
```

Der Verifizierer hat keine Liste von Beispielports erhalten. Seine Eingabe bestand aus einer Funktion und einer Aussage über ihren Rückgabewert. Bei einer Zeitüberschreitung oder einem Bericht ohne Beweisverpflichtungen bliebe die Aussage ungeklärt.

## Eine verifizierte Funktion, die jeden Port ablehnt {#packages-and-foundations-need-an-auditable-trust-boundary}

„Stellen Sie sicher, dass jeder akzeptierte Port im zulässigen Bereich liegt.“ So könnte ein Kommentar im Code-Review lauten. Probieren Sie genau diese Anforderung in `weak.vr` aus.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

Wieder steht im Bericht `1 proved`. Lesen Sie `!result || …` von links nach rechts. Lehnt die Funktion einen Port ab, ist schon der erste Teilausdruck wahr. Bei dieser Funktion kommt es für keine einzige Eingabe auf den zweiten an.

Ersetzen Sie nur `!result ||` durch `result ==` und prüfen Sie die Datei erneut. Mit der ursprünglichen Regel, die in beide Richtungen gilt, lieferte unser Lauf `n = 1` und `result = false`. Jede ganze Zahl im zulässigen Bereich würde denselben Fehler aufdecken.

## Welche Fälle gehören dauerhaft in die Testsuite? {#dependencies-computation-and-architecture-answer-different-questions}

Behalten Sie den Fall für Port 0 zusammen mit den beiden Bibliotheksaufrufen bei. Er hält fest, welche API zum Konfigurationsfeld passt. Der Fall 65535 macht den Unterschied zwischen den beiden Obergrenzen sichtbar. Versuchen Sie bei der Prüfung eines neuen Vertrags einmal, den Funktionsrumpf durch eine Konstante zu ersetzen. Gelingt der Beweis weiterhin, prüfen Sie, welche Richtung der Anforderung Sie formuliert haben.

Der Beweis für `policy.vr` gilt für das Prädikat über ganzen Zahlen. Das Skript prüft den Parser mit sieben Eingaben. Keines der beiden Beispiele wertet eine Konfigurationszeichenfolge aus oder versucht, einen Socket an eine Adresse zu binden. Ein Test für die Bereitstellung muss die Bindung tatsächlich versuchen und mit einem belegten Port umgehen können.

[Der nächste Beitrag](/de/blog/architecture-as-types) untersucht, wann ein Schreibprozess eine Änderung bestätigen darf. [Der dritte](/de/blog/ai-agents-tests-and-proofs) zeigt eine Änderung, bei der alle Rückgabewerte gleich bleiben und ein Aufruf dennoch seine Vorbedingung verletzt.
