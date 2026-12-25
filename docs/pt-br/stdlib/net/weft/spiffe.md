---
sidebar_position: 11
title: Identidade de carga de trabalho SPIFFE
description: Configure TrustBundleProvider e SpiffeAuthLayer do Weft, interprete rejeições de credenciais HTTP e inspecione a semântica de correspondência de Principal.
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal e AuthRejection estão implementados em core.net.weft.spiffe; a verificação criptográfica de SVID atualmente falha de forma segura (fail closed) enquanto aguarda integração com o verificador, e não existe nenhuma linha de conformidade dedicada em INVENTORY.md."
locale: "pt-br"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/pt-br/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integra identidade de carga de trabalho SPIFFE em um pipeline de middleware Weft por meio de `SpiffeAuthLayer<P>` e `TrustBundleProvider`. Todos os itens públicos são reexportados a partir do módulo agregador `core.net.weft`.

:::warning{title="Limitação atual da validação SVID com falha segura (fail-closed)"}
Ambos os pontos de entrada de validação em runtime (`runtime_validate_jwt_svid` e `runtime_validate_x509_svid` em `core/net/weft/spiffe.vr`) atualmente **falham de forma segura (fail closed)** e retornam `AuthRejection.InvalidCredential` sempre que um pacote de confiança correspondente está presente. Como resultado, `SpiffeAuthLayer` atualmente rejeita toda requisição com HTTP 401 (ou 403 quando nenhum pacote de confiança está carregado), e nenhum `Principal` autenticado chega ao manipulador interno até que a verificação criptográfica de SVID seja conectada.
:::

## Tipos centrais {#core-types}

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

- `SpiffeAuthLayer.jwt(provider)` e `SpiffeAuthLayer.mtls(provider)` assumem a posse de um `TrustBundleProvider` dentro de `Shared<P>`. Envolver manipuladores via `ServiceBuilder.layer(&auth)` compartilha o mesmo handle de provedor para que os pacotes de confiança possam ser atualizados no local.
- `JwtBundle` e `X509Bundle` vêm de `core.security.spiffe.svid`.

## Tratamento de requisições e mapeamento de rejeições HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: lê o cabeçalho `authorization` e exige o prefixo `Bearer `.
- **`AuthMode.Mtls`**: lê o texto do certificado do par em `x-weft-client-cert` (trate esse cabeçalho como entrada não verificada, a menos que seja removido e preenchido exclusivamente por um terminador TLS confiável).
- Na validação bem-sucedida, `SpiffeAuthHandler` carimba `x-weft-spiffe-id` com `principal.spiffe_id().to_uri()` antes de invocar o manipulador interno.
- Na recusa, `SpiffeAuthHandler<P, H>` retorna uma `Response` HTTP concluída (mantendo `Handler.Error = H.Error`):

| Condição da requisição | Variante de `AuthRejection` | Status HTTP | Corpo da resposta |
| --- | --- | :---: | --- |
| Cabeçalho obrigatório ausente | `MissingCredential` | `401` | `missing credential` |
| Cabeçalho JWT sem o prefixo `Bearer ` | `InvalidCredential` | `401` | `invalid credential` |
| Credencial presente, pacote de confiança correspondente ausente | `UntrustedSource` | `403` | `untrusted issuer` |
| Credencial e pacote de confiança correspondente presentes (caminho atual fail-closed) | `InvalidCredential` | `401` | `invalid credential` |
| SVID expirado | `Expired` | `401` | `credential expired` |

`AuthRejection` expõe `http_status(&self) -> Int`, `public_message(&self) -> Text` e implementa `IntoResponse`.

## Inspeção de `Principal` {#principal-inspection}

`Principal` representa uma identidade SPIFFE validada e expõe:

| Método | Assinatura | Semântica |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Empresta o SPIFFE ID analisado |
| `expires_at` | `expires_at(&self) -> Instant` | Retorna o carimbo de tempo de expiração da credencial |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Empresta as reivindicações JWT/SVID verificadas |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Compara `spiffe_id.to_uri()` segmento por segmento (delimitado por `/`); `*` corresponde a um segmento completo sem atravessar `/` |

## Exemplo completo de servidor {#worked-server-example}

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    jwt: Maybe<JwtBundle>,
    x509: Maybe<X509Bundle>,
};

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { self.x509.clone() }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> { self.jwt.clone() }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

async fn run_spiffe_server(bundles: StaticBundles) -> Result<(), Text> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    let app = ServiceBuilder.new(router)
        .layer(&auth)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8443")?;
    server.serve().await
}
```

## Veja também {#see-also}

- [Extratores Handler & FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Modelo de erro](./error)
