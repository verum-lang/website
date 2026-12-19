---
title: Serveur d'écho TCP
description: "Un serveur et un client d'écho bloquants complets, découpage de flux d'octets, E/S partielles et erreurs de socket."
locale: "fr"
canonicalId: "cookbook/tcp"
canonicalSha256: "8cb669eb7ed45edc"
slug: "/fr/docs/cookbook/tcp"
---

# Serveur d'écho TCP {#tcp-echo-server}

TCP transporte un flux ordonné d'octets. Une écriture peut arriver en plusieurs
lectures, et plusieurs écritures peuvent arriver en une seule lecture. Un protocole applicatif doit
spécifier ses propres frontières de messages.

Les programmes ci-dessous utilisent des sockets bloquantes et traitent une seule connexion. Ils constituent un
point de départ pour comprendre le comportement du transport. L'admission concurrente,
les échéances de requête, l'annulation et le drainage exigent une logique serveur supplémentaire ;
voir [l'écouteur de Weft](/fr/docs/stdlib/net/weft/listener).

Pour un écouteur asynchrone, `accept_async().await` attend une connexion.
Utilisez `accept_future()` lorsqu'un exécuteur ou une branche `select` doit scruter
l'acceptation explicitement. Un écouteur vide renvoie `Pending`. Détruire la future
en attente laisse l'écouteur ouvert et les connexions en file disponibles pour les
acceptations ultérieures. Après `Ready`, créez une nouvelle future pour la connexion suivante.

## Serveur {#server}

Enregistrez ce programme complet dans le `src/main.vr` d'un cog et exécutez
`verum run --tier interpret`. Il se lie à l'interface de bouclage, accepte un client,
renvoie en écho chaque bloc reçu et se termine lorsque le client ferme son côté écriture.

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

`read` n'initialise que les `count` premiers octets. Le serveur écrit ce préfixe,
et non le reste inutilisé du tampon. Son besoin mémoire ne croît pas
avec le nombre d'octets envoyés pendant la connexion.

## Client {#client}

Exécutez ce second programme complet depuis un autre cog pendant que le serveur attend :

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

Le client connaît la longueur de la réponse, il utilise donc `read_exact`. La fermeture de la
moitié écriture signale la fin d'entrée au serveur tout en laissant la moitié lecture
disponible pour sa réponse. Un protocole qui maintient les connexions ouvertes a plutôt besoin
d'une autre frontière, telle qu'un préfixe de longueur ou un délimiteur.

## Opérations partielles et tampons vides {#partial-operations-and-empty-buffers}

`write` renvoie le nombre d'octets acceptés par le transport. Ce nombre peut
être inférieur à la tranche fournie. `Write.write_all` répète l'opération
jusqu'à ce que tous les octets soient écrits ou qu'une erreur survienne ; une écriture sans progression est une
erreur. Une écriture réussie signifie que le transport local a accepté les données,
et non que l'application distante les a traitées ou persistées.

`read` peut renvoyer moins d'octets que demandé. Avec une destination non vide,
`Ok(0)` signifie que le pair a fermé son côté écriture. Une destination vide renvoie
également zéro et ne peut donc pas servir à détecter une déconnexion.
`Read.read_exact` remplit toute la destination ou signale une erreur, y compris
une fin d'entrée inattendue.

Les opérations synchrones acceptent des tranches d'octets, y compris des tranches dans `List<Byte>`
et des tableaux fixes. Leur unité observable est l'octet, indépendamment de la
représentation interne du conteneur. Les données binaires, y compris les octets nuls, ne doivent
pas être converties via du texte.

## Délais d'expiration et gestion des erreurs {#timeouts-and-error-handling}

`set_read_timeout` et `set_write_timeout` acceptent `Maybe.Some(milliseconds)` ;
`Maybe.None` désactive le délai d'expiration de socket correspondant. Ce sont des bornes au niveau socket
sur des opérations bloquantes individuelles. Elles n'imposent pas d'échéance sur une
requête entière, et l'opération de connexion a un cycle de vie distinct.

Les erreurs sont des valeurs `StreamError`. Inspectez `error.kind()` pour obtenir un
`IoErrorKind` ; ne faites pas de filtrage par motif sur des variantes fictives `IoError.Timeout` ou
`IoError.Cancelled`. Les délais d'expiration de socket peuvent remonter comme `WouldBlock` ou
`TimedOut`, selon le système d'exploitation.

| Type d'erreur | Signification et réponse |
|---|---|
| `WouldBlock`, `TimedOut` | Aucune progression dans les contraintes de fonctionnement de la socket. Appliquez la politique de nouvelle tentative ou d'échéance de l'application. |
| `ConnectionReset`, `BrokenPipe` | La connexion n'est plus utilisable pour l'opération tentée. Terminez cette session. |
| `ConnectionRefused` | La destination a refusé la connexion. Bornez les nouvelles tentatives et le recul. |
| `AddrInUse` | L'adresse de liaison est occupée. Choisissez une adresse disponible ou configurez délibérément le partage d'écouteur. |
| `Interrupted` | Un appel système a été interrompu. Ne réessayez que tant que l'application autorise encore l'opération. |
| `UnexpectedEof` | Le pair a terminé le flux avant la fin de `read_exact`. Traitez le message comme tronqué. |

## Options de socket et services concurrents {#socket-options-and-concurrent-services}

`set_nodelay(true)` désactive l'algorithme de Nagle. Choisissez-le selon les exigences
de latence et de taille de paquets du protocole. `set_keepalive(true)` active le
maintien de connexion TCP ; il ne remplace pas les échéances applicatives.

Un `TcpListener` possède sa socket liée. Passer l'écouteur par valeur transfère
la propriété. Empruntez-le pour accepter des connexions ou inspecter son adresse locale.
La destruction du propriétaire ferme l'écouteur.

La file d'attente et le partage d'écouteur sont choisis à la liaison avec
`TcpListener.bind_with_backlog(address, backlog)` ou
`TcpListener.bind_reuseport(address)`. Une file d'écoute est une limite de file du noyau,
et non une limite sur les gestionnaires applicatifs actifs. Appliquez cette dernière séparément.

Les protocoles d'E/S asynchrones utilisent des tampons `List<Byte>`. Leur opération de lecture ajoute
les octets reçus en fin de liste, tandis que l'opération synchrone `Read` ci-dessus écrase une
tranche mutable fournie. N'intervertissez pas ces contrats de tampon. Consultez également
[appels asynchrones avides et poignées de tâches](/fr/docs/cookbook/async-basics) avant de transformer
une boucle d'acceptation bloquante en service concurrent. Un modificateur `async` seul
n'établit ni traitement concurrent, ni nettoyage d'annulation, ni drainage borné.

## Voir aussi {#see-also}

- [API réseau](/fr/docs/stdlib/net)
- [Écouteur Weft et limites de connexion](/fr/docs/stdlib/net/weft/listener)
- [Bases d'async / await](/fr/docs/cookbook/async-basics)
- [Gestion des erreurs](/fr/docs/language/error-handling)
