---
id: "page:/de/blog/ai-agents-tests-and-proofs"
slug: "/de/blog/ai-agents-tests-and-proofs"
title: "Ein KI-Patch liefert für jede Eingabe das richtige Ergebnis. Wie prüft man ihn?"
description: "Nach einer Änderung der Verzweigung bestehen alle acht Assertions. Bauen Sie den Fehler stattdessen in eine Assertion ein, gelingt der Beweis weiterhin. Probieren Sie beides in Verum aus."
publishedAt: "2026-10-28"
authors: ["Verum Team"]
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "de"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Ein KI-Patch liefert für jede Eingabe das richtige Ergebnis. Wie prüft man ihn? {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum-Entwicklerblog](/de/blog) · 3 / 3 · *Veröffentlicht 2026-10-28 · Verum Team*

Probieren Sie diese Übung zum Code-Review mit einem Programmieragenten aus. Fragen Sie ihn, ob sich `if ready && requested` gefahrlos zu `if requested` vereinfachen lässt. Dafür spricht auf den ersten Blick, dass eine Hilfsfunktion bei der Berechnung des Ergebnisses ohnehin `ready` prüft und die Tests alle Kombinationen der drei booleschen Eingaben abdecken.

Im folgenden Beispiel erfüllt das geänderte Programm tatsächlich alle acht Assertions. Der Verifizierer findet einen Aufruf, der bei zwei dieser Eingaben den Vertrag der Hilfsfunktion verletzt. Wir können beides nachvollziehen und dann den Versuch umkehren, indem wir nur eine einzige Assertion verfälschen.

## Eine vollständige Tabelle der Rückgabewerte {#the-feedback-loop-can-validate-its-own-misunderstanding}

Speichern Sie dieses [Verum-Beispiel](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) als `contracted_transition.vr`. Die Einstiegsfunktion ruft `publish` mit jeder möglichen Eingabe genau einmal auf. Ob etwas veröffentlicht werden soll, ist hier eine rein boolesche Entscheidung. Keine Nachricht verlässt den Prozess.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Führen Sie die drei Befehle einzeln aus, damit ein Fehler bei einem Befehl das Ergebnis des nächsten nicht verdeckt.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

Das Programm gibt `contracted-transition: all input cases passed` aus. Der [Verifikationsbericht](/de/docs/architecture/verification-pipeline) weist drei Funktionen mit bewiesenen Verträgen aus. Außerdem steht dort `main: no obligations`. Merken Sie sich diese letzte Zeile.

## Eine Teilbedingung entfernen {#more-execution-is-not-necessarily-more-discrimination}

Nehmen Sie in `publish` nur die folgende Änderung vor und führen Sie alle drei Befehle erneut aus.

```diff
-    if ready && requested {
+    if requested {
```

`check` ist erfolgreich. Der Interpreter gibt genau dieselbe Meldung aus. Laut Verifikationsbericht bestehen `finish` und `checked_finish` weiterhin die Prüfung. Der Fehler liegt in `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Warum fehlt `accepted` im Gegenbeispiel zu einer Funktion mit drei Argumenten? Setzen wir die beiden Werte ein, die der Verifizierer angibt.

| `accepted` | Ursprünglicher Ablauf | Geänderter Ablauf | Rückgabewert in beiden Fällen |
|---|---|---|---|
| `false` | Kein Aufruf | `checked_finish(false, false)` | `false` |
| `true` | Kein Aufruf | `checked_finish(false, true)` | `false` |

Beide Aufrufe verletzen `requires ready`, bevor es auf den Wert von `accepted` ankommt. Wenn der Interpreter in `finish` den Ausdruck `ready && accepted` auswertet, ergibt sich weiterhin `false`. Genau das erwarten die dritte und die vierte Assertion. Auch mit weiteren Zeilen in dieser Tabelle ließen sich die beiden Abläufe anhand der Rückgabewerte nicht unterscheiden.

Was wäre, wenn der Agent `requires ready` aus beiden Hilfsfunktionen entfernen würde? Damit ändert er, was alle Aufrufer tun dürfen. Zugleich entsteht eine neue Beweisverpflichtung. Für `finish(false, true)` liefert der Rumpf `false`, während `ensures result == accepted` den Wert `true` verlangt. Eine Vertragsänderung braucht ein eigenes Review.

## Einen Fehler in den Test einbauen {#the-evaluator-itself-can-be-wrong}

Stellen Sie die ursprüngliche Verzweigung wieder her. Ändern Sie nur die letzte Assertion in `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Diesmal bricht der Interpreter an der Assertion ab. Der Verifizierer meldet weiterhin drei Funktionen mit bewiesenen Verträgen und `main: no obligations`. Die Assertion erwartet die falsche Antwort. Die Verträge der drei Funktionen sind unverändert.

Vergleichen wir die Ergebnisse. Jede Änderung geht von der Originaldatei aus.

| Quelltext | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Original | Erfolgreich | Alle acht erfüllt | Drei Verträge bewiesen |
| `ready &&` entfernt | Erfolgreich | Alle acht erfüllt | Vorbedingung beim Aufruf in `publish` verletzt |
| Letzte Assertion negiert | Erfolgreich | Assertion in `main` schlägt fehl | Drei Verträge bewiesen |

Mit diesen beiden kleinen Änderungen prüfen Sie das Reviewverfahren selbst. Wenn Ihre automatischen Prüfungen eine davon durchlassen, können Sie am Ergebnis ablesen, welche Beobachtung gefehlt hat.

## Die Nachweise für eine einzelne Deklaration prüfen {#the-verum-workflow-we-want-to-make-ordinary}

Sie können den Aufruf noch auf einem zweiten Weg untersuchen. Dazu benötigen Sie `jq` und den separaten [Worker zur nativen Beweisprüfung anhand des Quelltexts](/de/docs/tooling/native-proof-replay). Führen Sie den folgenden Befehlsblock für jede Fassung von `contracted_transition.vr` in einem eigenen Verzeichnis aus, damit alle drei Berichte erhalten bleiben.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Für die Originaldatei lautet das Ergebnis `verified` und das Feld `accepted` hat den Wert `true`. Die ausgewählte Funktion hat acht mögliche Eingaben. Der Bericht führt fünf Beweisverpflichtungen auf. Drei Einträge haben die Art `function_contract`. Die beiden Einträge der Art `body_call` beschreiben den Aufruf von `checked_finish` in `publish` und den Aufruf von `finish` in `checked_finish`. Das sind zwei Aufrufstellen im Quelltext. Die beiden Zeilen unserer Tabelle betreffen dagegen zwei verschiedene Eingaben, die dieselbe Aufrufstelle erreichen.

Mit der geänderten Verzweigung lautet das Ergebnis `rejected`. Das Feld `accepted` steht auf `false` und der Diagnosecode lautet `type_mismatch`. Die Meldung nennt die Beweisverpflichtung `BodyCall` in `publish`. Der Quelltext hatte `verum check` bereits bestanden. Der Typkonflikt trat hier bei der nativen Prüfung eines Beweises auf.

Für die Datei mit der negierten Assertion lautet das Ergebnis weiterhin `verified`. Vergleichen Sie `source.sha256` und `source.span.sha256` in den vollständigen Berichten. Der Hashwert der Datei hat sich geändert, der Hashwert der ausgewählten Deklaration ist gleich geblieben. `main` ruft `publish` auf. Wer `publish` und die von dort erreichbaren Hilfsfunktionen prüft, prüft damit noch nicht die Erwartungen des Aufrufers.

## Was Sie vom Agenten verlangen sollten {#what-exists-and-what-remains-to-build}

Alle drei Worker-Prozesse endeten mit dem Exitcode 0, auch derjenige, der den Beweis ablehnte. Bewahren Sie die Anfrage und die vollständige Antwort zusammen mit dem exakten Quelltext, der Kennung des Werkzeugs und dem Exitcode auf. Prüfen Sie die ausgewählte Deklaration und das Urteil. Soll ein Negativtest einen fehlerhaften Aufruf aufdecken, verlangen Sie die Diagnose genau zu diesem Aufruf. Bei nicht unterstützter Syntax oder einem erreichten Ressourcenlimit bleibt die Frage offen.

Lassen Sie sich bei diesem Patch vom Agenten zeigen, wie die Bedingung sicherstellt, dass `ready` an der Aufrufstelle wahr ist. Die ursprüngliche Bedingung leistet das. Die vorgeschlagene Vereinfachung kann es nicht. Jede der beiden Tabellenzeilen zum Gegenbeispiel erklärt schon für sich, warum Sie den Patch trotz aller korrekten Rückgabewerte ablehnen sollten.

[Das Beispiel mit den Portnummern](/de/blog/verum-examined) prüft, ob ein Vertrag die Anforderung vollständig erfasst. [Das Beispiel zur Wiederherstellung](/de/blog/architecture-as-types) zeigt, wie zwei erneute Versuche durch unterschiedliche Operationen dieselbe Versionsnummer liefern können.
