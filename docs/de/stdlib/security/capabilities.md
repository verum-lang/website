---
sidebar_position: 14
title: "capabilities — unterstützte Grenzen"
description: "Wertbezogene Capability-Einschränkungen, Laufzeit-Berechtigungsprüfungen, nicht unterstützte Autorisierungsannotationen und die Abgrenzung zu Laufzeit-Klassifizierungslabels."
locale: "de"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/de/docs/stdlib/security/capabilities"
---

# Capabilities und Klassifizierungsgrenzen {#capabilities-and-classification-boundaries}

`core.security.capabilities` ist kein verfügbares Standardbibliotheksmodul,
und `@cap(...)` ist kein eingebauter Autorisierungsvertrag. Verwenden Sie
beide nicht, um festzulegen, wer eine Funktion aufrufen oder sensible Daten
freigeben darf. Ein nicht erkanntes Attribut kann mit einer Warnung
akzeptiert werden; eine erfolgreiche Kompilierung belegt nicht, dass die
Annotation eine Richtlinie durchsetzt. Siehe das
[Attributregister](/de/docs/reference/attribute-registry).

Für explizite Laufzeit-Berechtigungsprüfungen auf Systemaufruf- und
Ressourcenbereichen stellt die Standardbibliothek das separate Modul
`core.security.permission` (`check_permission`, `PermissionScope`,
`PermissionDenied`) bereit, das unabhängig von wertbezogenen Capability-Typen
und Klassifizierungsannotationen des Compilers arbeitet.

## Capability-Einschränkungen auf Werten {#capability-restrictions-on-values}

Die Sprache verfügt über eine separate, Capability-eingeschränkte Typform,
`T with [Read, Write]`. Sie beschreibt Einschränkungen auf einem Wert und
verleiht einer Funktion keine Berechtigung. Siehe
[Capability-Abschwächung](/de/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
für die unterstützte Typrelation und ihre Grenzen.

Diese Einschränkungen implementieren keine Benutzerauthentifizierung und
leiten keine Berechtigungen aus einem Laufzeit-Sicherheitslabel ab.
Anwendungscode muss Zugangsdaten validieren und seine Autorisierungsrichtlinie
vor der geschützten Operation anwenden.

## Laufzeit-Labels und Deklassifizierung {#runtime-labels-and-declassification}

[`core.security.labels`](/de/docs/stdlib/security/labels) stellt
Laufzeit-Klassifizierungs-Tags bereit. Ein `Labeled<T>` besitzt ein
Laufzeitfeld `Label`, keinen Label-Typparameter. Seine API bietet keine
Funktion `declassify(Labeled<T>)`, keinen Capability-gesicherten Extraktor
und keine automatische Protokollierung von Label-Änderungen.

Der Callback `combine` des Moduls erhält Rohwerte. Sein Ausgabe-Tag
schränkt nicht ein, was der Callback an Logs oder andere Ausgaben senden
darf. Prüfen Sie solche Operationen direkt, statt sich auf eine
`@cap`-Annotation oder einen abgeleiteten Deklassifizierungsbericht zu
verlassen.

## Klassifizierungsannotationen des Compilers {#compiler-classification-annotations}

Die Compiler-Behandlung von `@classification` und `@declassify` ist von
Laufzeit-Tags des Typs `Labeled<T>` getrennt. Im Klassifizierungs-Abwärtsfluss-Walker
führt `@declassify` auf einer Funktion dazu, dass der Rumpf dieser Funktion
übersprungen wird. Es extrahiert kein `Labeled<T>`, erfordert keine
`@cap`-Gewährung und beweist nicht, dass die Freigabe von Daten sicher ist.

Die reguläre Kompilierungspipeline erzwingt Deklarations- und
Kontextgrenzprüfungen unter einem erhöhten `mls_level`. Der
Aufruf-Klassifizierungs-Walker ist nicht in diese Pipeline integriert, und
sein Klassifizierungs-Sidecar bietet keine lexikalische Verfolgung oder
Verfolgung importierter Signaturen. Das Bestehen der Deklarationsprüfungen
belegt daher keine Nichtinterferenz und verhindert nicht jede
interprozedurale Offenlegung.

Der Annotationsleser und der Walker sind in
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
und
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs)
definiert. Laufzeit-Labels konfigurieren diese Analyse nicht automatisch.
Betrachten Sie die Annotationsverarbeitung, die Anwendungsautorisierung und
Laufzeit-Label-Vergleiche bei der Überprüfung eines Datenflusses als
getrennte Belange.

## Weiterführende Hinweise {#related-guidance}

- [Labels](/de/docs/stdlib/security/labels) — exportierte API,
  Tag-Ordnung und Callback-Einschränkungen.
- [Sicherheitsleitfaden](/de/docs/guides/security) — Sicherheitspraktiken
  für Anwendungen.
- [Capability-eingeschränkte Typen](/de/docs/language/types#capability-restricted-types)
  — die Typsyntax auf Wertebene.
