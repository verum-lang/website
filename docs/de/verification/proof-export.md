---
sidebar_position: 9
title: Beweisexport
description: "Verum-Dokumentation: Beweisexport."
locale: "de"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/de/docs/verification/proof-export"
---

# Beweisexport {#proof-export}

`verum export` **lehnt** die Beweisziele Lean, Coq, Dedukti, Metamath und Agda derzeit
**ab**, bevor Ausgabedateien erstellt werden. Der Projektexporter überträgt die
exakte typisierte Quellaussage noch nicht bis zu diesen Renderern. Das Ausgeben von
`axiom name : Prop`, `sorry`, `Admitted` oder einem unbekannten Beweiskörper würde
diese Aussage nicht belegen. Ein Quellenverweis oder ein Herkunfts-Sidecar kann diese
fehlende Übersetzung nicht beheben.

Die Ablehnung erhält bestehende benutzerausgewählte Ausgaben und gibt eine explizite
Diagnose für nicht unterstützte Ziele aus. Eine Wiederholung des Befehls überschreibt
weder ein altes Artefakt noch ersetzt es dieses stillschweigend durch ein Gerüst.
Historische Gerüste bleiben als unfertige Migrationseingaben dort erhalten, wo sie
zuvor gespeichert wurden.

## Unterschiedliche Artefakte {#distinct-artifacts}

| Artefakt | Bedeutung |
|---|---|
| `verum-native/1`-Urteil | Exakte native Aussage und Zertifikat, die vom portablen Prüfer wiedergegeben (replayed) werden |
| `verum-native-funext/1`-Urteil | Natives Beweis-Replay unter explizit ausgewählter abhängiger Funktionsextensionalität |
| `verum-source-pi-id/1`-Träger | Tatsächlicher Quellcode plus ausgewählte Deklaration, elaboriert unter einem expliziten logischen Profil |
| `verum-source-finite/1`-Träger | Tatsächlicher endlicher Funktionskörper und Verträge, elaboriert in ein natives Urteil über alle Eingaben |
| `.vproof` | Minimales abgeschlossenes Zertifikat, das von `check-proof` unter seinem eigenen Eingabevertrag akzeptiert wird |
| `SmtCertificate` | Solver-Umschlag mit einer separaten Replay-Vertrauensgrenze; strukturelles Replay ist keine Beweisautorität |
| Typisierte IR | Programmdarstellung, kein Theorembeweis in einem externen System |
| OWL-2-Ausgabe | Ontologiedarstellung, nicht automatisch ein Beweis der Quellverträge |
| Historisches Herkunfts-Sidecar | Quellenzuordnung, kein Theoremzertifikat |

Die beibehaltenen externen Renderer sind Implementierungskomponenten, keine aktivierten
Beweiszulassungspfade des Projekts. Unterstützte Anwendungen erhalten jedes explizite
Argument. Ein Renderer lehnt Zwischenpropositionen, bereichsgebundene Bindungen oder
generische Instanziierungen ab, die er nicht originalgetreu übersetzen kann; er darf
diese Schritte nicht weglassen und nur die abschließende Folgerung beweisen.
Formatierungstests allein belegen keine Akzeptanz durch den Zielprüfer. Eine gezielte
unabhängige Lean-Kontrolle prüft eine tatsächlich gerenderte Anwendung und weist
dieselbe Anwendung mit einem fehlerhaften Argument zurück. Dies belegt keine allgemeine
Übersetzungskorrekturheit. Für die heutige Quell-/Native-Prüfung verwenden Sie das
[Wissenssystem-Profil](./knowledge-systems.md) oder das explizite
[Profil für endliche Quellfunktionen](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Bedingungen für die Aktivierung eines Beweisziels {#conditions-for-enabling-a-proof-target}

Eine vollständige Übersetzung muss die gesamte Quellaussage erhalten: Binder,
Universen, abhängige Typen, Prämissen, Definitionen und angenommene Axiome. Ein
Beweisterm muss seine übersetzte Aussage bewohnen; eine Proposition selbst ist kein
Beweis für sich. Der Zielprüfer muss diesen Term ohne undeklarierte Annahme und ohne
offene Lücke (`admit`/`sorry`) wiedergeben. Quell-/Zielidentitäten und Prüferergebnisse
müssen erhalten bleiben.

Beweiserhaltung ist schwächer als Konservativität, Treue oder Äquivalenz der
Grundlagen. Diese Eigenschaften erfordern eigene Beweise. Eine einzelne
Framework-Bezeichnung kann keine davon belegen.

Das Zulassungs-Gate des Projekts befindet sich in
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs).
Der unabhängige Quellelaborator befindet sich in
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof).
