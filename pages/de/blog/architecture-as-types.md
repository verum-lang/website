---
id: "page:/de/blog/architecture-as-types"
slug: "/de/blog/architecture-as-types"
title: "Architektur als Typen: Verträge, die von Agenten geschriebene Änderungen überdauern"
description: "Ein Modul kann weiterhin wohlgetypt sein und dennoch gegen den Grund seiner Existenz verstoßen. Eine Persistenzschicht kann eine unerwartete Netzwerkabhängigkeit erhalten. Ein Request-Handler kann Erfolg melden, bevor seine Transaktion dauerhaft ist"
tags: ["architecture", "ats-v", "cve", "types", "llm", "verification"]
locale: "de"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "4282245282e5d85f"
---

# Architektur als Typen: Verträge, die von Agenten geschriebene Änderungen überdauern {#architecture-as-types-contracts-that-survive-agent-written-changes}

*Veröffentlicht 2026-04-25 · Verum Team*

Ein Modul kann weiterhin wohlgetypt sein und dennoch gegen den Grund seiner Existenz verstoßen. Eine Persistenzschicht kann eine unerwartete Netzwerkabhängigkeit erhalten. Ein Request-Handler kann Erfolg melden, bevor seine Transaktion dauerhaft ist. Ein Refactoring kann die heutige Ausgabe bewahren und dabei verändern, was eine spätere Aktion beobachtet.

Das sind architektonische Anforderungen. Sie nur in Prosa festzuhalten macht es leicht, sie zu übersehen, besonders wenn ein KI-Agent einen kleinen Teil eines größeren Systems mit unvollständigem Kontext bearbeitet. Verums Architektonisches Typsystem, ATS-V, gibt solchen Anforderungen eine strukturierte Oberfläche und verbindet sie mit Compiler-Analyse und Audits.

Die Unterscheidung ist wesentlich: **Eine Deklaration hält einen Anspruch fest; Analyse und Evidenz bestimmen, was dieser Anspruch einlöst.** Eine Annotation kann ein Modul nicht allein dadurch korrekt machen, dass sie es ein Theorem nennt.

## Mit den Fragen beginnen, die das System beantworten muss {#start-with-questions-the-system-must-answer}

Architektur wird für Werkzeuge nützlich, wenn sie als konkrete Einschränkungen ausgedrückt wird. Welche Operationen darf ein Modul ausführen? Welche Ressourcen dürfen seine Grenze überschreiten? Was muss ein Aufrufer bereitstellen? Welche Fehlerzustände sind zulässig? Von welchen Annahmen hängt ein Beweis ab?

ATS-V bündelt diese Informationen in einem `Shape`. Sein Vokabular umfasst die folgenden Konzepte:

| Konzept | Technische Frage |
|---|---|
| Capability | Welche Operationen und Ressourcen sind zulässig? |
| Boundary | Was darf eine Modulgrenze überschreiten, und unter welchen Bedingungen? |
| Composition | Welche Komponenten dürfen verbunden werden? |
| Lifecycle | Welche Art von Anspruch wird erhoben, und wie reif ist seine Evidenz? |
| Foundation | Welches logische Annahmen- oder Rahmenprofil ist deklariert? |
| Tier | Welche Ausführungsumgebung ist vorgesehen? |
| Stratum | Welche formale Klassifikation ist deklariert? |
| Shape | Wie werden diese Deklarationen für die Analyse kombiniert? |

Die [Primitiv-Referenz](/de/docs/architecture-types/primitives) beschreibt die Träger. Die [Quelldeklarationen](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) definieren die tatsächliche API. Ein strukturiertes Vokabular macht Anforderungen inspizierbar; es macht nicht jede Eigenschaft in diesem Vokabular entscheidbar.

Eine kleine Deklaration kann bescheiden beginnen:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition("1.0"),
)
module example.policy;
```

Dies deklariert ein Grundlagenprofil, ein Stratum und einen Lebenszyklus. Es liefert weder einen mathematischen Beweis einer Grundlage noch zertifiziert es ein Zahlungsprotokoll. `Definition` ist bewusst gewählt: `Lifecycle.Theorem(...)` ohne die entsprechende Evidenz anzubringen würde einen stärkeren Anspruch erheben, nicht diese Evidenz erzeugen.

## Was der Compiler tatsächlich prüft {#what-the-compiler-actually-checks}

Die [architektonische Phase](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/ats_v_phase.rs) verarbeitet `@arch_module`-Annotationen und gibt Diagnosen des Architekturprüfers aus. Sie extrahiert außerdem erkannte Capability-Fakten aus Funktionsrümpfen und propagiert sie über Aufrufzusammenfassungen. Lokale Aufrufgraphen und verfügbare importierte Zusammenfassungen steuern daher Informationen über den Annotationstext hinaus bei.

Das ist eine wichtige Richtung: Deklarationen sollen inferiertes Verhalten einschränken, statt Fakten darüber zu erfinden. Ihre Abdeckung hängt weiterhin davon ab, was der Extraktor erkennt, welche Zusammenfassungen verfügbar sind und wie Aufrufe sowie Grenzen repräsentiert werden. Eine Liste von Capabilities ist keine Betriebssystem-Sandbox, und statische Inferenz ist kein Beweis dafür, dass eine beliebige fremde Funktion diese Liste einhält.

Auch die Schwere der Diagnosen zählt. Der Compiler belässt einen falschen architektonischen Anspruch als Fehler, wenn der Prüfer den Widerspruch nachweisen kann. Einige **unerfüllte Verpflichtungen sind Warnungen**, wobei ein strenges Urteil an das Architektur-Audit und dessen CI-Richtlinie delegiert wird. Unannotierte Module unterliegen nicht automatisch denselben Deklarationsprüfungen. Eine erfolgreiche gewöhnliche Kompilierung lässt sich daher nicht als vollständige architektonische Zertifizierung lesen.

Diese Trennung kann schrittweise Einführung unterstützen, ohne fehlende Evidenz verschwinden zu lassen. Ein Team muss entscheiden, welche Verpflichtungen ein Release blockieren und die entsprechenden Prüfungen verlangen. Eine Warnung, die niemand auswertet, ist eine offene Verpflichtung, selbst wenn die Anwendung baut.

## Drei Achsen, drei verschiedene Verpflichtungen {#three-axes-three-different-obligations}

Capabilities, Berechnungseigenschaften von Funktionen und Kontextanbieter sind leicht zu verwechseln, weil alle nahe einer Funktionsdeklaration erscheinen können. Sie beantworten unterschiedliche Fragen:

| Achse | Frage | Beispiel einer fehlenden Garantie |
|---|---|---|
| Architektonische Capability | Ist diese Operation hier zulässig? | Die Erlaubnis zu schreiben begründet keine Atomarität |
| Funktionseigenschaft | Welche Art von Berechnung führt der Rumpf aus? | Reinheit (Pure) begründet nicht, dass eine Formel korrekt ist |
| Kontextabhängigkeit | Welcher Anbieter muss bereitgestellt werden? | Einen Datenbank-Anbieter zu erhalten begründet keine Autorisierung |

Die [Orthogonalitätsreferenz](/de/docs/architecture-types/orthogonality) erklärt diese Unterscheidung. Ein robuster Entwurf nutzt die Achsen gemeinsam und ergänzt die Verträge, die sie nicht ausdrücken.

Betrachten wir dauerhafte Publikation. Zu deklarieren, dass Zugriff auf eine Datenbank und einen Objektspeicher besteht, zeigt noch nicht, dass eine publizierte Version nach einem Absturz lesbar bleibt. Der Entwurf benötigt Zustände für Vorbereitung, dauerhafte Installation, Commit und Lesesichtbarkeit. Er muss festlegen, wem vorläufige Daten gehören, welche Übergänge wiederholt werden dürfen und was geschieht, wenn zwischen den Schritten ein Abbruch eintritt.

Dieser Zustandsautomat liefert Verpflichtungen, die eine Capability-Deklaration allein nicht ausdrücken kann. Tests können Abstürze an ausgewählten Grenzen durchspielen; ein Übergangsbeweis kann eine Invariante über alle modellierten Übergänge hinweg etablieren; eine native Korrespondenzprüfung kann feststellen, welche implementierten Operationen sie realisieren. Jeder Baustein beantwortet einen anderen Teil der Publikationsanforderung.

## Lebenszyklus-Labels müssen der Evidenz folgen {#lifecycle-labels-must-follow-evidence}

Das Lebenszyklus-Vokabular von ATS-V unterscheidet Definitionen, Hypothesen, bedingte Ergebnisse, Postulate, Interpretationen, Theoreme und zurückgezogene Ansprüche. Die zugehörige Klassifikation Konstruktiv / Verifizierbar / Ausführbar (Constructive / Verifiable / Executable) hilft, die auf verschiedenen Ebenen erwartete Evidenz zu strukturieren.

Diese Labels sind nur nützlich, wenn ihre Interpretation explizit ist. Ein Postulat erweitert die Annahmengrenze. Ein bedingtes Theorem behält seine Hypothesen. Eine Definition führt ein Objekt ein. Ein ausführbarer Zeuge demonstriert einen Fall. Nichts davon wird durch eine Metadatenänderung zu einem universellen mathematischen Theorem.

Ein konkretes Fehlermuster ist ein Record aus booleschen Flags wie „Kapital-Lemma geprüft“ und „Schwellenwert geprüft“. Zu beweisen, dass die Konjunktion dieser Flags eines der Flags impliziert, ist logisch gültig. Es sagt nichts darüber aus, ob das genannte Kapital-Lemma oder der Schwellenwert wahr ist. Der Beweis hat die boolesche Struktur des Records zertifiziert, während ein Leser fälschlicherweise die zugrunde liegende Mathematik für beglaubigt halten kann.

Die Abhilfe besteht darin, die tatsächlichen mathematischen Objekte und Aussagen mit der Evidenz zu verknüpfen. Das [endliche KT-Beispiel](/de/blog/ai-agents-tests-and-proofs#when-the-test-and-the-claim-agree-on-the-wrong-mathematics) zeigt, warum das in einem von Agenten entwickelten Korpus zählt. Lebenszyklus-Metadaten sollten diese Unterscheidung offenlegen, nicht verschleiern.

## Architektonische Analyse hat eine Modellgrenze {#architectural-analysis-has-a-model-boundary}

ATS-V umfasst Analysen für Architekturdefekte sowie zusätzliche Maschinerie für zeitliche, kontrafaktische und Refactoring-Beziehungen. Das sind nützliche Werkzeuge, um präzise Fragen über ein deklariertes Modell zu stellen.

Ein zeitlicher Datensatz kann einen Beobachter, ein Ereignis oder eine Ordnung repräsentieren. Er beweist nicht, dass ein Produktionsereignis zur aufgezeichneten physikalischen Zeit stattgefunden hat. Ein kontrafaktischer Auswerter kann modellierte Alternativen vergleichen. Er führt nicht jedes alternative Deployment aus. Ein Analysator kann ein Refactoring-Muster und dessen deklarierte Erhaltungsverpflichtungen erkennen. Das Erkennen des Musters ist kein Beweis dafür, dass beliebiger Quellcode alles beobachtbare Verhalten bewahrt.

Diese Grenze ist für KI-Agenten besonders wichtig. Ein Agent kann für all diese Konzepte plausible Metadaten erzeugen. Entscheidend ist die aus dem geprüften Modell gewonnene Evidenz und deren Verbindung zur Implementierung, nicht das Volumen der generierten Annotationen.

Für zustandsbehaftete Systeme hat Erhaltung oft eine zeitliche Form: Äquivalente Zustände müssen nach jeder zulässigen Aktion äquivalent bleiben. Gleiche Ausgabe im aktuellen Augenblick ist schwächer. Solche Anforderungen gehören in die Übergangssemantik und in Beweisverpflichtungen – neben den architektonischen Deklarationen, die sie auffindbar machen.

## Audit-Berichte sind strukturierte Evidenz, kein Pauschalurteil {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Befehle wie `verum audit --bundle` sammeln Ergebnisse aus konfigurierten Gates. Ein Abnehmer sollte prüfen, welche Gates gelaufen sind, was sie geprüft haben, welche Artefakte sie genutzt haben und welche Ergebnisse fehlten, nicht verfügbar oder bedingt waren. Eine boolesche Zusammenfassung kann den Geltungsbereich der zugrunde liegenden Prüfungen nicht erweitern.

Ein nützlicher Audit-Datensatz verknüpft:

1. Die deklarierte Anforderung und ihre formale Aussage.
2. Annahmen, unterstützte Semantik und ungelöste Verpflichtungen.
3. Quell-, Abhängigkeits-, Konfigurations- und Artefaktidentitäten.
4. Den Prüfer, sein Ergebnis und jeden abspielbaren Beweis.
5. Implementierungskorrespondenz und Laufzeitevidenz, wo erforderlich.

Dies ist eine Review-Disziplin, kein Versprechen, dass jeder aktuelle Audit-Export diese gesamte Kette bereits liefert. Das [Audit-Protokoll](/de/docs/architecture-types/audit-protocol) und die [Verifikationspipeline](/de/docs/architecture/verification-pipeline) beschreiben die einzelnen Einrichtungen. Eine Release-Richtlinie muss sich an ihrem tatsächlichen Umfang orientieren.

Eine Signatur kann die Provenienz eines Berichts bewahren, ohne seine Aussagen wahr zu machen. Dieselbe Prüfung zu wiederholen kann Reproduzierbarkeit bestätigen, ohne eine unabhängige Spezifikation hinzuzufügen. Mehrere Agenten laufen zu lassen kann ein Review verbessern, während eine gemeinsame Annahme unangetastet bleibt. Unabhängigkeit entsteht aus Evidenz und Methode, nicht bloß aus der Zahl der Beteiligten.

## Die Richtung: weniger Annotation, stärkere Korrespondenz {#the-direction-less-annotation-stronger-correspondence}

Die angestrebte Entwicklererfahrung besteht darin, architektonische Intention an einer sinnvollen Grenze zu formulieren und die Plattform die Routineverpflichtungen ableiten zu lassen. Aufrufgraphen-Zusammenfassungen sollen komponieren; wiederverwendbare Verträge sollen wiederholtes Boilerplate vermeiden; Änderungen sollen nur die Evidenz invalidieren, die sie betreffen; Diagnosen sollen ein Gegenbeispiel oder genau die fehlende Prämisse zeigen.

Bei einer von Agenten geschriebenen Änderung sollte das Review leicht erkennen lassen, ob der Agent die Implementierung geändert, die Anforderung aufgeweicht, eine Annahme hinzugefügt oder eine Prüfung umgangen hat. Das sind unterschiedliche Vorgänge und müssen unterscheidbar bleiben, selbst wenn alle syntaktisch gültigen Code erzeugen.

Verum besitzt Bausteine dieses Workflows: strukturierte Architekturdeklarationen, Rumpfanalyse, Vertrags- und Theoremprüfung, explizite Beweismetadaten und abgegrenztes externes Beweis-Replay. Vollständige Inferenz über beliebige Sprach- und Fremdcodegrenzen hinweg, umfassende zeitliche Korrespondenz sowie eine automatische artefaktgebundene Beweiskette bleiben weitergehende Ziele.

Architektur als Typen gelingt dann, wenn eine Anforderung über ein gewöhnliches Refactoring, einen generierten Patch, eine Compiler-Transformation und ein Release hinweg durchsetzbar bleibt. Diagramme, Entwurfsdiskussionen, Tests und operatives Urteilsvermögen bleiben wichtig. Der Beitrag der Sprache besteht darin, mehr ihrer Schlussfolgerungen präzise, wiederverwendbar und schwer stillschweigend verwerfbar zu machen.
