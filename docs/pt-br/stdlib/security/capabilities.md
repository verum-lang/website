---
sidebar_position: 14
title: capabilities — limites suportados
description: Restrições de capacidade em nível de valor, controle de permissões em tempo de execução, anotações de autorização não suportadas e a distinção em relação a rótulos de classificação em tempo de execução.
locale: "pt-br"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/pt-br/docs/stdlib/security/capabilities"
---

# Capacidades e limites de classificação {#capabilities-and-classification-boundaries}

`core.security.capabilities` não é um módulo disponível na biblioteca
padrão, e `@cap(...)` não é um contrato de autorização embutido. Não
os utilize para determinar quem pode invocar uma função ou liberar dados
sensíveis. Um atributo não reconhecido pode ser aceito com um aviso; a
compilação bem-sucedida não garante que a anotação imponha uma política.
Consulte o [registro de atributos](/pt-br/docs/reference/attribute-registry).

Para verificações explícitas de permissão em tempo de execução sobre
escopos de chamadas de sistema e recursos, a biblioteca padrão fornece o
módulo separado `core.security.permission` (`check_permission`,
`PermissionScope`, `PermissionDenied`), que opera de forma independente
dos tipos de capacidade em nível de valor e das anotações de
classificação do compilador.

## Restrições de capacidade em valores {#capability-restrictions-on-values}

A linguagem possui uma forma de tipo separada com restrição de
capacidade, `T with [Read, Write]`. Ela descreve restrições sobre um
valor em vez de conceder autoridade a uma função. Consulte
[atenuação de capacidades](/pt-br/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
para conhecer a relação de tipos suportada e seus limites.

Essas restrições não implementam autenticação de usuário nem derivam
permissões a partir de um rótulo de segurança em tempo de execução. O
código da aplicação deve validar credenciais e aplicar sua política de
autorização antes da operação protegida.

## Rótulos em tempo de execução e desclassificação {#runtime-labels-and-declassification}

[`core.security.labels`](/pt-br/docs/stdlib/security/labels) fornece tags
de classificação em tempo de execução. Um `Labeled<T>` possui um campo
`Label` em tempo de execução, não um parâmetro de tipo de rótulo. Sua
API não possui função `declassify(Labeled<T>)`, extrator controlado por
capacidade ou auditoria automática de alterações de rótulo.

O callback `combine` do módulo recebe valores brutos. Sua tag de saída
não restringe o que o callback pode enviar para logs ou outras saídas.
Revise essas operações diretamente em vez de confiar em uma anotação
`@cap` ou em um relatório inferido de desclassificação.

## Anotações de classificação do compilador {#compiler-classification-annotations}

O tratamento pelo compilador para `@classification` e `@declassify` é
separado das tags `Labeled<T>` em tempo de execução. No percursor de
fluxo descendente de classificação, `@declassify` em uma função faz com
que o corpo dessa função seja ignorado. Ele não extrai um `Labeled<T>`,
não exige uma concessão `@cap` nem prova que a liberação de dados é
segura.

O pipeline de compilação comum impõe verificações de declaração e de
limites de contexto sob um `mls_level` elevado. O percursor de
classificação de chamadas não está integrado a esse pipeline, e seu
sidecar de classificação não fornece rastreamento léxico ou de
assinaturas importadas. Passar nas verificações de declaração, portanto,
não estabelece não interferência nem impede toda divulgação
interprocedural.

O leitor de anotações e o percursor são definidos em
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
e
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Rótulos em tempo de execução não configuram essa análise automaticamente.
Trate o tratamento de anotações, a autorização da aplicação e as
comparações de rótulos em tempo de execução como preocupações separadas
ao revisar um fluxo de dados.

## Orientações relacionadas {#related-guidance}

- [Rótulos](/pt-br/docs/stdlib/security/labels) — API exportada, ordenação
  de tags e limitações de callbacks.
- [Guia de segurança](/pt-br/docs/guides/security) — práticas de
  segurança em aplicações.
- [Tipos com restrição de capacidade](/pt-br/docs/language/types#capability-restricted-types)
  — a sintaxe de tipos em nível de valor.
