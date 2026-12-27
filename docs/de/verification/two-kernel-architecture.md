---
sidebar_position: 8
title: Differentielle Kernel-Verifikation
description: "Direkte und NbE-Beweisprüfung, ein manifestgestützter Policy-Wrapper und der Geltungsbereich der implementierungsübergreifenden Verifikation."
slug: "/de/docs/verification/two-kernel-architecture"
locale: "de"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# Differentielle Kernel-Verifikation {#differential-kernel-verification}

Verums Registry führt mehrere Verifikationsmechanismen über dasselbe
Zertifikat aus. Der direkte Prüfer und der NbE-Prüfer verwenden unterschiedliche
Algorithmen. Der Slot `kernel_v0` umschließt den direkten Prüfer mit zusätzlichen
Manifest- und Metatheorie-Policy-Prüfungen. Diese Unterscheidung bestimmt, welche
Arten gemeinsamer Fehler ein Vergleich aufdecken kann.

## Schnellstart {#quick-start}

Verifizieren Sie eine geschlossene arithmetische Identität, die sowohl Verums Substitutionsprüfer als auch der NbE-Prüfer identisch validieren:

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. Warum mehrere Kernel? {#1-why-multiple-kernels}

Unabhängige Implementierungen können aufgrund eines Fehlers bei Substitution,
Konversion, Typisierung oder Universenbehandlung voneinander abweichen. Der
Vergleich anhand gültiger und ungültiger Zertifikate macht solche Abweichungen
reproduzierbar. Übereinstimmung schließt einen gemeinsamen Spezifikationsfehler,
einen Fehler in gemeinsam genutzten Hilfsfunktionen oder einen nicht geprüften
Fall nicht aus.

Die Vergleichseinheit ist ein Zertifikat im unterstützten Fragment, nicht
jedes Merkmal, das von der umfassenderen Crate `verum_kernel` abgebildet wird.
Ein Ergebnis muss die beteiligten Implementierungen sowie die Information
ausweisen, ob deren Prüfungen innerhalb der gewählten Limits abgeschlossen wurden.

## 2. Der Kernel der vertrauenswürdigen Basis — Algorithmus A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` prüft eine De-Bruijn-Sprache `Term` mit
abhängigen Funktionen, abhängigen Paaren, Universen-Level-Ausdrücken sowie
Identitätstypen mit dem implementierten Transport-Eliminator. Er führt
explizites Shifting, explizite Substitution und eine Konversionsprüfung durch.

Ein geschlossenes `Certificate` enthält den Term und seinen beanspruchten Typ.
`Certificate::verify` prüft den beanspruchten Typ und den Term im leeren
Kontext. Beliebige SMT-, Verfeinerungs-, kubische und Framework-Axiom-Knoten
sind nicht Teil dieser Sprache. Siehe die [Regelreferenz](./trusted-kernel.md).

## 3. Der NbE-Kernel — Algorithmus B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` prüft dieselbe Termsprache mittels
Normalisation by Evaluation (NbE). Terme werden zu Werten und Closures
ausgewertet; die Quotation rekonstruiert Normalformen zum Vergleich.

Die Algorithmen für Auswertung und Binder-Behandlung unterscheiden sich vom
direkten Prüfer. Die Implementierungen teilen sich jedoch Syntax,
Level-Repräsentationen und Fehlertypen einschließlich der Level-Hilfsfunktionen.
Daher kann ein Fehler in der gemeinsamen Universen-Normalisierung beide
betreffen. „Unterschiedlicher Algorithmus“ ist eine nützliche
Engineering-Eigenschaft, kein Anspruch auf vollständige
Implementierungsunabhängigkeit.

## 4. Der Manifest-Prüfer kernel_v0 — Algorithmus C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` führt folgende Operationen aus:

1. Ruft `Certificate::verify`, den direkten Prüfer, auf.
2. Prüft die Discharge-Status-Policy des Bootstrap-Manifests.
3. Prüft deklarierte Metatheorie-Anforderungen gegen eine konfigurierte Obergrenze.
4. Prüft die zugehörigen Ergebnisse des strikten Intrinsic-Dispatch.

Dieser Wrapper kann Abweichungen zwischen Manifest und Policy erkennen. Er kann
ein falsches Term-Urteil, das bereits mit seinem ersten Schritt geteilt wird,
nicht unabhängig widerlegen. Ebenso wenig kompiliert und startet er den in
Verum geschriebenen Bootstrap-Korpus als eigenständigen Beweisprüfer. Die
Bezeichnung „Algorithmus C“ benennt einen Registry-Slot, keine dritte
unabhängige Implementierung der Konversion.

Die maßgebliche Implementierung ist in
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs)
einsehbar.

## 5. Das differentielle Gate {#5-the-differential-gate}

Ausführung aus einem Verum-Checkout mit ausgewähltem Ziel-Binary:

```bash
verum audit --differential-kernel --format json
```

Das Audit verwendet die kanonische Testbatterie aus
`verum_kernel::canonical_battery`. Die Registry meldet einstimmige Annahme,
einstimmige Ablehnung oder Uneinigkeit samt den Diagnosen der beteiligten
Prüfer. Die Batterie enthält erwartete Ablehnungsfälle: Jede Eingabe
anzunehmen ist ein Fehler, kein erfolgreiches Audit.

`verum check-proof file.vproof` verwendet den direkten Prüfer. Es führt nicht
implizit die gesamte Registry aus. Konsumenten, die mehrere Prüfungen
benötigen, müssen ihr gewähltes Vergleichsprofil explizit aufrufen und dessen
Ergebnis aufbewahren.

Ein Fehler eines Prüfers kann auf nicht unterstützte Eingaben, ein
Ressourcenlimit oder eine Policy-Einschränkung zurückgehen. Untersuchen Sie das
konkrete Ergebnis, bevor Sie behaupten, ein anderer Prüfer habe ein ungültiges
Theorem akzeptiert. Ein fehlerhaft geformtes Zertifikat und eine falsche
mathematische Aussage sind ebenfalls unterschiedliche Sachverhalte.

## 6. Mutations-Fuzz-Schicht {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

Das Mutations-Audit untersucht Änderungen an Seed-Zertifikaten und speichert
Gegenbeispiele zur Übereinstimmung. Die Abdeckung hängt vom Seed-Korpus, den
Mutationsoperationen und dem Budget ab. Eine minimierte Abweichung ist ein
nützlicher Regressionsnachweis; das Ausbleiben von Abweichungen ist keine
erschöpfende Verifikation des Kalküls oder seiner Implementierungen.

Für den sprachübergreifenden Vergleich:

```bash
verum audit --differential-lean-checker --format json
```

Dies führt einen in Lean verfassten ausführbaren Verum-Referenzprüfer aus. Das
unterscheidet sich davon, den Prüfer in Lean als korrekt zu beweisen, und
unterscheidet sich wiederum davon, jeden Verum-Beweis als Ableitung in Leans
eigener Typentheorie zu exportieren. Siehe
[das Lean-Vergleichsprotokoll](../architecture/differential-lean-checker.md).

## 7. Lebendigkeitsprüfung — die Eigenprüfung des Audits {#7-liveness-pin-the-audit-s-own-check}

Ein absichtlich stets akzeptierender Prüfer ist ein nützliches Test-Double: Er
muss bei Ablehnungskontrollen widersprechen. So wird geprüft, dass der
Testrahmen tatsächliche Ergebnisse vergleicht. Positivkontrollen verhindern
zudem, dass eine defekte, stets ablehnende Implementierung als erfolgreich
erscheint.

Halten Sie diese Kontrollen getrennt von der Produktionsinstanz. Ein Test-Double
darf das Audit ausüben; es darf niemals eine Stimme abgeben, die ein Theorem
autorisiert.

## 8. Warum dies in der Praxis wichtig ist {#8-why-this-matters-in-practice}

Für ein Wissens- und Theoriemanagementsystem identifiziert ein Vergleichsbeleg
ein Artefakt, die Mechanismen, die es geprüft haben, deren Ergebnisse sowie
etwaige Abweichungen. Dies unterstützt präzise Regressionsberichte und erneute
Prüfungen nach einer Aktualisierung eines Prüfers. Das
[Noesis-Profil](./knowledge-systems.md) hält diese Nachweise getrennt von
Grundlagenannahmen und Übersetzungsbehauptungen.

Für diese Technik gibt es Vorbilder. Leans eigene Dokumentation beschreibt
unabhängige Prüfer-Implementierungen; Verums Beitrag muss an seiner
implementierten Abdeckung und seiner nützlichen Integration gemessen werden,
nicht an der Behauptung, anderen Systemen fehle eine unabhängige Prüfung.
[Leans Kernel-Dokumentation](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. Die Vertrauensdelegation {#9-the-trust-delegation}

Jedes akzeptierte Zertifikat bleibt abhängig von der Korrektheit des gewählten
Prüfers, des Decoders und der Ausführungsumgebung. Der Vergleich von
Algorithmen verringert die Anfälligkeit für bestimmte Implementierungsfehler.
Er beseitigt jedoch weder gemeinsamen Code noch Compiler- oder
Hardware-Abhängigkeiten und beweist nicht die Entsprechung zwischen der
formalen Aussage und der beabsichtigten externen Behauptung.

Manifest-Einträge und Framework-Zitate dokumentieren zusätzliche Annahmen; sie
können eine fehlende Ableitung nicht ersetzen. Halten Sie Beweisprüfung,
Annahmeninventare und Nachweise zur Übersetzungserhaltung getrennt.

## 10. Self-Hosting-Vertrag {#10-self-hosting-contract}

Ein selbstgehosteter Prüfer würde eine ausführbare Implementierung in Verum,
einen fixierten Bootstrap-/Compiler-Pfad sowie Vergleichstests über derselben
Zertifikatssprache erfordern. Seine eigene Kompilierung und Metatheorie
bräuchten weiterhin eine explizite Vertrauensbegründung. Der bestehende
Manifest-Wrapper etabliert diese Eigenschaften nicht durch das bloße Einlesen
in Verum verfasster Deklarationen.

## 11. Querverweise {#11-cross-references}

- [Beweisterm-Regeln](./trusted-kernel.md)
- [Vertrauensgrenzen des Kernels](../architecture/trusted-kernel.md)
- [Prozessinternes differentielles Protokoll](../architecture/three-kernel-differential.md)
- [Replay externer Beweiser](../architecture/external-prover-verification.md)
- [Verifikationsprofil für Wissenssysteme](./knowledge-systems.md)
