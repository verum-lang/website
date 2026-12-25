---
sidebar_position: 0
title: "Convenção de status"
description: "Rótulos de conformidade, cobertura de API e backend, e as evidências necessárias para atualizar o status de um módulo."
locale: "pt-br"
canonicalId: "stdlib/status-convention"
canonicalSha256: "89b5242854b8e97a"
slug: "/pt-br/docs/stdlib/status-convention"
---

# Convenção de status de módulos da Stdlib {#stdlib-module-status-convention}

As páginas de módulos descrevem as APIs e os backends de execução cobertos pelas
suítes de conformidade em `core-tests/`. Um status só tem significado junto
com esse escopo e as limitações restantes.

A auditoria por módulo registra as evidências, `core-tests/INVENTORY.md`
as resume, e o site apresenta aos usuários o comportamento suportado.
Uma edição na documentação por si só não estabelece um novo resultado de conformidade.

## Palavras-chave de status {#status-keywords}

As linhas do inventário e o frontmatter das páginas usam estes rótulos:

| Status | Significado |
|---|---|
| `complete` | O comportamento da API pública, as leis algébricas e a integração entre módulos estão cobertos, com os achados de auditoria resolvidos ou explicitamente contabilizados. A conclusão requer verificações de ponta a ponta tanto no caminho do interpretador quanto no caminho nativo AOT. |
| `stable` | A suíte de interpretador coberta passa. Cobertura mais ampla e paridade nativa exigem evidências separadas. |
| `partial` | Um subconjunto da API possui cobertura de conformidade. A página e a auditoria identificam os caminhos não testados ou com falha. |
| `regression-only` | Defeitos a montante bloqueiam a maior parte do uso da API pública. Testes de regressão registram os formatos com falha e qualquer subconjunto funcional. |
| `undocumented` | Evidências de conformidade não foram documentadas para a superfície de API do módulo. A referência ao código-fonte por si só não estabelece comportamento em tempo de execução. |
| `unverified` | O inventário não registra nenhum resultado de conformidade afirmado. Trata-se de ausência de evidência, e não de resultado aprovado ou reprovado. |

O painel de status exibe o rótulo `undocumented` do inventário como
**`unaudited`**: nenhuma avaliação de conformidade está publicada para esta superfície;
consulte a documentação do módulo e os testes. Isso não afirma que não
existam testes. Os demais rótulos mantêm seus nomes e significados do inventário.

Páginas agregadas não devem reivindicar cobertura mais forte do que a de seus submódulos.
Uma linha `unverified` não pode ser tratada como resultado aprovado ao avaliar
um agregado. Consulte a porta de comparação do repositório ao conciliar
os metadados da página com o inventário:

```sh
python3 scripts/ci/check_doc_status_matches_inventory.py
```

## Leitura do painel de status {#reading-the-status-panel}

O status identifica o nível de cobertura. Seu detalhamento informa as APIs,
o backend de execução e os limites restantes. Onde um painel lista limitações
conhecidas, cada linha identifica a área afetada e o comportamento observável.
Essas linhas permanecem parte do contrato do módulo mesmo quando outros controles passam.

Um painel ausente não implica cobertura completa ou estável. Consulte as
notas da API do módulo e a auditoria de conformidade antes de depender de um caminho específico.

## Convenção de páginas agregadas {#aggregate-page-convention}

Páginas de família como `base`, `collections` e `async` incluem uma tabela de
cobertura dos submódulos. Cada linha vincula à sua suíte de conformidade e informa o
backend e os caminhos abertos cobertos por essa evidência.

Um construtor aprovado não estabelece correção do ciclo de vida. Um
resultado do interpretador não estabelece paridade nativa. Um controle nativo
focado não estabelece todas as APIs de um módulo.

## Procedimento de atualização {#update-procedure}

Quando a cobertura verificada mudar:

1. Registre o comando, artefato ou escopo de código-fonte testado, resultados e limitações
   restantes na suíte de conformidade por módulo em `core-tests/`.
2. Atualize a linha correspondente de `core-tests/INVENTORY.md` com essa evidência.
3. Atualize a declaração de cobertura da página e as limitações da API para refletir o
   comportamento verificado. Preserve limitações não resolvidas, a menos que evidências as fechem.
4. Mantenha o painel de status e as tabelas de submódulos consistentes com essa evidência.
5. Faça commit da alteração coerente de documentação e verifique seus links.

Evidências de verificação precedem o inventário e a referência pública. Alterar uma palavra-chave
de status requer atualizar seus consumidores e verificar a referência renderizada;
um rótulo não substitui a validação.
