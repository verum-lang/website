---
sidebar_position: 12
title: "labels — Laufzeit-Klassifikations-Tags"
description: "Label-Werte, explizite Flussvergleiche und die Labeled-Wrapper-API."
status: partial
status_detail: "Ring 5 (domain). core-tests/security/labels besteht im Interpreter und deckt Label-Varianten, Labeled-Konstruktion, flows_to-Ordnung und join ab; die native AOT-Parität wird separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/de/docs/stdlib/security/labels"
---

# `core.security.labels` — Laufzeit-Klassifikations-Tags {#core-security-labels-runtime-classification-tags}

**Ring 5 (`domain`) — Laufzeit-Tags zur Informationsfluss-Klassifikation**

`core.security.labels` verknüpft Werte mit Klassifikations-Tags und stellt
Funktionen zum Vergleichen und Kombinieren dieser Tags bereit. Ein Label ist ein
Laufzeitwert: `Labeled<Text>` mit `Secret` und `Labeled<Text>` mit `Public`
haben denselben Typ. Der Wrapper verhindert nicht automatisch, dass
Informationen in ein Log, eine Antwort oder eine andere Ausgabe gelangen.

## Schnellstart {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### API-Übersicht {#api-summary}

| Symbol | Signatur | Rolle |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Laufzeit-Klassifikationstag anhängen (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Kanonische Ordnung (`Public <= Internal <= Secret <= TopSecret`) oder identisches `Custom { name }` prüfen |
| `join` | `fn(a: Label, b: Label) -> Label` | Kleinste obere Schranke für kanonische Labels (unvergleichbare benutzerdefinierte Labels fallen auf `TopSecret` zurück) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | `op` auf Nutzdaten anwenden und das Ergebnis mit `join(a.label, b.label)` taggen |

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
    | Custom { public name: Text };
```

`Label` implementiert `PartialEq`, `Eq`, `Clone`, `Display` und `Debug`.
`flows_to(lo, hi)` gibt ein `Bool` gemäß dieser kanonischen Ordnung zurück:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

Die Funktion vergleicht Tags; der Aufrufer entscheidet, wie das Ergebnis genutzt
wird. So gibt etwa der Vergleich von `Secret` nach `Public` `false` zurück,
während der umgekehrte Vergleich `true` ergibt.

Ein benutzerdefiniertes Label (`Custom`) fließt nur zu einem
benutzerdefinierten Label mit demselben Namen. Es fließt weder zu noch von
einem kanonischen Label, einschließlich `Public` und `TopSecret`. Das Modul hat
keine API zum Deklarieren zusätzlicher Ordnungsbeziehungen. Wenn Ihre Anwendung
eine andere Ordnung benötigt, muss sie diese Richtlinie separat implementieren
und anwenden.

## Der Wrapper `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` legt zwei öffentliche Felder frei: `public label: Label` und
`public value: T` (und `Label.Custom` legt `public name: Text` frei).
Verwenden Sie die Factory `labeled`, um getaggte Werte zu konstruieren, und
`combine`, um Labels über binäre Operationen hinweg zu propagieren; externer
Code kann `x.label` und `x.value` direkt prüfen, wo dies angebracht ist:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` heftet das übergebene Tag an, ohne zu prüfen, wie der Wert gewonnen
wurde. `combine` ruft `op` mit den beiden Rohwerten auf und gibt das Ergebnis
mit den durch `join` kombinierten Tags zurück. Der Callback gibt `T` zurück,
daher ist `combine` keine allgemeine Konvertierung von `Labeled<T>` nach
`Labeled<U>`.

Der Callback ist eine gewöhnliche Funktion. Die Label-Propagierung schränkt
weder seine Nebeneffekte ein noch verhindert sie, dass er seine Argumente
offenlegt. Prüfen Sie Callback-Verhalten und Ausgabeoperationen überall dort, wo
Vertraulichkeit zählt; Laufzeit-Labels tragen explizite Klassifikations-Metadaten
statt einer Informationsfluss-Abschottung zur Kompilierzeit.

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

Für kanonische Labels berechnet `join` das Supremum (kleinste obere Schranke).
Der Fallback `TopSecret` für unvergleichbare benutzerdefinierte Labels ist nur
ein Rückgabewert: `flows_to` weist einen Fluss von einem benutzerdefinierten
Label nach `TopSecret` weiterhin ab. Betrachten Sie diesen Fallback nicht als
Beweis dafür, dass beide Eingaben unter einer benutzerdefinierten Richtlinie in
das Ergebnis fließen dürfen.

## Labels in einer Anwendung verwenden {#using-labels-in-an-application}

Verwenden Sie `Label` und `flows_to` für explizite Klassifikationsentscheidungen
dort, wo Ihre Anwendung über die relevanten Tags verfügt. Prüfen Sie das
Ergebnis vor der Operation, deren Richtlinie Sie durchsetzen möchten; das Modul
liefert keine eingebauten geprüften Logging- oder Serialisierungsadapter mit,
sodass die Durchsetzung der Richtlinie explizit an der Aufrufstelle verbleibt.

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

Halten Sie Geheimnisse über den Anwendungscode, der diese Ausgaben erzeugt, aus
Logs und öffentlichen Antworten heraus. Das Erzeugen eines `Labeled<T>` führt
nicht dazu, dass der Logger dessen Tag verfolgt, und ein gewöhnlicher `Text`
wird durch das Durchlaufen dieses Wrappers nicht zu einem statisch
eingeschränkten Typ.

Das Modul stellt keine `declassify(Labeled<T>)`-Operation, kein automatisches
Label-Downgrade-Audit und keinen `verum analyze --label-lattice`-Befehl
bereit. Klassifikationsannotationen des Compilers sind ein separater
Mechanismus; ein Laufzeit-`Label`-Feld konfiguriert sie nicht. Siehe
[Capability-Einschränkungen](/de/docs/stdlib/security/capabilities), bevor Sie
sich zur Autorisierung einer Operation auf Annotationen verlassen.

## Quelle und weiterführende Hinweise {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — Deklarationen und Implementierungen der obigen Funktionen.
- [Sicherheitsleitfaden](/de/docs/guides/security) — Sicherheitspraktiken für Anwendungen.
- [Regionen](/de/docs/stdlib/security/regions) — Speicherregions-APIs und Einschränkungen.
