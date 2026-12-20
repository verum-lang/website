---
sidebar_position: 1
title: net
description: TCP, UDP, HTTP, TLS et DNS via les interfaces réseau et d’exécution système de Verum.
status: partial
locale: "fr"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/fr/docs/stdlib/net"
---

# `core.net` — réseau {#core-net-networking}

Les API réseau utilisent l’interface système de Verum. Les gestionnaires de
l’interpréteur hôte peuvent utiliser `std::net` de Rust et la libc ; le code
réseau AOT généré doit respecter la frontière stricte sans libc de la cible.
Les deux chemins doivent implémenter la même sémantique d’API. Voir les
[exigences de dépendance hôte et AOT](/fr/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse` analyse une URL en ses composants. La méthode `host()`
renvoie l’hôte issu de son autorité. Pour une URL telle que
`https://user@example.org:443/path`, l’hôte renvoyé est `example.org`. Une URL
sans autorité renvoie `None`. Importez `Url` depuis `core.net` pour le type
d’URL général et `HttpUrl` pour le type d’URL du client HTTP.

L’URL analysée expose également son schéma en minuscules via `scheme()` et son
port numérique explicite via `port()`. Le port vaut `None` lorsque l’URL
l’omet.

Un transport HTTP implémentant `core.net.http.HttpClient` peut consommer la
requête avec `request.into_parts()`. Le tuple contient la méthode, l’URL, la
version HTTP, les en-têtes et un corps possédé optionnel. `None` et un corps
vide explicitement fourni restent distincts.

Cloner un `core.net.http.Cookie` préserve sa politique optionnelle `SameSite`.
Un cookie sans politique omet l’attribut dans `to_set_cookie_header()`. Un
`SameSite.None` explicite produit `SameSite=None`. `SameSite.Lax` et
`SameSite.Strict` conservent les valeurs d’en-tête correspondantes.

## Enregistrements DNS {#dns-records}

`core.net.dns.DnsRecord.record_type()` renvoie un `Text` possédé contenant le
mnémonique de l’enregistrement, tel que `A`, `AAAA` ou `MX`. L’étiquette reste
disponible après que l’enregistrement sort de la portée.

## Délai d’attente de connexion TCP {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` accepte un point
de terminaison `ToSocketAddrs` et un délai positif en millisecondes. Les
tentatives de connexion candidates partagent un unique budget monotone. La
résolution synchrone de nom consomme également ce budget et peut revenir après
l’échéance. Un appel réussi renvoie un flux bloquant prenant en charge les
protocoles standard `Read` et `Write`.

Un `SocketAddr` conserve son adresse IP, ses informations de flux IPv6 et sa
portée d’interface lorsque vous appelez `with_port(port)`. Les ports vont de 0
à 65535. Utilisez `address.with_port(0)` pour demander un port disponible lors
de la liaison d’un nouveau socket.

## Délais d’attente de socket et classe de trafic {#socket-timeouts-and-traffic-class}

Sur les flux TCP et les sockets UDP, `set_read_timeout` et `set_write_timeout`
affectent une direction à la fois. Passez `Maybe.None` pour effacer ce délai.
Sous Windows, le délai doit tenir dans un entier non signé sur 32 bits en
millisecondes.

Pour UDP, `set_ip_tos` et `set_ipv6_tclass` demandent une classe de trafic
sortante. Les appels correspondants `set_ip_recvtos` et `set_ipv6_recvtclass`
demandent des données auxiliaires pour les datagrammes entrants. Vérifiez
chaque résultat. Un fournisseur de sockets peut refuser une option. Une
demande réussie ne permet pas à elle seule d’établir la classe de trafic reçue
par un pair.

## Propriété des sockets {#socket-ownership}

Un `TcpStream` ou un `UdpSocket` possède son descripteur de socket. Sous Linux
et macOS, `try_clone()` renvoie un second descripteur vers le même point de
terminaison. Chaque descripteur se ferme indépendamment, de sorte que le
duplicata peut émettre et recevoir après que l’original sort de la portée.
Sous Windows, les deux méthodes renvoient une erreur d’E/S de type
`Unsupported`.

`TcpListener` et `UnixListener` sont affines. Déplacer un écouteur en
transfère la propriété. Laisser tomber le propriétaire ferme son descripteur.
La valeur renvoyée par `as_raw_fd()` est empruntée. Dupliquez-la avant de
donner à un autre propriétaire un descripteur fermable indépendamment.

## Écouteurs hérités {#inherited-listeners}

Sous Linux et macOS, appelez `core.net.shutdown.listen_fds()` au démarrage,
avant de réutiliser des descripteurs ou de lancer des fils d’exécution. Il
vérifie `LISTEN_PID` par rapport au processus courant et lit un entier décimal
positif `LISTEN_FDS`. Si le superviseur fournit `LISTEN_PIDFDID`, le processus
doit également pouvoir vérifier son identité pidfd Linux. Un appel réussi
active `close-on-exec` sur chaque descripteur annoncé, en commençant à 3. Une
erreur sur un descripteur ultérieur peut laisser les descripteurs précédents
marqués `close-on-exec`.

`listen_fd(index)` recherche une position basée sur zéro. Récupérez toutes
les positions avant de fermer un descripteur. L’environnement est conservé, et
des recherches répétées renvoient le même numéro de descripteur.

N’utilisez `core.net.shutdown.tcp_listener_from_raw_fd(fd)` ou
`core.net.shutdown.unix_listener_from_raw_fd(fd)` dans un bloc `unsafe` que
si vous possédez exclusivement le descripteur et pouvez empêcher toute
fermeture ou remplacement concurrent. La fonction vérifie la famille de
socket, le type de flux et l’état d’écoute, et active `close-on-exec`. En cas
de succès, n’utilisez que l’écouteur renvoyé. En cas d’`Err(IoError)`, vous
conservez la propriété du descripteur. Les adresses d’écouteur Unix doivent
être représentables en UTF-8. Sur les autres plateformes, ces fonctions
renvoient une erreur d’opération non prise en charge.

## Flux du domaine Unix {#unix-domain-streams}

Sous Linux et macOS, `core.net.unix.UnixListener.bind(&path)` crée un écouteur
de flux local. Un client utilise `UnixStream.connect(&path)`.
`listener.accept()` et `listener.accept_async().await` renvoient tous deux le
flux du pair et son chemin optionnel. Supprimez le chemin d’un socket sur le
système de fichiers après avoir fermé l’écouteur si vous devez réutiliser ce
nom.

`UnixStream.read_async(&mut bytes).await` ajoute à une `List<Byte>` disposant
d’espace réservé pour la lecture. Le résultat donne le nombre d’octets ajoutés.
Après que le pair appelle `shutdown(ShutdownKind.Write)`, une lecture renvoie
zéro une fois les octets précédemment envoyés consommés.

Utilisez `stream.peer_cred()` pour interroger le noyau au sujet du pair
connecté. Un résultat réussi contient un enregistrement `PeerCred` avec un
identifiant de processus (`pid: Int32`), un identifiant d’utilisateur effectif
(`uid: UInt32`) et un identifiant de groupe effectif (`gid: UInt32`). Un PID
négatif indique un processus inconnu. Utilisez le résultat de la requête lors
de la vérification d’identité. Le code applicatif peut construire des
enregistrements avec des nombres arbitraires.

### Passage de descripteurs de fichiers {#passing-file-descriptors}

L’implémentation `SCM_RIGHTS` dans `core/net/unix.vr` cible Linux et macOS
64 bits petit-boutistes. Les deux méthodes renvoient
`Result<Int, FdPassingError>`. Utilisez `core.sys.common.FileDesc` pour le
type de descripteur. Le décompte donne le nombre d’octets de charge utile
transférés. Fournissez une tranche d’octets non vide. Chaque appel traite
jusqu’à 4096 octets et 253 descripteurs.

- `stream.send_fds(buf, fds)` emprunte un `&[Byte]` et un `&[FileDesc]`.
  L’émetteur conserve la propriété. Après une écriture partielle positive,
  envoyez les octets restants sans répéter les descripteurs.
- `stream.recv_fds(buf, fds)` écrit dans un `&mut [Byte]` et ajoute les
  nouveaux descripteurs à un `&mut List<FileDesc>`. L’appelant possède chaque
  nouveau descripteur et doit le fermer exactement une fois. Si le pair
  n’envoie que des données, la liste reste inchangée. `Ok(0)` indique la fin
  du flux.

Linux positionne `close-on-exec` lors de l’installation des descripteurs.
Sous macOS, `recv_fds` positionne le drapeau après réception. Sérialisez
l’appel avec `fork` et `exec` pour empêcher un enfant d’hériter des
descripteurs dans cet intervalle.

En cas d’erreur de réception, la méthode ferme tous les descripteurs qu’elle a
récupérés et laisse les entrées existantes intactes. Le socket peut déjà avoir
consommé les octets associés.

| Variante de `FdPassingError` | Signification |
| --- | --- |
| `Os(code)` | Un appel système a échoué avec l’`errno` de la plateforme. |
| `Malformed(message)` | Entrée ou données de contrôle invalides, y compris une tranche d’octets vide ou trop de descripteurs. |
| `ControlBufferTooSmall { need, have }` | Les champs publics donnent l’espace requis et disponible en octets. En cas de troncature, `need` peut être une borne inférieure. |
| `NotImplemented(message)` | La compilation ne dispose pas du passage de descripteurs pour cette cible. |

Les vérifications sur sockets réels couvrent le transfert de descripteurs via
l’interpréteur macOS empaqueté. L’exécution sous Linux et les binaires natifs
restent non vérifiés.

## Transport TLS {#tls-transport}

`core.net.tls` implémente le transport TLS 1.3 en Verum pur au-dessus de
[`core.net.tls13`](/fr/docs/stdlib/net/tls/) (RFC 8446), sans nécessiter de
bibliothèque TLS externe en C ni de fournisseur TLS hôte distinct.
`SystemCerts.load()` charge les certificats racines de confiance depuis
`SSL_CERT_FILE` (lorsqu’elle est définie et lisible) et depuis les paquets PEM
canoniques du système d’exploitation sous macOS, Linux, Windows et FreeBSD.

`core.net.tls.TlsStream.connect` consomme un flux TCP connecté, un nom de
serveur (SNI) et une configuration client `TlsConfig`. Un serveur passe son
flux et une configuration dotée d’une identité (`with_identity`) à
`TlsStream.accept`. `TlsConfig.is_server()` indique le rôle configuré. Un flux
établi expose son adresse locale via `local_addr()` et accepte un délai
d’attente de socket via `set_read_timeout()`.

Les adaptateurs MySQL et PostgreSQL ne basculent vers des E/S chiffrées
qu’après la réussite de la négociation. `Server.serve_tls` de Weft accepte des
connexions TCP et fait passer chacune par la négociation serveur TLS 1.3 en
Verum pur avant d’invoquer HTTP.

## Voir aussi {#see-also}

- **[`core.net.tls13`](/fr/docs/stdlib/net/tls/)** — moteur de protocole
  TLS 1.3 en Verum pur (RFC 8446).
- **[`core.net.quic`](/fr/docs/stdlib/net/quic/)** — transport QUIC v1 en
  Verum pur (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/fr/docs/stdlib/net/http3/)** —
  HTTP/3 et QPACK en Verum pur (RFC 9114 / 9204).
- **[`core.net.http2`](/fr/docs/stdlib/http2)** — trames HTTP/2, HPACK et
  contrôle de flux en Verum pur.
- **[io](/fr/docs/stdlib/io)** — protocoles `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/fr/docs/stdlib/async)** — l’exécuteur pilotant les E/S réseau.
- **[sys](/fr/docs/stdlib/sys)** — appels système V-LLSI sous la pile réseau.
- **[encoding](/fr/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/fr/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / hachage de mots de passe / jetons CSPRNG /
  HPKE / Merkle.
- **[Mandataire inverse Weft](/fr/docs/stdlib/net/weft/overview)** —
  intergiciels de groupement de connexions, vérification de santé,
  équilibrage de charge, disjoncteur, réessai et limitation de débit.
