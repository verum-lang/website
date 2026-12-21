---
title: "Serveur d'écho TCP"
description: "Un serveur et un client d'écho bloquants complets, le découpage d'un flux d'octets, les E/S partielles et les erreurs de socket."
locale: "fr"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/fr/docs/cookbook/tcp"
---

# Serveur d'écho TCP {#tcp-echo-server}

TCP transporte un flux ordonné d'octets. Une seule écriture peut arriver en
plusieurs lectures, et plusieurs écritures peuvent arriver en une seule lecture.
Un protocole applicatif doit définir ses propres frontières de messages.

Les programmes ci-dessous utilisent des sockets bloquants et ne traitent qu'une
seule connexion. Ils constituent un point de départ pour comprendre le
comportement du transport. L'admission concurrente, les échéances de requêtes,
l'annulation et le vidage gracieux nécessitent une logique serveur
supplémentaire ; consultez [l'écouteur de Weft](/fr/docs/stdlib/net/weft/listener).

Pour un écouteur asynchrone, `accept_async().await` attend une connexion.
Utilisez `accept_future()` lorsqu'un exécuteur ou une branche `select` doit
interroger l'acceptation explicitement. Un écouteur vide renvoie `Pending`.
Abandonner la future en attente laisse l'écouteur ouvert et les connexions en
file disponibles pour les acceptations ultérieures. Après `Ready`, créez une
nouvelle future pour la connexion suivante — interroger à nouveau une
`TcpAcceptFut` terminée provoque une panique. Pour des acceptations sensibles à
l'annulation, utilisez `accept_cancellable(&token)`.

## Serveur {#server}

Enregistrez ce programme complet dans le fichier `src/main.vr` d'un cog et
exécutez `verum run --tier interpret`. Il se lie à l'interface de bouclage,
accepte un client, renvoie en écho chaque bloc reçu et se termine lorsque le
client ferme son côté d'écriture.

```verum
mount core.net.tcp.{TcpListener, TcpStream};
mount core.io.protocols.{Read, Write, StreamError};

fn echo_once() -> Result<(), StreamError> {
    let listener = TcpListener.bind("127.0.0.1:7777")?;
    print("listening on 127.0.0.1:7777");
    let (accepted, _) = listener.accept()?;
    let mut stream: TcpStream = accepted;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;

    let mut buffer: List<Byte> = List.with_capacity(4096);
    while buffer.len() < 4096 { buffer.push(0); }
    loop {
        let count = stream.read(buffer.as_mut_slice())?;
        if count == 0 { break; }
        stream.write_all(&buffer.as_slice()[..count])?;
    }
    Result.Ok(())
}

fn main() {
    echo_once().unwrap();
}
```

`read` n'initialise que les `count` premiers octets. Le serveur écrit ce
préfixe, et non le reste inutilisé du tampon. Son empreinte mémoire ne croît
pas avec le nombre d'octets transmis au cours de la connexion.

## Client {#client}

Exécutez ce second programme complet depuis un autre cog pendant que le serveur
est en attente :

```verum
mount core.net.tcp.{TcpStream, Shutdown};
mount core.io.protocols.{Read, Write, StreamError};

fn ping() -> Result<(), StreamError> {
    let mut stream = TcpStream.connect("127.0.0.1:7777")?;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;
    stream.write_all("ping\n".as_bytes())?;
    stream.shutdown(Shutdown.Write)?;

    let mut reply: [Byte; 5] = [0; 5];
    stream.read_exact(&mut reply[..])?;
    assert_eq(Text.from_utf8(&reply[..]).unwrap(), "ping\n");
    Result.Ok(())
}

fn main() {
    ping().unwrap();
    print("echo received");
}
```

Le client connaît la longueur de la réponse et utilise donc `read_exact`. La
fermeture de la moitié écriture signale la fin d'entrée au serveur tout en
laissant la moitié lecture ouverte pour recevoir la réponse. Un protocole qui
maintient les connexions ouvertes a besoin d'une autre frontière, comme un
préfixe de longueur ou un délimiteur.

## Opérations partielles et tampons vides {#partial-operations-and-empty-buffers}

`write` retourne le nombre d'octets acceptés par le transport. Ce nombre peut
être inférieur à la tranche fournie (un seul appel bloquant transmet au plus
4096 octets par appel système). `Write.write_all` répète l'opération jusqu'à ce
que tous les octets soient écrits ou qu'une erreur survienne ; une écriture sans
progression retourne `WriteZero`. Une écriture réussie signifie que le transport
local a accepté les données, pas que l'application distante les a traitées ou
persistées.

`read` peut retourner moins d'octets que demandé. Avec une destination non vide,
`Ok(0)` signifie que le pair a fermé son côté d'écriture. Une destination vide
retourne également zéro et ne peut donc pas servir à détecter une déconnexion.
`Read.read_exact` remplit intégralement la destination ou signale une erreur,
notamment `UnexpectedEof` en cas de fin d'entrée inattendue.

Les opérations synchrones acceptent des tranches d'octets, y compris des
tranches dans `List<Byte>` et des tableaux de taille fixe. Leur unité observable
est l'octet, indépendamment de la représentation interne du conteneur. Les
données binaires, y compris les octets nuls, ne doivent pas être converties via
du texte.

## Délais d'expiration et gestion des erreurs {#timeouts-and-error-handling}

`set_read_timeout` et `set_write_timeout` acceptent `Maybe.Some(milliseconds)` ;
`Maybe.None` désactive le délai d'expiration correspondant du socket. Ce sont
des bornes au niveau du socket sur des opérations bloquantes individuelles. Elles
n'imposent pas d'échéance globale sur une requête complète. Pour borner la
poignée de main de connexion initiale elle-même, utilisez
`TcpStream.connect_timeout(address, timeout_ms)`, qui applique un budget unique
en millisecondes à travers les adresses résolues (la résolution d'adresse
synchrone est décomptée de ce budget) et retourne un `TcpStream` bloquant.

Les erreurs sont des valeurs `StreamError` (réexportées en tant que `IoError`
dans `core.io`). Inspectez `error.kind()` pour obtenir un `IoErrorKind` ; ne
faites pas de filtrage par motif sur des variantes fictives `IoError.Timeout` ou
`IoError.Cancelled`. Les délais d'expiration de socket peuvent apparaître comme
`WouldBlock` ou `TimedOut`, selon le système d'exploitation.

| Type d'erreur | Signification et réponse |
|---|---|
| `WouldBlock`, `TimedOut` | Aucune progression dans les contraintes de fonctionnement du socket. Appliquez la politique de réessai ou d'échéance de l'application. |
| `ConnectionReset`, `BrokenPipe` | La connexion n'est plus utilisable pour l'opération tentée. Terminez cette session. |
| `ConnectionRefused` | La destination a refusé la connexion. Bornez les tentatives et utilisez un délai progressif. |
| `AddrInUse` | L'adresse de liaison est occupée. Choisissez une adresse disponible ou configurez explicitement le partage d'écouteur. |
| `Interrupted` | Un appel système a été interrompu. Ne réessayez que tant que l'application autorise encore l'opération. |
| `UnexpectedEof` | Le pair a mis fin au flux avant l'achèvement de `read_exact`. Considérez le message comme tronqué. |

## Options de socket et services concurrents {#socket-options-and-concurrent-services}

`set_nodelay(true)` désactive l'algorithme de Nagle. Activez-le selon les
exigences de latence et de taille de paquets du protocole. `set_keepalive(true)`
active le keepalive TCP ; cela ne remplace pas les échéances applicatives.

`TcpListener` et `TcpStream` sont des types de ressources `affine` qui possèdent
leurs sockets liés ou connectés. Passer l'un ou l'autre descripteur par valeur
transfère la propriété ; empruntez un écouteur pour accepter des connexions ou
inspecter `local_addr()`. La destruction du propriétaire ferme le descripteur de
fichier sous-jacent.

La file d'attente de connexions et le partage d'écouteur se choisissent au
moment de la liaison avec `TcpListener.bind_with_backlog(address, backlog)`
(la valeur par défaut du backlog est 1024) ou
`TcpListener.bind_reuseport(address)`. Un backlog d'écoute est une limite de
file du noyau, et non une limite sur les gestionnaires applicatifs actifs.
Appliquez cette dernière séparément.

La surface d'E/S asynchrone (`AsyncRead`, `AsyncWrite`, `read_async`,
`write_async`, `write_all_bytes`, `read_cancellable`, `write_cancellable`) opère
sur des tampons `List<Byte>` (ou `&[Byte]` pour `write_all_bytes`).
`AsyncRead.poll_read` et `read_async` lisent jusqu'à `buf.capacity()` octets
(plafonnés à 64 Kio par interrogation) et ajoutent les octets reçus à la fin de
`buf` ; pré-allouez donc la capacité avec `List.with_capacity(...)`. À
l'inverse, la méthode synchrone `Read.read` écrase le contenu d'une tranche
mutable fournie. N'interchangez pas ces deux contrats de tampon. Consultez
également [les appels asynchrones immédiats et les descripteurs de tâches](/fr/docs/cookbook/async-basics)
avant de transformer une boucle d'acceptation bloquante en service concurrent.
Le seul modificateur `async` ne met pas en place le traitement concurrent, le
nettoyage sur annulation ni un vidage borné.

## Voir aussi {#see-also}

- [API réseau](/fr/docs/stdlib/net)
- [Écouteur Weft et limites de connexion](/fr/docs/stdlib/net/weft/listener)
- [Bases d'async / await](/fr/docs/cookbook/async-basics)
- [Gestion des erreurs](/fr/docs/language/error-handling)
