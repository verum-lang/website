---
sidebar_position: 27
title: storage
description: "Abstraktes Object-Store-Subsystem — ObjectStore-Protokoll + konkrete Adapter (derzeit S3-kompatibel; künftig GCS / Azure Blob / lokales Dateisystem)."
status: regression-only
locale: "de"
canonicalId: "stdlib/storage"
canonicalSha256: "fa6f7ba4655c41ed"
slug: "/de/docs/stdlib/storage"
---

# `core.storage` — Abstraktes Object-Storage-Subsystem {#core-storage-abstract-object-storage-subsystem}

`core.storage` stellt eine backend-agnostische Object-Store-Schnittstelle bereit
(get / put / head / delete / list / presign im S3-Stil). Konsumenten
programmieren gegen das `ObjectStore`-Protokoll und wählen zur
Konstruktionszeit einen konkreten Adapter.

Es folgt derselben Kompositionsdisziplin wie `core.cache` und `core.search`:
Protokollbezogene Belange (Objektmetadaten, Fehler, Optionen) liegen in
`types.vr`; Adapter delegieren an Engine-spezifischen Code (`core.storage.s3`
für jedes S3-kompatible Backend: AWS S3, MinIO, Cloudflare R2,
Wasabi, Backblaze B2; künftige Adapter für GCS, Azure Blob,
lokales Dateisystem).

## Aufbau {#layout}

| Datei | Inhalt |
|---|---|
| `mod.vr` | Re-Exporte |
| `types.vr` | `ObjectStore`-Protokoll + Metadaten-/Fehler-/Optionsmodell |
| `s3/` | S3-kompatibler Adapter (AWS SigV4, MinIO, R2, Wasabi, B2) |

## Objektmetadaten und Anfrageoptionen {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
liefert `Result<ObjectMetadata, StorageError>`. Ein Backend liefert eine
Byteanzahl von null oder größer sowie einen `Rfc3339Time`-Änderungszeitpunkt.
Aufrufer lesen diese über `content_length()` und `last_modified()`. Die übrigen
Zugriffsmethoden sind `key()`, `content_type()`, `etag()` und
`user_metadata()`. Behandeln Sie den ETag als opaken, vom Backend gelieferten Wert.

Das S3-Listing liest Größe und Änderungszeitpunkt vom Dienst. PUT, GET und
HEAD melden derzeit die Client-Uhrzeit als Änderungszeitpunkt. Ein
Bereichs-GET (Ranged GET) meldet die Byteanzahl des Antwortrumpfs. HEAD meldet
null, wenn der Dienst `Content-Length` weglässt.

`UserMetadata` speichert Textwerte unter ASCII-Groß-/Kleinschreibung-unabhängigen
Namen. `insert("Owner", "first")` und `insert("OWNER", "second")` adressieren
denselben Eintrag. Verwenden Sie `get(&name)` zum Nachschlagen oder `as_map()`
für schreibgeschützte Iteration. Der S3-Adapter fügt beim Upload das Präfix
`x-amz-meta-` hinzu.

| Anfrage | Konstruktion und Einschränkungen |
|---|---|
| PUT | `put_options_default()` wählt `application/octet-stream`. Setzen Sie `content_type`, `user_metadata`, `if_none_match` für reine Neuanlagen oder `if_match_etag` für bedingtes Überschreiben. |
| GET | `get_options_default()` fordert das gesamte Objekt an. `with_range(start, end_inclusive)` akzeptiert `0 <= start <= end_inclusive` und liefert ein `Result`. Lesen Sie den Bereich mit `byte_range()` und setzen Sie `if_none_match` für eine ETag-Bedingung. |
| LIST | `ListOptions.new(max_keys)` akzeptiert 1 bis 1000. Die optionalen Felder sind `prefix`, `delimiter` und `continuation_token`. `max_keys()` liest das Limit wieder aus. |
| Presign | `PresignOptions.new(method, expires_seconds)` akzeptiert 1 bis 604800 Sekunden. Die Methoden sind `Get`, `Put`, `Head` und `Delete`. `presign_options_get(seconds)` liefert dasselbe geprüfte Ergebnis für GET. Query-Überschreibungen gehören in `extra_query`. |

`ListPage.objects` enthält Objektmetadaten und `ListPage.common_prefixes`
enthält die durch ein Trennzeichen ausgewählten Gruppen. Übergeben Sie das
opake `next_token` beim nächsten Aufruf erneut. `None` beendet die Auflistung.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Speicherfehler {#storage-errors}

`StorageError.InvalidOptions` trägt den Grund, aus dem ein ungültiger Bereich,
eine ungültige Seitengröße oder eine ungültige Ablaufzeit abgelehnt wurde. Eine
negative Objektlänge eines Adapters erzeugt `StorageError.Backend`. Die übrigen
Fälle sind `NotFound`, `AccessDenied`, `Network`, `InvalidKey`,
`TooLarge { size, limit }`, `Conflict` und
`ChecksumMismatch { expected, computed }`. S3 bildet HTTP 409 und 412 bei einem
bedingten PUT auf `Conflict` ab.

## `ObjectStore`-Protokoll {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(&self, key: &Text, data: &List<Byte>, options: &PutOptions)
        -> Result<ObjectMetadata, StorageError>;
    async fn get(&self, key: &Text, options: &GetOptions)
        -> Result<(ObjectMetadata, List<Byte>), StorageError>;
    async fn head(&self, key: &Text)
        -> Result<ObjectMetadata, StorageError>;
    async fn delete(&self, key: &Text)
        -> Result<(), StorageError>;
    async fn list(&self, options: &ListOptions)
        -> Result<ListPage, StorageError>;
    fn presign(&self, key: &Text, options: &PresignOptions)
        -> Result<Text, StorageError>;
    async fn head_bucket(&self)
        -> Result<(), StorageError>;
};
```

`put` puffert eine `List<Byte>` in einer einzigen Anfrage. `delete` ist auf S3
idempotent. `head_bucket` sendet eine Bereitschaftsanfrage auf Bucket-Ebene.
`presign` berechnet eine zeitlich begrenzte URL lokal mittels SHA-256 und
HMAC-SHA-256.

Erstellen Sie einen S3-Client mit `s3_config(endpoint, region, bucket, credentials)`
und `s3_client(config, http)`. Standardmäßig wird der Bucket in den Hostnamen
gesetzt. Verwenden Sie `config.with_path_style(true)`, um den Bucket für ein
Gateway in den Pfad zu setzen. Objektschlüssel sind Rohtext. Der Client kodiert
ihre UTF-8-Bytes, bewahrt Schrägstriche und verwendet den resultierenden Pfad
samt Authority sowohl für die URL als auch für deren Signatur. Ein literales
Prozentzeichen in einem Schlüssel wird als `%25` kodiert. Transporteinstellungen
gehören zum übergebenen `HttpClient`.

Für benutzerdefinierte Anfragen liefert `core.storage.s3.signing.sign_request`
`SignedHeaders`. Verwenden Sie `as_map()` zur Inspektion oder
`apply_to(&mut headers)` zum Anhängen. Übergeben Sie einen kleingeschriebenen
`host`-Header und einen UTC-Zeitstempel im Format `YYYYMMDDTHHMMSSZ`.
`AwsCredentials.new(id, secret)` konstruiert die Zugangsdaten.
`with_session_token(token)` fügt den Signier-Eingaben ein STS-Token hinzu.
Header- und Query-Signaturen sind gegen die veröffentlichten S3-Beispiele geprüft:
[Header-Beispiel](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
und [Query-Beispiel](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Status {#status}

| Datei | Status | Hinweise |
|---|---|---|
| `types.vr` | **regression-only** | Öffentliche Konstruktion, Metadaten-Lookup, Paginierung und ungültige Eingaben geprüft. |
| `s3/signing.vr` | **regression-only** | Header- und vorab signierte GET-Vektoren, ein sitzungssigniertes binäres PUT sowie ungültige Signier-Eingaben. |

## Adaptervertrag für neue Backends {#adapter-contract-for-new-backends}

1. Fügen Sie `core/storage/<backend>/` mit `mod.vr` hinzu.
2. Implementieren Sie `ObjectStore` für `<Backend>Adapter`.
3. Bilden Sie Backend-native Fehler auf `StorageError`-Varianten ab. Verwenden
   Sie `StorageError.Backend(msg)` für nicht abbildbare Fälle — verschlucken Sie
   Fehler niemals stillschweigend.
4. Stellen Sie fortsetzungsbasierte Paginierung über `ListPage.next_token` bereit;
   ein vollständiger Backend-List-Aufruf pro `list()`-Aufruf. Puffern Sie
   NIEMALS die gesamte Schlüsselmenge serverseitig.
5. Fügen Sie einen Regressionstest unter `core-tests/storage/<backend>/` hinzu,
   der die gesamte Protokolloberfläche gegen einen Backend-Stub testet, der
   sowohl erfolgreiche Antworten als auch Dienstfehler zurückgibt.
