---
id: "page:/de/blog/verum-examined"
slug: "/de/blog/verum-examined"
title: "Was kann Verum über eine Portnummer beweisen?"
description: "Ein Verum-Skript deckt einen Fehler an der Grenze 65535 auf. Am selben Beispiel sehen Sie, was Tests, Verträge und die erneute Prüfung eines Beweises leisten."
publishedAt: "2026-04-17"
authors: ["Verum Team"]
tags: ["design", "philosophy", "verification", "llm", "types", "memory"]
locale: "de"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "64173d0d8e3501cc"
---

# Was kann Verum über eine Portnummer beweisen? {#verum-examined-making-program-intent-checkable}

[Verum-Entwicklerblog](/de/blog) · 1 / 3 · *Veröffentlicht 2026-04-17 · Verum Team*

Ein Kollege ändert die Prüfung der Konfiguration. In der Entwicklung startet der Server weiterhin auf Port 443. Ein Kunde kann denselben Dienst auf Port 65535 plötzlich nicht mehr bereitstellen. Beide Teams haben mit ihrem gewohnten Port getestet. Wie hätte man den Unterschied vor der Auslieferung bemerken können?

Unser Dienst soll auf **einem festen Port von 1 bis einschließlich 65535** lauschen. Auf manchen Systemen kann man mit dem Wert null das Betriebssystem einen freien Port wählen lassen. Diese Möglichkeit schließen wir aus, weil die Clients die Adresse im Voraus kennen müssen.

## Mit einem Skript beginnen {#a-language-surface-that-exposes-intent}

Verum ist auch eine Skriptsprache. Speichern Sie diesen Code als `port.vr`. Die Zeile mit `#!` muss ganz am Anfang stehen.

```verum
#!/usr/bin/env verum
fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }
assert(!valid_port(0));
assert(valid_port(1));
assert(valid_port(443));
assert(valid_port(65535));
assert(!valid_port(65536));
print("ports checked");
```

```bash
verum port.vr
```

Bei Erfolg gibt das Skript `ports checked` aus und endet mit dem Status 0. Jedes `assert` bricht das Skript ab, wenn seine Bedingung falsch ist. Das `!` kehrt den Wahrheitswert um. Die erste Prüfung erwartet also, dass die Funktion die Null ablehnt.

Verum erkennt das Skript an der ersten Zeile und führt die Anweisungen der Reihe nach aus. Ein Projektmanifest und eine `main`-Funktion können Sie sich sparen. Die [Anleitung für Skripte](/de/docs/getting-started/script-mode) erklärt auch, wie Sie Code über die Befehlszeile oder die Standardeingabe übergeben.

Jeder der fünf Fälle erfüllt einen Zweck. Port 443 steht für den Normalfall. An beiden Grenzen prüfen wir je einen zulässigen Wert und seinen unzulässigen Nachbarn. Ändern Sie `n < 65536` in `n < 65535`. Die vierte Prüfung erkennt genau den Fehler, auf den der Kunde gestoßen ist. Stellen Sie den ursprünglichen Vergleich wieder her.

## Die Anforderung als Vertrag formulieren {#types-and-contracts-make-requirements-inspectable}

Speichern Sie die folgende Deklaration in einer eigenen Datei namens `policy.vr`. So können Sie die Funktion unabhängig vom Skript prüfen.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

Mit dem Parametertyp `Int` kann die Funktion auch Werte entgegennehmen, die sie ablehnen soll. Der Typ `Bool` sagt dem Aufrufer, wie er die Antwort lesen muss. Die [Nachbedingung](/de/docs/verification/contracts) hinter `ensures` legt genau fest, wann diese Antwort wahr sein muss. Entscheidend ist der Vergleich mit `==`. Die Forderung „Jeder akzeptierte Port liegt im zulässigen Bereich“ würde selbst eine Funktion erfüllen, die alle Ports ablehnt.

Der Funktionsrumpf verwendet eine exklusive Obergrenze. Der Vertrag übernimmt die inklusive Grenze aus der Anforderung. Bei der Codeprüfung können Sie den Vertrag direkt mit der Aufgabenstellung abgleichen und dem Verifizierer die Prüfung der beiden Ausdrücke auf Gleichwertigkeit überlassen.

## Prüfen, ob der Fehler auffällt {#verification-results-have-different-meanings}

```bash
verum check policy.vr
verum verify policy.vr
```

`check` erkennt Syntax- und Typfehler. `verify` untersucht, ob die Nachbedingung für alle Eingaben gilt, die das Modell erfasst. Für die ursprüngliche Funktion `valid_port` sollte der Bericht eine erfüllte Beweisverpflichtung ausweisen. Fehlt der Solver, läuft die Zeit ab oder wurde gar keine Verpflichtung geprüft, bleibt die Frage offen.

Ändern Sie die letzte Ziffer erneut, diesmal **nur im Funktionsrumpf** in `policy.vr`. Lassen Sie `ensures` unverändert. Der Ausdruck hat weiterhin den Typ `Bool`. Jetzt meldet `verify` ein Gegenbeispiel mit `n = 65535` und `result = false`. Sie können es von Hand nachvollziehen. Der Rumpf fragt, ob 65535 kleiner als sich selbst ist, während der Vertrag Gleichheit zulässt. Akzeptiert der Verifizierer beide Varianten, sollten Sie der Ursache nachgehen. Stellen Sie anschließend den ursprünglichen Rumpf wieder her.

## Was passiert beim Neuladen der Konfiguration? {#memory-safety-has-an-explicit-cost-model}

Die Funktion erhält die Portnummer als Wert. Sie kann auch dann zu Ende laufen, wenn der Dienst direkt nach dem Aufruf die Konfiguration austauscht. Stellen Sie sich nun vor, Sie hätten eine Referenz auf die alte Konfiguration gespeichert und würden nach dem Neuladen darauf zugreifen.

Verums [CBGR-Verfahren](/de/docs/language/cbgr) verknüpft eine Referenz mit der Generation einer Speicherbelegung und mit Zugriffsrechten. Belegt ein neues Objekt dieselbe Adresse, wird die alte Referenz dadurch nicht wieder gültig. Gewöhnliche `&T`-Referenzen können Prüfungen zur Laufzeit erfordern. Bei `&checked T` muss der Compiler die Sicherheit statisch nachweisen. Mit `&unsafe T` übernehmen Sie selbst diese Verantwortung. Übergeben Sie nur die Portnummer, bleibt die Prüfung unabhängig von der Lebensdauer der Konfiguration.

## Entscheidung und Ausführung trennen {#dependencies-computation-and-architecture-answer-different-questions}

Ein zulässiger Port kann bereits belegt sein. Trennen Sie die Bereichsprüfung vom Code, der den Socket öffnet. Dieser Code benötigt Zugriff auf das Betriebssystem und muss melden können, wenn die Bindung an den Port fehlschlägt. Mit `using [...]` lässt sich angeben, welche Kontextanbieter er dafür braucht.

Das erleichtert die Fehlersuche. Die Zahl 65535 können Sie ohne Socket prüfen. Wie der Dienst reagiert, wenn ein anderer Prozess den Port belegt, ermitteln Sie mit einem Integrationstest auf dem Zielsystem.

## Dasselbe Skript auf zwei Wegen ausführen {#one-compilation-architecture-separately-validated-executions}

```bash
verum run --interp port.vr
verum run --aot port.vr
```

Der [Compiler](/de/docs/architecture/compilation-pipeline) erzeugt Verum Bytecode (VBC). Der Interpreter führt diese Anweisungen aus. Bei der Ahead-of-Time-Kompilierung (AOT) übersetzt LLVM sie in nativen Code. Vergleichen Sie die Ausgaben und den Exit-Status beider Läufe. Bauen Sie den Fehler wieder ein, sollten beide am selben `assert` anhalten. Damit vergleichen Sie das Verhalten beider Ausführungswege für die Operationen dieses Skripts auf Ihrem Rechner.

## Einen Teil der Aussage erneut prüfen {#packages-and-foundations-need-an-auditable-trust-boundary}

Angenommen, beide Vergleiche mit den Grenzwerten liegen bereits vor. Für die beiden Wahrheitswerte gibt es vier mögliche Kombinationen. Speichern Sie dieses Modell separat als `decision.vr`.

```verum
fn accept(lower: Bool, upper: Bool) -> Bool
    ensures result == (lower && upper)
{
    if lower { upper } else { false }
}
```

Richten Sie in [Verum Studio](/de/docs/tooling/studio) den Worker für die Beweisprüfung ein und öffnen Sie **Execution options**. Wählen Sie unter **Proof scope** den Eintrag **Finite function contract**, geben Sie unter **Proof declaration** den Namen `accept` ein und klicken Sie auf **Check a declaration**. Bei der [erneuten Beweisprüfung](/de/docs/tooling/native-proof-replay) prüft der Kernel den Beweis für die formale Übersetzung der Deklaration. Ersetzen Sie `else { false }` durch `else { true }`, ist der Vertrag immer dann verletzt, wenn `lower` falsch ist.

Das Modell erfasst sogar den Fall, dass beide Vergleiche fehlschlagen. Für eine ganze Zahl ist das hier unmöglich. Die Grenzen 1 und 65535 kommen im Modell gar nicht vor. Deshalb kann der Beweis für `accept` korrekt sein, obwohl sich beim vorherigen Zahlenvergleich ein Fehler eingeschlichen hat.

## Die Änderung mit einem Agenten prüfen {#the-platform-we-are-building}

Erstellen Sie in Studio einen Prüfpunkt, bevor Sie einen KI-Agenten mit der Änderung beauftragen. Geben Sie ihm die Grenzfälle und lassen Sie ihn zuerst den Fehler an einem Beispiel reproduzieren. Prüfen Sie die Änderungen gegenüber dem Prüfpunkt. Hat der Agent sowohl den Vergleich als auch die erwartete Antwort geändert, klären Sie, ob sich die Anforderung tatsächlich geändert hat.

Angenommen, der Dienst bestätigt, dass er Version 42 der Konfiguration gespeichert hat. Welche Version lädt er nach einem Stromausfall? Der [zweite Artikel](/de/blog/architecture-as-types) untersucht, wann beim Schreiben in die Datenbank diese Bestätigung gerechtfertigt ist. Der [dritte](/de/blog/ai-agents-tests-and-proofs) zeigt, wie Sie die Änderungen eines Agenten unabhängig überprüfen können, selbst wenn alle Tests die erwarteten Werte liefern.
