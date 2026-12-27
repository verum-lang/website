---
sidebar_position: 9
title: Kernel-Vertrauensgrenzen
description: "Der eigenständige duale Checker verum_proof (verum-native/1), die Out-of-Process-Grenze von verum_source_proof, die breitere CoreTerm-Infrastruktur in verum_kernel sowie die genauen Garantien von Zertifikat-Replay, Solver-Testaten und Audit-Registries."
locale: "de"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/de/docs/architecture/trusted-kernel"
---

# Kernel-Vertrauensgrenzen {#kernel-trust-boundaries}

Verum trennt Beweiskonstruktion von Beweisprüfung. Die Grenze ist
ein ausführbarer Vertrag: Ein bestimmter Checker akzeptiert einen bestimmten Term
unter einem bestimmten Typ. Drei getrennte Crates bilden den Prüf-Stack —
`verum_proof`, `verum_source_proof` und `verum_kernel` — und die Nennung eines
Crates allein legt noch nicht fest, welcher Vertrauensvertrag ausgeführt wurde.

Das architektonische Ziel ist eine Systemsprache, in der Beweise, ausführbare
Programme und explizite Annahmen verbunden bleiben. Eine verlässliche Verbindung
erfordert die Unterscheidung der folgenden Oberflächen.

| Oberfläche | Crate | Eingabe und Autorität | Was eine Annahme belegt |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | Striktes JSON-`Judgment` (`profile`, `statement`, `certificate`), geprüft durch **beide**, `proof_checker` (Substitution + WHNF) und `proof_checker_nbe` (NbE) | Beide Algorithmen akzeptieren den geschlossenen `Term` bei `statement == claimed_type` unter der gewählten Grundlage (`Intensional` oder Opt-in `FunctionExtensionality`) |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | Dasselbe `verum-native/1`-Urteil in einem isolierten Kindprozess mit OS-`setrlimit`-Obergrenzen und Wanduhr-Überwachung | Dasselbe duale Checker-Urteil sowie ein verifiziertes `WorkerReceipt`, das nicht vertrauenswürdige Eingaben vom Host-Prozess isoliert |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | Strikter `SourceRequest` (`verum-source-pi-id/1` oder `verum-source-finite/1`), geparst über `verum_fast_parser` und elaboriert zu einem `verum-native/1`-Urteil in einem isolierten Worker | Exakte UTF-8-Quellbytes und Spans stimmen mit SHA-256-Bindungen überein, begrenztes Dekodieren setzt JSON-Envelope- und `AdmissionLimits`-Budgets durch, und das elaborierte Urteil passiert `verum_proof`; zertifiziert **nicht** Compiler-Lowering oder native Ausführung |
| `proof_checker::Certificate::verify` & `proof_checker_nbe::verify_certificate` | `verum_proof` (re-exportiert durch `verum_kernel`) | Geschlossener `Term` und `claimed_type` | Direkte Einzelalgorithmus-Prüfung über abhängige Funktionen, Paare, Identitätstypen, erststufige/indizierte Datentypen und lokale Definitionen |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | Breiterer benannter `CoreTerm`, Kontext und Axiom-/Induktiv-Registries | Annahme gemäß den Regeln und registrierten Annahmen dieser API |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | `SmtCertificate`-Umschlag und erwarteter Verpflichtungs-Hash | Umschlagprüfungen und Zielzuordnung, gefolgt von expliziter Ablehnung (`KernelError::UnsupportedSmtCertificate`), bis eine geprüfte regelweise Rekonstruktion verfügbar ist |
| Audit-Registries & `VerificationVerdict::StructuralOnly` | `verum_kernel` | Regelmanifeste, Zitationen und deklarierte Anforderungen | Strukturelle Inspektion und Herkunftsnachweise (`StructuralOnly`), getrennt vom `Discharged`-Theorem-Replay |

Quellen:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Schnellstart {#quick-start}

Führen Sie ein geschlossenes arithmetisches Theorem aus, das ohne externe Axiome neben seinem ausführbaren `main` verifiziert wird:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Wo der Kernel sitzt {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Verum-Quelldeklaration"] --> SP["verum_source_proof<br/>(isolierter Worker: pi-id/1 oder finite/1)"]
    SP --> C["Geschlossenes verum-native/1-Urteil"]
    P["Direkter Zertifikat-Erzeuger"] --> C
    C --> ADM["verum_proof::admission<br/>(strikte Dekodierung + strukturelle Grenzen)"]
    ADM --> A["proof_checker (Substitution + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(beide müssen übereinstimmen)"]
    B --> V
    S["SMT-Solver-Ergebnis + SmtCertificate"] --> R["verum_kernel Umschlag- + Hash-Prüfungen"]
    R --> W["Abgelehnt: UnsupportedSmtCertificate"]
    F["Framework-Deklarationen & Manifeste"] --> T["VerificationVerdict::StructuralOnly"]
```

Auf dem minimalen Zertifikat-Pfad muss weder der Taktiksuche noch der Elaboration
vertraut werden, wohlgeformte Terme zu erzeugen: Das Ergebnis wird erneut geprüft.
Die Prüfung eines Terms belegt jedoch nicht, dass sein behaupteter Typ die
vom Benutzer beabsichtigte Aussage ist. Die Bindung zwischen Quellaussagen,
importierten Definitionen und Zertifikaten ist eine eigenständige Verpflichtung
von Erzeuger und Verbraucher.

Die AST-zu-Minimalziel-Brücke weist Theorem-Parameter und `requires`-Klauseln,
Quellfunktionsverträge sowie Verfeinerungstypen in Quellen explizit zurück.
Diese Pfade geben `UnsupportedExpression` zurück, bevor ein Kernel-Ziel konstruiert
wird. Explizite formale `VerificationGoal`-Eingaben bleiben eine separate API. Siehe die
[Quell-zu-Ziel-Grenze](../verification/knowledge-systems.md#source-to-goal-boundary)
für das akzeptierte Fragment und die Ablehnungsergebnisse.

## `verum_proof` und der duale Checker `verum-native/1` {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof` (`#![forbid(unsafe_code)]`) ist das eigenständige, portable
Beweisterm-Checker-Crate; `verum_kernel::proof_checker` und
`verum_kernel::proof_checker_nbe` sind dünne Re-Exporte seiner Module.

Der Zulassungs-Einstiegspunkt `verum_proof::admission::replay` erzwingt eine strikte
mehrstufige Pipeline für das Profil **`verum-native/1`** (intensional; der
Verifizierer kann sich außerdem explizit für `verum-native-funext/1` zur
Funktionsextensionalität entscheiden, und eingereichte Artefakte können das
gewählte Profil nicht stillschweigend verstärken):

1. **Strikte Dekodierung und strukturelle Grenzen (`AdmissionLimits`)**: Erzwingt
   maximale Eingabe-Bytes, iterative JSON-Container-Verschachtelungstiefe, Knotenanzahl
   und Termtiefe ohne rekursiven Deserialisierungsüberlauf; lehnt unbekannte
   oder doppelte JSON-Felder ab.
2. **Scope- und Aussagenbindung**: Prüft, dass alle de-Bruijn-Variablen innerhalb
   ihrer Binder geschlossen sind und dass `judgment.statement ==
   judgment.certificate.claimed_type` gilt.
3. **Duale unabhängige Termprüfung**: Führt **sowohl** den Substitutions-/WHNF-Checker
   (`Certificate::verify_with_foundation`) als auch den
   Normalisation-by-Evaluation-Checker
   (`proof_checker_nbe::verify_certificate_with_foundation`) aus. Beide
   müssen für `ReplayOutcome::Accepted` erfolgreich sein.
4. **Typisierte Betriebsergebnisse und Checker-Identität**: Jeder Fehlschlag wird auf
   ein explizites `ReplayOutcome` (`Accepted`, `Rejected`, `Unsupported`,
   `ResourceExhausted`, `Inconclusive`) abgebildet, sodass Normalisierungs-Fuel oder
   strukturelle Grenzen niemals als semantische Ablehnung getarnt werden. Jeder
   `Report` trägt einen BLAKE3-`checker_identity()`-Digest über die Zulassungsrichtlinie,
   das Profil und die Checker-Quellen.

Für nicht vertrauenswürdige Eingaben führt `verum_proof::process` (und das
`verum-proof`-Binary) das Replay in einem isolierten Kindprozess mit OS-`setrlimit`-Obergrenzen
(`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0` sowie
`RLIMIT_AS` auf Nicht-macOS-Unix) und Wanduhr-Überwachung durch den Elternprozess
aus und verifiziert das zurückgegebene `WorkerReceipt`, bevor das Urteil akzeptiert wird.

## Out-of-Process-Quellgrenze von `verum_source_proof` {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` bietet eine Opt-in-Elaboration für exakte Quellen auf
Basis des Produktions-Parsers (`verum_fast_parser`) und von `verum_proof`:

- **Zwei explizite Profile**: `verum-source-pi-id/1` elaboriert eine ausgewählte
  Top-Level-Deklaration `theorem`, `lemma` oder `corollary` (einschließlich
  abhängiger Produkte mit `forall` oder rein Meta-parametrisierter abhängiger
  Rang-2-Gesetzeshypothesen `fn<i: meta X>() -> E(...)`, instanziiert über
  explizite Termanwendung `law(j)`, während Deklarationen mit Attributen
  abgelehnt werden, die eine explizite Semantik erfordern);
  `verum-source-finite/1` prüft Verträge eines totalen endlichen Quellfragments.
- **Exakte Quellbindung**: Jeder `SourceReport` bindet den SHA-256-Digest der
  vollständigen Quellbytes, den exakten UTF-8-Deklarations-Span, die
  Elaborator-Identität sowie den eingebetteten `verum-native/1`-`Report` und das
  `Judgment` (`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`).
- **Out-of-Process-Isolation und begrenztes Dekodieren von Berichten**: Nicht
  vertrauenswürdige Quellanfragen laufen in einem begrenzten Worker-Prozess
  (`WORKER_LIMITS`, `verum-source-replay`-Binary) statt In-Process in einem
  Server oder einer IDE. Aufrufer dekodieren und validieren die Worker-Ausgabe
  über `SourceReport::decode_for(&bytes, &request)` (oder
  `SourceReport::decode_bounded` + `validate_for`), das eine iterative
  JSON-Envelope-Prüfung mit `O(1)`-Stackbedarf (`REPORT_JSON_NESTING_LIMIT`)
  sowie strukturelle `AdmissionLimits`-Schranken durchsetzt — und gültige
  Beweisberichte mit mehr als 128 JSON-Containern auf gewöhnlichen Stacks
  verarbeitet —, bevor Profil, Deklaration, Quell-/Span-Hashes,
  Elaborator-Identität und Konsistenz des nativen Checkers verifiziert werden.
- **Geltungsgrenze**: Keines der beiden Quellprofile zertifiziert Compiler-Lowering,
  Bytecode-Ausführung oder native Codegenerierung.

Bei einem Graphen aus Pi/Id-Beweisen schlägt `verum-source-replay --modules-review` ein Ziel zur Prüfung vor. Speichern Sie das genehmigte Ziel getrennt von der Eingabe. `verum-source-replay --modules-replay approved.json` gleicht den gesamten Importgraphen damit ab und übergibt jedes geschlossene Urteil an `verum-proof` im selben Verzeichnis. Der Vorschlag allein bestätigt keinen Satz.

## Der `CoreTerm`-Kalkül {#the-coreterm-calculus}

Zwei Termsprachen erfüllen unterschiedliche Rollen:

- **`proof_checker::Term`** verwendet de-Bruijn-Indizes, Universums-Level-Ausdrücke,
  abhängige Funktionen und Paare, Identitätstypen, Reflexivität sowie einen
  endpunktindizierten Transport-Eliminator. Es umfasst außerdem vollständige
  erststufige Datentypdeklarationen mit abhängigen Feldern und Indizes, eigenen
  Konstruktoren, indizierter Induktion und geprüften lokalen Definitionen. Es enthält
  keine beliebigen `Axiom`-, SMT-, Verfeinerungs- oder kubischen Konstruktoren.
- **`term::CoreTerm`** ist die breitere Repräsentation mit benannten Bindern, die von
  der Elaborations- und Verifikationsinfrastruktur verwendet wird. Sie repräsentiert
  auch Verfeinerungen, kubische Operationen, Quotienten, Induktive, Modalitäten und
  registrierte Axiome. Die Existenz eines Konstruktors ist kein Beleg dafür, dass jede
  Verwendung in der Oberflächensprache in die minimale Zertifikatsprache abgesenkt wird.

Siehe die [Beweisterm-Regelreferenz](../verification/trusted-kernel.md)
für das akzeptierte Fragment. Verbraucher müssen benennen, welchen Kalkül ein
gespeichertes Artefakt verwendet; die beiden lassen sich nicht durch bloßes Ändern
eines Format-Labels austauschen.

## Typisierungsregeln {#typing-rules}

Der minimale Zertifikat-Checker beginnt mit einem leeren Kontext. Er validiert den
behaupteten Typ, inferiert den Typ des Beweisterms und prüft dann die Konversion.
Universums-Level und abhängige Substitutionen sind Teil dieser Prüfung.
Ein akzeptiertes Urteil im offenen Kontext gilt bedingt unter diesem Kontext; es ist
kein geschlossenes Theorem, solange seine Annahmen nicht entladen oder abstrahiert sind.

Das benannte `verify_full` erhält eine Axiom-Registry; `verify_with_inductives`
erhält zusätzlich eine Induktiv-Registry. Ihre Vertrauensgrenzen umfassen die
geprüften Deklarationen und expliziten Annahmen, die über diese Pfade genutzt werden.
Ein erfolgreiches Registry-Audit ersetzt nicht die Prüfung eines konkreten Beweises
gegen seine vollständige Aussage.

Für benanntes `CoreTerm::Refine` erfordert die Bildung einen Basistyp in einem
Universum sowie ein offenes Prädikat vom Typ `Prop` in dem durch den
Verfeinerungsbinder erweiterten Kontext. Der Checker normalisiert den inferierten
Prädikattyp und erzwingt unabhängig die Tiefenbeschränkung. Ein gewöhnlicher
Boolean, ein Datenwert, ein Typ oder ein Beweis einer anderen Aussage kann die
Aussage selbst nicht ersetzen. Ein boolesches Quellprädikat erfordert vor dieser
Grenze eine geprüfte Reflexion in eine Aussage. Die Bildung belegt, dass die
Verfeinerung ein Typ ist; sie liefert keinen Bewohner und beweist keine Instanz
ihres Prädikats. Diese Regel erweitert den separaten portablen Zertifikatkalkül
nicht um einen Verfeinerungskonstruktor.

## Die `substitute`-Funktion {#the-substitute-function}

Der minimale Checker implementiert Capture-Vermeidung durch de-Bruijn-Shifting
und Substitution. Die breitere `CoreTerm`-Implementierung nutzt benannte Binder
und Fresh-Name-Generierung. Die Algorithmen arbeiten auf unterschiedlichen Trägern
und werden getrennt getestet.

Ein Substitutionstest kann einen konkreten Implementierungsfehler aufdecken. Ein
vollständiges metatheoretisches Erhaltungstheorem würde darüber hinaus alle
zulässigen Eingaben, Kontexte und Reduktionen in Beziehung setzen. Dies sind
unterschiedliche Formen von Evidenz.

## Definitionelle Gleichheit {#definitional-equality}

Die Konversion hängt vom gewählten Checker und der ihm zur Verfügung stehenden
Umgebung ab. Der breitere Normalisierer kann transparente Registry-Definitionen
entfalten, sofern ihm ihre Registry übergeben wird; ein opakes Axiom bleibt opak.
Das Hinzufügen einer Registry kann daher Gleichheiten ermöglichen, die ein
Registry-freier Aufruf nicht herstellen kann. Gemeinsamer Normalisierungscode macht
die Einstiegspunkte nicht austauschbar.

Ein begrenzter Checker kann bei einer Konversion nicht terminieren. Verbraucher
müssen dieses Ressourcenergebnis festhalten, anstatt zu schließen, die Aussage sei falsch.
Das [Wissenssystem-Profil](../verification/knowledge-systems.md)
legt fest, wie diese Unterscheidung in gespeicherter Verifikationsevidenz erhalten bleibt.

## `AxiomRegistry` {#axiomregistry}

Die Registry erfasst benannte Deklarationen, deklarierte Typen und
Framework-Zuordnungen. Transparente Definitionen und opake Annahmen haben
unterschiedliche Rollen: Eine Definition besitzt einen zu prüfenden Rumpf; ein
Postulat erweitert das, was vorausgesetzt werden darf. Eine bibliografische Referenz
beschreibt die Herkunft einer Annahme, keinen Beweisterm, der diese Annahme belegt.

Die Klassifikation nach Grundlagenprofilen kann deklarierte Inkompatibilitäten und
ungeklärte Zitationen aufdecken. Sie beweist keine relative Konsistenz und
konstruiert keine treue Interpretation zwischen beliebigen Grundlagen.

## Das SMT-Zertifikat {#the-smt-certificate}

`SmtCertificate` trägt eine Umschlagversion, eine Backend-Identität, Trace-Bytes,
einen Verpflichtungs-Hash und Diagnose-Metadaten. Der ausführbare Kernel validiert
den Umschlag, bevor er `UnsupportedSmtCertificate` meldet: Opake Solver-Ausgaben
besitzen keine geprüfte Rekonstruktion und können weder einen Axiom-Zeugen noch
einen Beweis erzeugen. Fehlerhafte Umschläge behalten ihre spezifischen Validierungsfehler.

`replay_smt_cert_with_obligation` vergleicht zusätzlich den übergebenen erwarteten
Hash, bevor nicht unterstützte Evidenz abgelehnt wird. Dies erkennt einen Umschlag
für eine andere Verpflichtung; ein passender Hash ist weder ein Beweis noch eine
Erlaubnis, das Solver-Ergebnis zuzulassen. Der erwartete Hash muss vom verbrauchenden
Ziel stammen, nicht aus dem Zertifikat selbst.

Die Zulassung erfordert eine geprüfte regelweise Rekonstruktion oder ein
verifiziertes Entscheidungsverfahren, angewendet auf genau die jeweilige
Verpflichtung. Solver-Diagnosen und Traces bleiben wertvolle Evidenz für
Untersuchungen, sind jedoch keine minimalen `.vproof`-Herleitungen. Das abstrakte
Regelinventar führt `K_Smt` als `Unsupported` und schließt es von exportierten
Inferenzregeln sowie Theorem-Aggregaten aus. In `verum_kernel::verdict` melden
strukturelle Inspektionen, Manifest-Audits und Zitationsprüfungen
`VerificationVerdict::StructuralOnly` — explizit getrennt von
`VerificationVerdict::Discharged` —, sodass diagnostische Beobachtungen niemals
Autorität zur Theorem-Entladung verleihen.

## TCB-Aufzählung {#tcb-enumeration}

Für ein geschlossenes minimales Zertifikat umfasst die Ausführungsgrenze den
gewählten Checker, den Zertifikat-Dekoder, die Host-Toolchain/-Laufzeit und die
Maschine. Die Bedeutungsgrenze umfasst zusätzlich die Entsprechung zwischen
`claimed_type` und der vom Benutzer beabsichtigten Aussage.

Breitere Pfade fügen ihre eigenen Annahmen hinzu: Registries, Solver-Testate,
fremde Beweisannahmen oder Kompilierungssemantik. Belassen Sie diese Abhängigkeiten
am Ergebnis. Self-Hosting ändert die Implementierungssprache; es beseitigt von
sich aus weder das Vertrauen in den Compiler noch belegt es Konsistenz.

`KernelV0Kernel` ruft den direkten Zertifikat-Checker auf, bevor er sein
Bootstrap-Manifest und deklarierte Metatheorie-Anforderungen inspiziert. Er ergänzt
daher Policy-Prüfungen, statt eines unabhängigen dritten Term-Prüfalgorithmus.
Siehe [differenzielle Verifikation](../verification/two-kernel-architecture.md).

## Testabdeckung {#test-coverage}

Aus einem Verum-Sprach-Checkout ausführen:

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Die Audit-Befehle verwenden das `verum`-Binary im ausgewählten Pfad. Protokollieren Sie seine
Identität und legen Sie positive wie ablehnende Kontrollen dem Bericht bei. Eine
bestandene Suite liefert Evidenz für geprüfte Fälle; ein sauberes Manifest oder die
Übereinstimmung zwischen Checkern ist kein Beweis für die Korrektheit der gesamten
Implementierung.

## Siehe auch {#see-also}

- [Verifikationsprofil für Wissenssysteme](../verification/knowledge-systems.md)
  — reproduzierbare Prüfungen und ein Noesis-Integrationsvertrag.
- [Vertrauenswürdiger Beweisterm-Checker](../verification/trusted-kernel.md)
  — Regeln, Zertifikatsprache und Grenzen.
- [Verifikation externer Beweiser](./external-prover-verification.md)
  — was die Annahme durch externe Werkzeuge belegt.
- [Verifikationspipeline](./verification-pipeline.md)
  — Integration auf Compiler-Seite.
