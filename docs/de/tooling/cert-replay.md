---
sidebar_position: 20
title: "SMT-Zertifikatsinspektion"
description: "Verum-Dokumentation: SMT-Zertifikatsinspektion."
locale: "de"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/de/docs/tooling/cert-replay"
---

# SMT-Zertifikatsinspektion {#smt-certificate-inspection}

`verum cert-replay` inspiziert SMT-Zertifikatsformate und sammelt Adapter-Ergebnisse. Der `kernel_only`-Adapter prüft den Body-Hash, die erkannte Theorie, die Syntax sowie die registrierten Regelnamen. Er verifiziert **nicht** die logische Gültigkeit jeder Inferenz von ihren Prämissen zu ihrer Konklusion. Sein erfolgreiches Ergebnis lautet `StructuralOnly`, nicht `Accepted`.

Ein Zertifikat kann eine falsche Konklusion und einen frisch berechneten, exakt passenden Hash enthalten. Ebenso beweist das Erkennen des Namens `refl` nicht, dass die beiden Terme in seiner Konklusion gleich sind. Integrität und Regelnamen-Abdeckung sind nützliche Diagnosemittel, aber keines von beiden entfernt einen SMT-Solver aus der Trusted Computing Base.

Für native Beweisterme verwenden Sie das [native Urteils-Replay](./native-proof-replay.md), das eine exakte Aussage mit beiden nativen Verum-Prüfern kontrolliert.

## Befehle {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` und `cross-check` behalten stets das Ergebnis der Kernel-Inspektion bei. Beide geben einen Exit-Code ungleich null zurück, wenn nur strukturelle Evidenz vorliegt, einschließlich `cross-check` ohne `--require-consensus`. Berichte bleiben auch im Fehlerfall als Klartext, JSON und Markdown verfügbar. Fehlende angeforderte Adapter oder Werkzeuge verhindern ebenfalls einen Erfolg; das Weglassen von `--require-consensus` umgeht diese Anforderungen nicht.

Externe Inferenz-Replay-Adapter sind nicht implementiert. Die Auswahl eines beliebigen externen Solver-Replay-Adapters erzeugt ein `Error`, das den fehlenden Adapter benennt. Die Installation einer Solver-Programmdatei implementiert den Adapter nicht. Test-Doubles existieren ausschließlich in Unit-Test-Builds und können über die CLI nicht ausgewählt werden. Das Auflisten eines Backends oder Formats impliziert keine Unterstützung für semantisches Replay.

## Ergebnisautorität {#result-authority}

| Ergebnis | Bedeutung |
| --- | --- |
| `StructuralOnly` | Integrität und Syntax inspiziert; Inferenzgültigkeit nicht nachgewiesen. |
| `Accepted` | Der ausgewählte Adapter meldet erfolgreiches Replay. Seine Implementierung und Vertrauensgrenze müssen identifiziert werden. |
| `Rejected` | Inspektion oder Replay hat das Artefakt abgelehnt; prüfen Sie die Diagnosestufe. |
| `ToolMissing` | Der angeforderte Adapter konnte nicht ausgeführt werden. |
| `Error` | Replay hat kein verwertbares Ergebnis geliefert. |

Native Theorem-Zertifizierung erfordert eine wohlgeformte Aussage, einen dagegen geprüften Beweisterm, explizite Annahmen sowie eine getreue Elaboration aus dem Quellcode. Eine formatübergreifende Zertifizierung erfordert zusätzlich eine aussagenerhaltende Übersetzung und eine tatsächliche Prüfung durch das Zielsystem. Weder ein Zertifikatsdateiname noch ein erfolgreicher Exportbefehl belegen diese Verpflichtungen.
