---
sidebar_position: 12
title: "labels — Laufzeit-Klassifikations-Tags"
description: "Label-Werte, explizite Flussvergleiche und die Labeled-Wrapper-API."
locale: "de"
canonicalId: "stdlib/security/labels"
canonicalSha256: "e4d9378061f99f20"
slug: "/de/docs/stdlib/security/labels"
---

# `core.security.labels` — Laufzeit-Klassifikations-Tags {#core-security-labels-runtime-classification-tags}

`core.security.labels` verknüpft Werte mit Klassifikations-Tags und stellt
Funktionen zum Vergleichen und Kombinieren dieser Tags bereit. Ein Label ist ein
Laufzeitwert: `Labeled<Text>` mit `Secret` und `Labeled<Text>` mit `Public`
haben denselben Typ. Der Wrapper verhindert nicht automatisch, dass
Informationen in ein Log, eine Antwort oder eine andere Ausgabe gelangen.

## Labels und Ordnung {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { name: Text };
```

`flows_to(lo, hi)` gibt einen `Bool` gemäß dieser kanonischen Ordnung zurück:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

Die Funktion vergleicht Tags; die aufrufende Stelle entscheidet, wie das
Ergebnis verwendet wird. Beispielsweise gibt der Vergleich von `Secret` nach
`Public` `false` zurück, während der umgekehrte Vergleich `true` zurückgibt.

Ein benutzerdefiniertes Label fließt nur zu einem benutzerdefinierten Label mit
demselben Namen. Es fließt weder zu noch von irgendeinem kanonischen Label,
einschließlich `Public` und `TopSecret`. Das Modul besitzt keine API zur
Deklaration zusätzlicher Ordnungsbeziehungen. Wenn Ihre Anwendung eine andere
Ordnung benötigt, muss sie diese Richtlinie separat implementieren und
anwenden.

## Der Wrapper `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` speichert ein `label: Label` und ein `value: T`. Beide Felder sind
in seiner Deklaration privat. Die öffentliche API stellt die Factory-Funktion
`labeled` und `combine` bereit; sie bietet keine Feldzugriffsfunktionen, keine
Extraktionsmethode und keine `map`-Funktion. Externer Code sollte die
exportierten Operationen verwenden, anstatt den Record direkt zu konstruieren
oder seine Felder zu lesen.

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` hängt das übergebene Tag an, ohne zu validieren, wie der Wert
beschafft wurde. `combine` ruft `op` mit den beiden Rohwerten auf und gibt
dann das Ergebnis mit den über `join` kombinierten Tags zurück. Der Callback
gibt `T` zurück, daher ist `combine` keine allgemeine Konvertierung von
`Labeled<T>` nach `Labeled<U>`.

Der Callback ist eine gewöhnliche Funktion. Die Label-Propagierung schränkt
seine Seiteneffekte nicht ein und verhindert nicht, dass er seine Argumente
offenlegt. Prüfen Sie das Verhalten von Callbacks und Ausgabeoperationen
überall dort, wo Vertraulichkeit wichtig ist; die privaten Felder allein
etablieren noch keine Informationsflusskontrolle.

## Tags vergleichen und kombinieren {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Eingaben | `join`-Ergebnis |
|---|---|
| Zwei kanonische Labels | Das höhere Label in der kanonischen Ordnung |
| Benutzerdefinierte Labels mit demselben Namen | Dieses benutzerdefinierte Label |
| Unterschiedliche benutzerdefinierte Labels oder ein benutzerdefiniertes und ein kanonisches Label | `TopSecret` |

Für kanonische Labels berechnet `join` das Supremum (least upper bound). Der
`TopSecret`-Fallback für unvergleichbare benutzerdefinierte Labels ist lediglich
ein Rückgabewert: `flows_to` lehnt einen Fluss von einem benutzerdefinierten
Label zu `TopSecret` weiterhin ab. Betrachten Sie diesen Fallback nicht als
Beweis dafür, dass beide Eingaben unter einer benutzerdefinierten Richtlinie
zum Ergebnis fließen dürfen.

## Labels in einer Anwendung verwenden {#using-labels-in-an-application}

Verwenden Sie `Label` und `flows_to` für explizite Klassifikationsentscheidungen
dort, wo Ihre Anwendung über die relevanten Tags verfügt. Prüfen Sie das
Ergebnis vor der Operation, deren Richtlinie Sie durchsetzen möchten. Da der
Wrapper keine öffentliche Inspektions-API besitzt, stellt er über seine
öffentliche Schnittstelle keinen allgemeinen geprüften Logging- oder
Serialisierungsadapter bereit.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Halten Sie Secrets aus Logs und öffentlichen Antworten durch den
Anwendungscode heraus, der diese Ausgaben erzeugt. Das Erstellen eines
`Labeled<T>` führt nicht dazu, dass der Logger sein Tag verfolgt, und ein
gewöhnliches `Text` wird nicht zu einem statisch eingeschränkten Typ, nur weil
es diesen Wrapper durchlaufen hat.

Das Modul stellt keine `declassify(Labeled<T>)`-Operation, keine automatische
Prüfung der Label-Herabstufung und keinen Befehl
`verum analyze --label-lattice` bereit. Klassifikationsannotationen des
Compilers sind ein separater Mechanismus; ein Laufzeitfeld `Label` konfiguriert
sie nicht. Siehe [Einschränkungen von Capabilities](/de/docs/stdlib/security/capabilities),
bevor Sie sich zur Autorisierung einer Operation auf Annotationen verlassen.

## Quellcode und weiterführende Hinweise {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — Deklarationen und Implementierungen der oben genannten Funktionen.
- [Sicherheitsleitfaden](/de/docs/guides/security) — Sicherheitspraktiken für Anwendungen.
- [Regionen](/de/docs/stdlib/security/regions) — APIs für Speicherregionen und deren Einschränkungen.
