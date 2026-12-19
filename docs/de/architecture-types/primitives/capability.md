---
sidebar_position: 2
title: "Capability — erstklassige Möglichkeit"
description: "Das Capability-Primitiv: Jede architektonische Berechtigung ist ein Wert, bleibt bei der Komposition erhalten und ist orthogonal zum Kontextsystem."
slug: "/de/docs/architecture-types/primitives/capability"
locale: "de"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "9e782772b3736f23"
---

# Capability — erstklassige Möglichkeit {#capability-first-class-possibility}

Eine **Capability** ist eine erstklassige architektonische Berechtigung: ein Wert
vom Typ `Capability`, der explizit deklariert wird, über die Cog-Komposition
hinweg erhalten bleibt und zur Kompilierzeit geprüft wird. Capabilities beantworten
die Frage *„Was darf dieses Cog tun?“* — nicht *„Was darf dieses Cog
zur Laufzeit tun?“* (das ist das [Kontextsystem](../../language/context-system.md))
und nicht *„Welche Seiteneffekte trägt der Rumpf tatsächlich?“* (das ist das
[Eigenschaftssystem](../../language/type-properties.md)).

Die Orthogonalität dieser drei Achsen ist in
[Drei orthogonale Achsen](../orthogonality.md) dokumentiert. Diese Seite
konzentriert sich auf das Capability-Primitiv selbst.

## 1. Der Capability-Typ {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Neun Varianten decken die gesamte architektonische Berechtigungsoberfläche ab.
Jede Variante trägt genügend Nutzdaten, damit Auditoren zwei Capabilities
derselben Art unterscheiden können — `Read(File("./config"))` unterscheidet sich
von `Read(File("./users"))`.

Die unterstützenden Variantentypen beschreiben die *Ziele* jeder
Capability:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (Bibliotheksname, Symbol)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);          // Unix-Zeit-Frist

public type ExpirationPolicy is
    | AtUnixTime(Int)
    | AfterDuration(Int)       // Sekunden
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

Die 12 `NetProtocol`-Varianten decken die kanonische Menge an
Wire-Protokollen ab, die ATS-V auf der Architekturebene verfolgt. Die HTTP-Familie
unterscheidet `Http` (HTTP/1.1) von `Http2` und `Http3`, weil sich die
Audit-Protokollprüfungen gegenüber der deployten Konfiguration unterscheiden —
`Http2` trägt die Rapid-Reset-Fläche (CVE-2023-44487), `Http3` führt
QUIC-Transportaspekte ein, und `Http` (1.1) hat sein eigenes historisches
CVE-Band. Die Varianten `WebSocket` / `Mqtt` / `Amqp` decken bidirektionale
Message-Queue-Protokolle ab, bei denen die Richtungssemantik `Bidirectional` ist.

## 2. Die beiden Slots — `exposes` vs. `requires` {#2-the-two-slots-exposes-vs-requires}

Die `Shape` eines Cogs trägt zwei unabhängig verfasste Einschränkungen:

- **`requires`** begrenzt die Capabilities, die die Komponente benötigt. Der Compiler
  vergleicht die inferierte Rumpf-Nutzung mit dieser Einschränkung. Eine erkannte
  Nutzung außerhalb einer expliziten Anforderung ist eine `AP-001 CapabilityEscalation`.
- **`exposes`** beschreibt Capabilities, die anderen Komponenten für die
  Komposition angeboten werden. Es gewährt dem Rumpf keine zusätzlichen Berechtigungen,
  und die Inferenz der Rumpf-Nutzung allein verifiziert diese angebotene Oberfläche nicht.

Ein ausgelassenes Feld erlegt dieser Oberfläche keine Einschränkung auf. Eine
explizite leere Liste schränkt sie darauf ein, leer zu sein. Metadaten wie
`foundation` oder `lifecycle` implizieren kein `requires: []`. Capability-Deklarationen
installieren keine Laufzeit-Kontext-Provider; das ist die Aufgabe von `provide` und
`using` im [Kontextsystem](../../language/context-system.md).

## 3. Capability-Erhaltung über die Komposition hinweg {#3-capability-conservation-across-composition}

Die strukturelle Kompositionsprüfung vergleicht die Anforderungen eines Konsumenten
mit den exponierten Capabilities eines Providers. Dies prüft die übergebenen
architektonischen Werte; es beweist für sich genommen nicht, dass die Implementierung
diese Capabilities liefert, dass ein Laufzeit-Provider installiert ist oder dass das
Ersetzen einer Komponente Verhalten und Ressourcenbesitz bewahrt.

Die Capability-Inferenz des Compilers propagiert Fakten separat durch aufgelöste
Aufrufe. Eine Hilfsfunktion privat zu machen entfernt ihre benötigten Capabilities
nicht. Nicht aufgelöste Aufrufe und offene Zeilen (open rows) bleiben in der Abfrage
sichtbar, und ihr Fehlen kann nicht aus einem unvollständigen Graphen geschlossen werden.
Eine fundierte Behauptung zur Implementierungskorrespondenz benötigt zudem Evidenz
für den ausgewählten Code, die Konfiguration und den Boundary-Vertrag.

## 4. Ergonomische Konstruktoren {#4-ergonomic-constructors}

Die meisten Produktions-Cogs stellen ihre `exposes`- / `requires`-Listen
von Hand zusammen, und wiederholt `Capability.Network(NetProtocol.Http2,
NetDirection.Inbound)` zu schreiben ist ausführlich genug, um die Absicht zu
verschleiern. Die Standardbibliothek liefert einen Satz **ergonomischer
Builder-Funktionen** in
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr),
die die kanonischen Capability-Werte direkt erzeugen. Dies ist syntaktischer
Zucker — die obigen kanonischen Varianten-Konstruktoren bleiben für die
programmatische Konstruktion und das Pattern-Matching verfügbar.

### 4.1 Netzwerk-Capability-Builder {#4-1-network-capability-builders}

| Builder | Äquivalente kanonische Form | Verwendung |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | Eingehendes HTTP/1.1 (Legacy-Clients) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | Eingehendes HTTP/2 (Browser + moderne CLI) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | Eingehendes HTTP/3 (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | Ausgehendes HTTP (beliebige Version, abstrakt) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | gRPC-Server |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | WebSocket-Server |

### 4.2 Persistenz-Capability-Builder {#4-2-persistence-capability-builders}

| Builder | Äquivalente kanonische Form | Verwendung |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL-Verbindung (z. B. `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | Dateisystem- / Object-Store-URI (z. B. `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Kafka- / NATS- / Redis-Streams-Topic |

### 4.3 Spawn-Capability-Builder {#4-3-spawn-capability-builders}

| Builder | Äquivalente kanonische Form | Verwendung |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Strukturiertes Nebenläufigkeits-Spawn (der kanonische Standard) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Langlebiger Daemon mit betreiberkontrolliertem Herunterfahren |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Worker mit expliziter Frist |

### 4.4 Zeitgebundene Capability-Builder {#4-4-time-bound-capability-builders}

| Builder | Äquivalente kanonische Form | Verwendung |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Capability, die nach einer typisierten Dauer abläuft (Sitzungen, signierte URL-Leases) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Die zugrundeliegende `ExpirationPolicy`-Form zur direkten Verwendung mit `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Die zugrundeliegende `ExpirationPolicy`-Form für absolute Fristen |

### 4.5 Vergleich: idiomatisch vs. kanonisch {#4-5-idiomatic-vs-canonical-comparison}

Eine Registry-Handler-Deklaration unter Verwendung **kanonischer**
Varianten-Konstruktoren:

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Dieselbe Deklaration unter Verwendung **ergonomischer Builder** (idiomatisch):

```verum
@arch_module(
    exposes: [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres".to_text()),
        capability_persist_disk("s3://verum-registry-prod/".to_text()),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ],
)
module verum_registry.root;
```

Zwei äquivalente Oberflächen, dieselbe kompilierte `Shape`. Das Audit-Gate,
der Kernel-Parser und die Pin-Tests unterscheiden die beiden Formen nicht —
beide werden auf dieselben `Capability`-Variantenwerte abgesenkt. Autoren von
Cogs sind angehalten, die ergonomischen Builder für die häufigen Fälle (HTTP,
Datenbank, Spawn, Zeitbindung) zu nutzen und die kanonischen Varianten-Konstruktoren
für ungewöhnliche Protokoll-/Richtungskombinationen oder programmatische Erzeugung
vorzubehalten.

### 4.6 Wann kanonische Varianten direkt zu verwenden sind {#4-6-when-to-use-canonical-variants-directly}

Die ergonomischen Builder decken die häufigen Fälle ab. Drei Situationen
erfordern die kanonische Form:

1. **Pattern-Matching**: Ein Audit-Bundle-Konsument, der `exposes`-Zweige
   durchläuft, muss mittels `match` gegen `Capability.Read(...)` /
   `Capability.Network(...)` usw. prüfen — hier sind keine Builder beteiligt.
2. **Programmatische Konstruktion**: Code, der Capabilities zur Laufzeit
   synthetisiert (Test-Fixtures, Audit-Bundle-Replay), bevorzugt der Klarheit
   halber oft den expliziten Konstruktor.
3. **Ungewöhnliche Shapes**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` besitzt keinen Builder — Message-Queue-Protokolle
   sind selten genug, dass die kanonische Form der einzige Pfad ist.

Die Pin-Disziplin ([cross-side-pin](../cross-side-pin.md)) verifiziert, dass
jeder Builder mit einer stabilen Signatur existiert und die dokumentierte
kanonische Form zurückgibt. Das Hinzufügen eines neuen Builders erfordert die
gleichschrittige Aktualisierung des Pins.

## 5. Capability-Inferenz aus Mounts {#5-capability-inference-from-mounts}

Verums Compiler kann erforderliche Capabilities aus dem Import-Graphen
*inferieren*. Ein Cog, das `core.io.fs` einbindet (`mount`), nimmt automatisch
`Capability.Read(ResourceTag.File("**"))` als Anforderung auf, weil die
exponierten Capabilities von `core.io.fs` in jeden fließen, der es
importiert.

Die Inferenz ist konservativ — die inferierten Capabilities werden zur
effektiven `requires`-Liste des Cogs hinzugefügt, aber die *deklarierten*
`requires` und `exposes` des Cogs bleiben maßgeblich. Wenn die inferierten
Anforderungen das übersteigen, was das Cog deklariert, gibt die
Inferenz-Engine einen Hinweis aus:

```text
hint[ATS-V-INFER-CAP-001]: cog `app.avatar_store` mounts
  `core.io.fs` which exposes `Read(File("**"))`. Consider
  declaring this in `requires` to make the dependency
  explicit.
```

Der Hinweis ist informativ; Sie können ihn unterdrücken, indem Sie
entweder (a) die Capability explizit auflisten oder (b) den Mount in ein
privates Unter-Cog einschließen, dessen Shape die Capability kapselt.

## 6. Das Feld `consumes` {#6-the-consumes-field}

Unmittelbar neben `exposes` und `requires` steht das Feld `Shape.consumes`:

```verum
public consumes: List<Text>,    // Ressourcen-Tags, die VERBRAUCHT werden
```

Während `requires` Capabilities aufführt, welche die Laufzeit bereitstellen
muss — typischerweise *erneuerbare* (ein Logger bleibt über Aufrufe hinweg
bestehen) — führt `consumes` Capabilities auf, die *verbraucht* werden.
Ein Cog, das `"randomness/4 bytes"` konsumiert, tätigt eine einmalige
Entnahme aus dem Entropie-Pool der Laufzeit; das architektonische Typsystem
verfolgt diese Entnahme, sodass ein Auditor das gesamte Zufallsbudget des
Programms durch Ablaufen des Import-Graphen berechnen kann.

`consumes`-Strings sind für zukünftige Erweiterbarkeit frei wählbar. Das
kanonische Vokabular lautet:

| Tag | Bedeutung |
|-----|-----------|
| `"randomness/N"` | N Bytes kryptografischer Zufälligkeit |
| `"clock/monotonic"` | ein Lesezugriff auf die monotone Uhr |
| `"deadline/N seconds"` | N Sekunden aus dem Fristbudget des Eltern-Tasks |
| `"file_descriptor/N"` | N Dateideskriptor-Allokationen |
| `"network_socket/N"` | N Netzwerk-Sockets |

## 7. Capability — Eigenschaft — Kontext: die Orthogonalität {#7-capability-property-context-the-orthogonality}

Ein verbreitetes Missverständnis: „Capability ist dasselbe wie ein
Seiteneffekt, nur architektonisch aufgeschrieben.“ Das stimmt nicht. Die
drei Konzepte sind *orthogonal* und erfüllen unterschiedliche Rollen.

| Achse | Wo sie lebt | Wann sie geprüft wird | Kosten |
|-------|-------------|-----------------------|--------|
| **Capability** | `@arch_module(exposes: [...])` | Kompilierzeit (Architektur) | 0 ns |
| **Eigenschaft (Property)** | `fn f(...) -> T {...}` trägt `PropertySet` (Pure / IO / Async / Fallible / Mutates) | Kompilierzeit (Funktionstyp) | 0 ns |
| **Kontext (Context)** | `using [Database, Logger]`-Klausel an `fn` | Kompilierzeit (DI-Signatur), Laufzeit (Lookup) | ~5–30 ns Lookup |

Eine Funktion kann gleichzeitig:

- Architektonisch `Capability.Network(Grpc, Outbound)` *exponieren*
  (das Cog hat das Recht, ausgehende gRPC-Aufrufe zu tätigen).
- Die Eigenschaft `{Async, Fallible, IO}` tragen (ihr Rumpf führt
  tatsächlich asynchrone I/O aus, die fehlschlagen kann).
- Den Kontext `using [Logger, MetricsSink]` erfordern (die Laufzeit
  muss diese Provider bereitstellen).

Jede der drei Achsen deckt einen anderen Aspekt ab:

- Eine Funktion, deren Rumpf Netzwerk-I/O *ausführt*, deren Cog aber KEIN
  `Network` exponiert, ist eine `AP-001 CapabilityEscalation`.
- Eine Funktion mit `{Pure}`, deren Rumpf tatsächlich I/O ausführt, ist
  ein Eigenschafts-Typfehler (abgefangen vom Wert-Typprüfer, nicht von
  ATS-V).
- Eine Funktion `using [Logger]`, deren Aufrufort keinen Logger mittels
  `provide` bereitstellt, ist ein Kontextauflösungsfehler (abgefangen
  vom Kontextsystem, nicht von ATS-V).

Für die vollständige Diskussion siehe [Drei orthogonale Achsen](../orthogonality.md).

## 8. Substrukturelle Quantität {#8-substructural-quantity}

Die „Linearität“ einer Capability — darf sie einmal, mehrfach oder niemals
dupliziert verwendet werden? — wird *nicht* innerhalb der `Capability`-Variante
ausgedrückt. Verum trägt bereits eine Disziplin substruktureller Logik
auf Bindungen über `@quantity(0|1|omega)`:

| Quantität | Bedeutung |
|-----------|-----------|
| `0` | Bindung darf unbenutzt bleiben (relevante Logik) |
| `1` | Bindung muss genau einmal verwendet werden (linear) |
| `omega` | Bindung darf frei verwendet werden (uneingeschränkt) |

Eine Capability-*Bindung* (der Wert, der die Capability zur Laufzeit hält)
erbt die Quantitätsdisziplin der umgebenden Bindungsform. Eine lineare
Capability — eine, die genau einmal ausgeübt werden darf — wird unter
`@quantity(1)` gebunden. Der Capability-*Typ* selbst bleibt unverändert.

Diese Zerlegung hält `Capability` klein (neun Varianten) und delegiert
Linearität an die bestehende substrukturelle Oberfläche. ATS-V führt
keinerlei neue Quantitätsmaschinerie ein.

## 9. Capability und das Kontextsystem — die Brücke zwischen beiden {#9-capability-and-the-context-system-bridging-the-two}

Das Kontextsystem (`using [Database, Logger]`) ist Verums Laufzeit-DI-Mechanismus;
das Capability-Primitiv ist Verums Architekturmechanismus zur Kompilierzeit.
Sie arbeiten über eine einseitige Übersetzungsregel zusammen:

```text
context  →  capability    : every context entry implies a Read(<resource>) capability
capability ↛ context       : a capability does NOT imply a context (over-declaration is fine)
```

Eine als `using [Database, Logger]` deklarierte Funktion muss in ihrem
umschließenden Cog mindestens aufführen:

- `Capability.Read(ResourceTag.Database(name))` für die Database
- `Capability.Read(ResourceTag.Logger)` für den Logger

Wenn in der `exposes`-Liste des Cogs eine dieser Angaben fehlt, gibt der
Typprüfer eine `CapabilityEscalation`-Diagnose *am Aufrufort, der den Kontext
verwendet*, aus — nicht nur an der Cog-Deklaration. Dadurch wird sichergestellt,
dass die Diagnose den fehlerhaften Code präzise lokalisiert.

## 10. Benutzerdefinierte Capabilities {#10-custom-capabilities}

Codebasen, die Capability-Tags über die kanonische Menge hinaus benötigen,
verwenden `Capability.CustomCapability(Text)`. Der Text ist frei wählbar und
nimmt genau wie die kanonischen Varianten an der Capability-Erhaltung teil.
Konvention: Stellen Sie benutzerdefinierten Tags den Namensraum des Cogs
voran, z. B. `"my_app/admin_console"`.

Benutzerdefinierte Capabilities sind insofern zweitrangig, als die
Audit-Gates nicht wissen, wie sie zu interpretieren sind. Eine
benutzerdefinierte Capability erscheint wörtlich in den Berichten von
`verum audit --arch-discharges`; Auditoren sind selbst dafür verantwortlich,
ihre Bedeutung zu verstehen.

## 11. Ausgearbeitetes Beispiel — Capability-Fluss {#11-worked-example-capability-flow}

Betrachten wir einen Drei-Cog-Stack:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP boundary)         (Avatar logic)            (S3 wire calls)
```

Die architektonischen Shapes:

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // HINWEIS: exponiert KEIN Network — kapselt s3_client
)
module app.avatar_store;

@arch_module(
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Was der Typprüfer bestätigt:

1. `storage.s3_client` exponiert ausgehendes TCP. ✓
2. `app.avatar_store` importiert `s3_client`, das transitiv ausgehendes TCP
   beiträgt — aber `avatar_store` exponiert *kein* ausgehendes Network. Der
   Rumpf muss die Netzwerkaufrufe daher hinter Funktionen *kapseln*, deren
   Oberfläche ausschließlich mit `Avatar`-Werten arbeitet. Der Compiler
   durchläuft den Cog-Rumpf; falls eine öffentliche Funktion einen Netzwerktyp
   (`TcpStream`, `GrpcChannel` usw.) zurückgibt oder entgegennimmt, löst
   `AP-001 CapabilityEscalation` aus.
3. `app.web_handler` exponiert eingehendes HTTP und komponiert mit
   `avatar_store`. Die öffentliche Oberfläche von `web_handler` ist HTTP; er
   *sieht* die zugrundeliegenden S3-Aufrufe nicht. ✓

Die Komposition ist auf der Architekturebene wohltypisiert. Ein Auditor liest
die drei Shapes und erkennt die architektonische Absicht, ohne auch nur einen
einzigen Funktionsrumpf lesen zu müssen.

## 12. Capability und Sicherheitsgrenzen {#12-capability-and-security-boundaries}

ATS-V-Capabilities sind eine *architektonische* Disziplin, keine Sandbox.
Sie sagen Auditoren, *was das Programm tun darf*; sie hindern für sich
allein kein bösartiges Cog daran, die Syscall-Schicht zu erreichen. Für
Laufzeit-Sandboxing siehe [security/regions](../../stdlib/security/regions.md)
und [security/labels](../../stdlib/security/labels.md), die eine
Laufzeit-Label-Flusskontrolle unter demselben Capability-Vokabular
implementieren.

Architektonische Capabilities und Laufzeit-Regionen arbeiten zusammen: Ein
Cog, das `Capability.Network(Tcp, Outbound)` deklariert und innerhalb einer
Region läuft, die Netzwerkzugriff zur Laufzeit entzieht, ist architektonisch
wohltypisiert, *wird* aber bei der Laufzeitprüfung anschlagen. Die beiden
Schichten sind unabhängige Qualitäts-Gates.

## 13. Querverweise {#13-cross-references}

- [Drei orthogonale Achsen](../orthogonality.md) — Capability /
  Eigenschaft / Kontext.
- [Boundary](./boundary.md) — was die Cog-Grenze überquert.
- [Shape](./shape.md) — der aggregierende Träger.
- [Anti-Pattern AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Anti-Pattern AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Kontextsystem](../../language/context-system.md) — der Laufzeit-DI-Mechanismus,
  der Capabilities als Provider bereitstellt.
- [Type-Properties](../../language/type-properties.md) — das System der
  Berechnungseigenschaften auf Funktionsebene.
- [Sicherheits-Capabilities](../../stdlib/security/capabilities.md) — die
  Durchsetzung des Label-Flusses zur Laufzeit.
