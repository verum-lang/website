---
sidebar_position: 20
title: Inspeção de certificados SMT
description: "Documentação do Verum: Inspeção de certificados SMT."
locale: "pt-br"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/pt-br/docs/tooling/cert-replay"
---

# Inspeção de certificados SMT {#smt-certificate-inspection}

`verum cert-replay` inspeciona formatos de certificados SMT e coleta resultados de adaptadores. O adaptador somente de núcleo verifica o hash do corpo, a teoria reconhecida, a sintaxe e os nomes de regras registrados. Ele **não** verifica a validade lógica de cada inferência desde suas premissas até sua conclusão. Seu resultado bem-sucedido é `StructuralOnly`, e não `Accepted`.

Um certificado pode conter uma conclusão falsa e um hash recém-calculado e perfeitamente correspondente. Da mesma forma, reconhecer o nome `refl` não estabelece que os dois termos em sua conclusão sejam iguais. Integridade e cobertura de nomes de regras são diagnósticos úteis, mas nenhum dos dois remove um solucionador SMT da base de computação confiável.

Para termos de prova nativos, use [reprodução nativa de julgamentos](./native-proof-replay.md), que verifica uma declaração exata usando ambos os verificadores nativos do Verum.

## Comandos {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` e `cross-check` sempre preservam o resultado da inspeção do núcleo. Ambos retornam um status de saída diferente de zero quando apenas evidência estrutural está disponível, inclusive em `cross-check` sem `--require-consensus`. Os relatórios permanecem disponíveis em texto simples, JSON e Markdown em caso de falha. Adaptadores ou ferramentas solicitados ausentes também impedem o sucesso; remover `--require-consensus` não contorna esses requisitos.

Adaptadores externos de reprodução de inferência não estão implementados. Selecionar qualquer adaptador externo de reprodução de solucionador produz um `Error` nomeando o adaptador ausente. Instalar um executável de solucionador não implementa o adaptador. Dublês de teste existem apenas em compilações de teste unitário e não podem ser selecionados pela CLI. Listar um backend ou formato não implica suporte à reprodução semântica.

## Autoridade de resultados {#result-authority}

| Resultado | Significado |
| --- | --- |
| `StructuralOnly` | Integridade e sintaxe inspecionadas; validade da inferência não estabelecida. |
| `Accepted` | O adaptador selecionado relata reprodução bem-sucedida. Sua implementação e fronteira de confiança devem ser identificadas. |
| `Rejected` | A inspeção ou reprodução rejeitou o artefato; inspecione o estágio de diagnóstico. |
| `ToolMissing` | O adaptador solicitado não pôde ser executado. |
| `Error` | A reprodução não produziu um resultado utilizável. |

A certificação nativa de teoremas exige uma declaração bem formada, um termo de prova verificado em relação a ela, suposições explícitas e uma elaboração fiel a partir do código-fonte. A certificação entre formatos exige adicionalmente uma tradução que preserve a declaração e verificação efetiva pelo sistema de destino. Nem o nome de arquivo de um certificado nem um comando de exportação bem-sucedido estabelecem essas obrigações.
