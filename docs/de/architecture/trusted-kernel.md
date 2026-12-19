---
sidebar_position: 9
title: Vertrauensgrenzen des Kernels
description: Der Beweisterm-Checker, die breitere CoreTerm-Infrastruktur sowie die exakten Garantien von Zertifikat-Replay, Solver-Attestierungen und Audit-Registries.
locale: "de"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "0c211b3592854380"
slug: "/de/docs/architecture/trusted-kernel"
---

# Vertrauensgrenzen des Kernels {#kernel-trust-boundaries}

Verum trennt die Beweiskonstruktion von der Beweisprüfung. Die Grenze ist ein
ausführbarer Vertrag: Ein bestimmter Checker akzeptiert einen bestimmten Term
zu einem bestimmten Typ. Der Name `verum_kernel` allein benennt diesen Vertrag
nicht; die Crate enthält sowohl den kleinen Beweisterm-Kalkül als auch eine
breitere Sammlung von Verifikations- und Audit-Mechanismen.

Das architektonische Ziel ist eine Systemprogrammiersprache, in der Beweise,
ausführbare Programme und explizite Annahmen miteinander verbunden bleiben. Eine
verlässliche Verbindung erfordert die Unterscheidung der folgenden Oberflächen.

| Oberfläche | Eingabe und Autorität | Was eine Akzeptanz belegt |
|---|---|---|
| `proof_checker::Certificate::verify` | Geschlossener `Term` und `claimed_type` | Das Paar besteht die implementierten Regeln für abhängige Funktionen, Paare, Identitätstypen und gewöhnliche Induktion |
| `proof_checker_nbe::verify_certificate` | Dieselbe Zertifikatssprache | Ein zweiter Prüfalgorithmus liefert sein Urteil über dasselbe Paar |
| `infer` / `verify_full` | Breiterer `CoreTerm`, Kontext und Registries | Akzeptanz gemäß den Regeln dieser API und den registrierten Annahmen |
| `replay_smt_cert_with_obligation` | SMT-Envelope und erwarteter Hash der Verpflichtung | Envelope-Prüfungen und Zielzuordnung, gefolgt von einer expliziten Ablehnung, bis eine geprüfte Rekonstruktion verfügbar ist |
| Audit-Registries | Regel-Manifeste, Zitationen und deklarierte Anforderungen | Erfasste Abhängigkeiten und Policy-Prüfungen mit ihrer deklarierten Abdeckung |

Quellen: [`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs),
[`infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Einordnung des Kernels {#where-the-kernel-sits}

```mermaid
flowchart LR
    P["Beweiskonstruktion"] --> C["Geschlossener .vproof-Term + behaupteter Typ"]
    C --> A["Direkter Beweisterm-Checker"]
    C --> B["NbE-Vergleichs-Checker"]
    A --> V["Urteil über typisierten Term"]
    B --> D["Differential-Audit"]
    A --> D
    S["Solver-Ergebnis + Envelope"] --> R["Envelope- und Verpflichtungsprüfungen"]
    R --> W["Abgelehnt: keine geprüfte Beweisrekonstruktion"]
    F["Framework-Deklarationen"] --> T["Annahmen- und Grundlagen-Inventar"]
```

Für den minimalen Zertifikatspfad müssen Taktiksuche und Elaboration nicht als
vertrauenswürdig gelten, um wohlgetypte Terme zu erzeugen: Das Ergebnis wird
erneut geprüft. Die Prüfung eines Terms beweist jedoch nicht, dass sein
behaupteter Typ der Aussage entspricht, die der Benutzer beabsichtigt hat. Die
Verknüpfung von Quellaussagen, importierten Definitionen und Zertifikaten ist
eine separate Verpflichtung von Erzeuger und Verbraucher.

Die Brücke vom AST zum minimalen Ziel lehnt Theorem-Parameter und
`requires`-Klauseln, Quellfunktionsverträge sowie Quell-Verfeinerungstypen
explizit ab. Diese Pfade geben `UnsupportedExpression` zurück, bevor ein
Kernel-Ziel konstruiert wird. Explizite formale `VerificationGoal`-Eingaben
bleiben eine separate API. Siehe die [Grenze von Quelle zu Ziel](../verification/knowledge-systems.md#source-to-goal-boundary)
für das akzeptierte Fragment und die Ablehnungsergebnisse.

## Der CoreTerm-Kalkül {#the-coreterm-calculus}

Zwei Termsprachen erfüllen unterschiedliche Rollen:

- **`proof_checker::Term`** verwendet De-Bruijn-Indizes, Universen-Level-Ausdrücke,
  abhängige Funktionen und Paare, Identitätstypen, Reflexivität sowie einen
  endpunktindizierten Transport-Eliminator. Zudem trägt er vollständige
  Datentyp-Deklarationen erster Stufe mit abhängigen Feldern und Indizes,
  eigenen Konstruktoren, indizierter Induktion und geprüften lokalen
  Definitionen. Er besitzt keinen beliebigen `Axiom`-, SMT-, Verfeinerungs-
  oder kubischen Konstruktor.
- **`term::CoreTerm`** ist die breitere Repräsentation mit benannten Bindern,
  die von der Elaborations- und Verifikationsinfrastruktur verwendet wird. Sie
  repräsentiert außerdem Verfeinerungen, kubische Operationen, Quotienten,
  induktive Typen, Modalitäten und registrierte Axiome. Das Vorhandensein eines
  Konstruktors ist kein Beleg dafür, dass jede Nutzung in der Oberflächensprache
  in die minimale Zertifikatssprache abgesenkt wird.

Siehe die [Regelreferenz für Beweisterme](../verification/trusted-kernel.md)
für das akzeptierte Fragment. Verbraucher müssen benennen, welchen Kalkül ein
gespeichertes Artefakt verwendet; beide lassen sich nicht durch Ändern einer
Formatbezeichnung austauschen.

## Typisierungsregeln {#typing-rules}

Der minimale Zertifikat-Checker startet mit einem leeren Kontext. Er validiert
den behaupteten Typ, inferiert den Typ des Beweisterms und prüft anschließend
die Konversion. Universen-Level und abhängige Substitutionen sind Teil dieser
Prüfung. Ein akzeptiertes Urteil im offenen Kontext gilt bedingt unter diesem
Kontext; es ist kein geschlossenes Theorem, solange seine Annahmen nicht
abgebaut oder abstrahiert sind.

Das benannte `verify_full` erhält eine Axiom-Registry; `verify_with_inductives`
erhält zusätzlich eine Registry für induktive Typen. Deren Vertrauensgrenzen
umfassen die geprüften Deklarationen und expliziten Annahmen, die von diesen
Pfaden genutzt werden. Ein erfolgreiches Registry-Audit ersetzt nicht die
Prüfung eines konkreten Beweises gegen seine vollständige Aussage.

Für das benannte `CoreTerm::Refine` erfordert die Bildung einen Basistyp in
einem Universum sowie ein offenes Prädikat vom Typ `Prop` in dem um den
Verfeinerungsbinder erweiterten Kontext. Der Checker normalisiert den
inferierten Prädikattyp und erzwingt unabhängig davon die Tiefenbeschränkung.
Ein gewöhnlicher Boolean, ein Datenwert, ein Typ oder ein Beweis einer anderen
Aussage kann die Aussage selbst nicht ersetzen. Ein boolesches Quellprädikat
benötigt vor dieser Grenze eine geprüfte Reflektion in eine Aussage. Die
Bildung belegt, dass die Verfeinerung ein Typ ist; sie liefert keinen Bewohner
und beweist keine Instanz ihres Prädikats. Diese Regel erweitert den separaten
portablen Zertifikatkalkül nicht um einen Verfeinerungskonstruktor.

## Die substitute-Funktion {#the-substitute-function}

Der minimale Checker implementiert Variablenverdeckungsschutz (Capture Avoidance)
durch De-Bruijn-Shifting und Substitution. Die breitere `CoreTerm`-Implementierung
verwendet benannte Binder und die Erzeugung frischer Namen. Die Algorithmen
arbeiten auf unterschiedlichen Trägern und werden getrennt getestet.

Ein Substitutionstest kann einen konkreten Implementierungsfehler aufdecken.
Ein vollständiges metatheoretisches Erhaltungstheorem würde darüber hinaus alle
zulässigen Eingaben, Kontexte und Reduktionen in Beziehung setzen. Dies sind
unterschiedliche Formen von Evidenz.

## Definitionelle Gleichheit {#definitional-equality}

Die Konversion hängt vom gewählten Checker und der ihm zur Verfügung stehenden
Umgebung ab. Der breitere Normalisierer kann transparente Registry-Definitionen
entfalten, wenn ihm deren Registry übergeben wird; ein opakes Axiom bleibt opak.
Das Hinzufügen einer Registry kann daher Gleichheiten ermöglichen, die ein
Aufruf ohne Registry nicht herstellen kann. Gemeinsamer Normalisierungscode
macht die Einstiegspunkte nicht austauschbar.

Ein beschränkter Checker kann beim Abschließen einer Konversion scheitern.
Verbraucher müssen dieses Ressourcenergebnis festhalten, statt zu schließen, dass
die Aussage falsch sei. Das [Wissenssystem-Profil](../verification/knowledge-systems.md)
legt fest, wie diese Unterscheidung in gespeicherter Verifikationsevidenz
erhalten bleibt.

## `AxiomRegistry` {#axiomregistry}

Die Registry erfasst benannte Deklarationen, deklarierte Typen und die
Framework-Zuordnung. Transparente Definitionen und opake Annahmen haben
unterschiedliche Rollen: Eine Definition besitzt einen zu prüfenden Rumpf; ein
Postulat erweitert das, was angenommen werden darf. Eine bibliographische
Referenz beschreibt die Herkunft einer Annahme, nicht jedoch einen Beweisterm,
der diese Annahme beweist.

Die Klassifikation von Grundlagenprofilen kann deklarierte Inkompatibilitäten
und unaufgelöste Zitationen aufdecken. Sie beweist keine relative Konsistenz
und konstruiert keine treue Interpretation zwischen beliebigen Grundlagen.

## Das SMT-Zertifikat {#the-smt-certificate}

`SmtCertificate` trägt eine Envelope-Version, die Backend-Identität, Trace-Bytes,
den Hash der Verpflichtung sowie Diagnose-Metadaten. Der ausführbare Kernel
validiert den Envelope, bevor er `UnsupportedSmtCertificate` meldet: Opake
Solver-Ausgaben besitzen keine geprüfte Rekonstruktion und können weder einen
Axiom-Zeugen noch einen Beweis liefern. Fehlerhafte Envelopes behalten ihre
spezifischen Validierungsfehler.

`replay_smt_cert_with_obligation` vergleicht vor der Ablehnung nicht
unterstützter Evidenz zusätzlich den übergebenen erwarteten Hash. Dies erkennt
einen Envelope für eine andere Verpflichtung; ein passender Hash ist jedoch
weder ein Beweis noch die Erlaubnis, das Solver-Ergebnis zuzulassen. Der
erwartete Hash muss vom verbrauchenden Ziel stammen, nicht aus dem Zertifikat
selbst.

Eine Zulassung erfordert eine geprüfte Regel-für-Regel-Rekonstruktion oder ein
verifiziertes Entscheidungsverfahren, das auf genau diese Verpflichtung
angewendet wird. Solver-Diagnosen und Traces bleiben wertvolle Evidenz für
Untersuchungen, sind aber keine minimalen `.vproof`-Herleitungen. Das abstrakte
Regel-Inventar führt `K_Smt` als `Unsupported` und schließt es aus exportierten
Inferenzregeln sowie Theorem-Aggregaten aus.

## Aufzählung der TCB {#tcb-enumeration}

Für ein geschlossenes minimales Zertifikat umfasst die Ausführungsgrenze den
gewählten Checker, den Zertifikat-Decoder, die Host-Toolchain/Laufzeit und die
Maschine. Die Bedeutungsgrenze umfasst zusätzlich die Entsprechung zwischen
`claimed_type` und der vom Benutzer beabsichtigten Aussage.

Breitere Pfade fügen ihre eigenen Annahmen hinzu: Registries,
Solver-Attestierungen, Annahmen fremder Beweise oder Kompilierungssemantik.
Halten Sie diese Abhängigkeiten am Ergebnis vermerkt. Self-Hosting ändert die
Implementierungssprache; es entfernt für sich genommen weder das Vertrauen in
den Compiler noch beweist es Konsistenz.

`KernelV0Kernel` ruft den direkten Zertifikat-Checker auf, bevor es sein
Bootstrap-Manifest und die deklarierten Metatheorie-Anforderungen inspiziert.
Es fügt daher Policy-Prüfungen hinzu, keinen unabhängigen dritten
Term-Prüfalgorithmus. Siehe [Differential-Verifikation](../verification/two-kernel-architecture.md).

## Testabdeckung {#test-coverage}

Aus einem Verum-Sprach-Checkout heraus ausführen:

```bash
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Die Audit-Befehle verwenden das `verum`-Binary im ausgewählten Pfad.
Dokumentieren Sie dessen Identität und bewahren Sie positive sowie ablehnende
Kontrollen zusammen mit dem Bericht auf. Eine bestandene Testsuite liefert
Evidenz für die geprüften Fälle; ein sauberes Manifest oder Übereinstimmung
zwischen Checkern ist kein Beweis für die Korrektheit der gesamten
Implementierung.

## Siehe auch {#see-also}

- [Verifikationsprofil für Wissenssysteme](../verification/knowledge-systems.md)
  — reproduzierbare Prüfungen und ein Noesis-Integrationsvertrag.
- [Vertrauenswürdiger Beweisterm-Checker](../verification/trusted-kernel.md)
  — Regeln, Zertifikatssprache und Grenzen.
- [Verifikation durch externe Prover](./external-prover-verification.md)
  — was die Akzeptanz durch fremde Werkzeuge belegt.
- [Verifikationspipeline](./verification-pipeline.md)
  — Integration auf Compiler-Seite.
