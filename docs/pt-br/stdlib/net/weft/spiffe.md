---
sidebar_position: 11
title: Identidade de carga de trabalho SPIFFE
description: Configure a fonte compartilhada de pacotes de confiança do Weft e interprete recusas de credenciais HTTP.
locale: "pt-br"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/pt-br/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` e `SpiffeAuthLayer.mtls(provider)` envolvem um handler Weft. Ambos os construtores assumem a posse de um `TrustBundleProvider` dentro de um `Shared<P>`. Handlers construídos a partir da mesma camada via `Layer.wrap` compartilham esse provedor, permitindo que seu cache de pacotes de confiança seja atualizado no local. O provedor deve implementar `TrustBundleProvider + Send + Sync + 'static`.

Todos os itens públicos em `core.net.weft.spiffe` também são reexportados pelo módulo agregador `core.net.weft`.

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## Tratamento de requisições {#request-handling}

A camada JWT lê o cabeçalho `authorization` e exige o prefixo `Bearer `. A camada mTLS lê o texto do certificado fornecido em `x-weft-client-cert`; trate esse texto como entrada não verificada.

Em ambos os modos, as funções atuais de verificação do Weft (`runtime_validate_jwt_svid` e `runtime_validate_x509_svid` em `core/net/weft/spiffe.vr`) falham de forma segura (*fail closed*) e retornam `AuthRejection.InvalidCredential` sempre que um pacote está presente. Portanto, toda requisição recebe uma recusa, e a aplicação interna não recebe nenhum principal autenticado. Quando a verificação é bem-sucedida, `SpiffeAuthHandler` grava `x-weft-spiffe-id` com `principal.spiffe_id().to_uri()` antes de invocar o handler interno.

| Entrada | Variante de rejeição | Status HTTP | Corpo da resposta |
|---|---|---|---|
| Credencial obrigatória ausente | `MissingCredential` | 401 | `missing credential` |
| Cabeçalho JWT sem o prefixo `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Credencial presente, pacote de confiança correspondente ausente | `UntrustedSource` | 403 | `untrusted issuer` |
| Credencial e pacote do tipo correspondente presentes | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` mapeia para o status HTTP 401 com o corpo `credential expired`. `AuthRejection` expõe `http_status(&self) -> Int`, `public_message(&self) -> Text` e implementa `IntoResponse`.

Uma recusa é uma resposta HTTP concluída. `SpiffeAuthHandler<P, H>` implementa `Handler`, e seu tipo associado `Error` permanece o `H.Error` do handler interno.

## Pacotes de confiança {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

A camada solicita ao provedor o pacote correspondente em cada requisição que fornece uma credencial no formato esperado. O provedor é responsável por seu cache, pela política de atualização e por qualquer trabalho de atualização em segundo plano. `JwtBundle` e `X509Bundle` são declarados em `core.security.spiffe.svid`.

## Dados do principal {#principal-data}

`Principal` é um tipo registro que representa uma identidade SPIFFE validada com os seguintes acessores:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` compara a URI de `spiffe_id.to_uri()` um segmento delimitado por `/` por vez. Um `*` corresponde a um segmento completo e não atravessa `/`. A porta de entrada da requisição não consegue produzir um `Principal` até que a verificação da credencial seja bem-sucedida.

Consulte o [contrato de handler do Weft](./handler) e a [composição de camadas](./service).
