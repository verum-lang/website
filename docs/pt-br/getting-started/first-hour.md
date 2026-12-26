---
sidebar_position: 2
title: Sua Primeira Hora
description: Abra um workspace do Studio, execute um programa e um script, e verifique um contrato de função limitado.
locale: "pt-br"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/pt-br/docs/getting-started/first-hour"
---

# Sua Primeira Hora com Verum {#your-first-hour-with-verum}

Use o Studio para editar e inspecionar seu código-fonte e, em seguida, use a
mesma cadeia de ferramentas Verum para executá-lo e verificar o contrato de
uma função. Cada exemplo abaixo é um arquivo completo.

## Abra um workspace {#open-a-workspace}

[Instale o Verum](/pt-br/docs/getting-started/installation), crie um diretório
vazio e abra-o:

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

Abra a URL impressa pelo comando. Mantenha a credencial de sessão em sigilo.
Se a sua instalação não incluir o comando Studio, siga as
[instruções de compilação independente do Studio](/pt-br/docs/tooling/studio#start-a-workspace).

O Studio apresenta um explorador de arquivos, um editor e um painel de resultados.
Passe o cursor sobre um ícone de ação para ver seu rótulo e atalho. Abra as
Configurações para alterar o idioma da interface ou os atalhos de teclado. O Studio
é executado localmente e roda programas com as permissões da sua conta; use um
workspace cujo código você confie.

## Execute um programa completo {#run-a-complete-program}

Salve o código a seguir como `main.vr` no seu workspace, atualize o Explorador e abra-o:

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

Escolha **Check source** (o botão **Check**) e depois **Run source** (**Run**).
O programa imprime `49`. Com o editor focado, Command/Ctrl + Shift + Enter
executa **Check source** e Command/Ctrl + Enter executa **Run source**.
Ambas as ações usam o buffer enviado do editor, portanto uma edição não
salva pode ter seu próprio resultado. Command/Ctrl + S salva o código-fonte
em disco.

Os comandos equivalentes no terminal usam o arquivo salvo:

```bash
verum check main.vr
verum run --interp main.vr
```

Altere o argumento para `8` e execute novamente: a saída passa a ser `64`. Revise a
identidade do código-fonte e o status da execução selecionada em Resultados antes de
usar um resultado anterior para avaliar o código atual. Uma execução bem-sucedida
estabelece o que ocorreu para aquela entrada; ela não prova a função para todo inteiro.

## Experimente um script {#experiment-with-a-script}

Salve isto como `experiment.vr` e abra-o no Studio:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Escolha **Run source** (**Run**) para imprimir `42`. O shebang seleciona a análise de script,
permitindo instruções de nível superior sem `fn main()`. O mesmo script salvo
executa diretamente:

```bash
verum experiment.vr
```

Scripts compartilham a linguagem e a biblioteca padrão do Verum com aplicações. Consulte
o [modo script](/pt-br/docs/getting-started/script-mode) para argumentos, permissões e
backends de execução.

## Verifique um contrato limitado {#verify-a-bounded-contract}

Salve este programa completo como `increment.vr`:

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

A pré-condição limita a entrada aceita ao intervalo de `0` a `99`, onde somar um
não pode causar estouro de `Int`. A pós-condição exige que o valor retornado seja
maior que a entrada. No terminal, solicite a verificação desta função:

```bash
verum verify increment.vr --function increment --timeout 15
```

A linha de resumo relata cada categoria de resultado separadamente — para este
arquivo:
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
(onde `1 without obligations` é `main`). Verifique se `proved` é `1` e se
`failed`, `timeout` e `skipped` são todos `0`. Esse é um resultado do motor
de verificação formal para a função selecionada e seu contrato declarado sob o
modelo do verificador. Não é uma prova de toda a aplicação, do compilador ou
de todo comportamento em tempo de execução. Um timeout ou uma obrigação
ignorada não constitui uma prova bem-sucedida.

Substitua `value + 1` por `value - 1` e execute o mesmo comando de verificação. A
pós-condição falha; o relatório fornece um contraexemplo e o comando encerra sem
sucesso. Restaure a implementação original antes de continuar.

A ação **Check a declaration** do Studio (Alt + Shift + Enter) verifica declarações
de **Teorema lógico** e declarações de **Contrato de função finita** (funções
booleanas e de variantes sem campos). Use o comando CLI `verum verify` acima para
contratos de funções com aritmética inteira como `increment`; a verificação de módulo
e a execução bem-sucedida não substituem a verificação formal.

## Continue aprendendo {#continue-learning}

- [Tour pela linguagem](/pt-br/docs/getting-started/tour) — tipos, funções e fluxo de controle.
- [Studio](/pt-br/docs/tooling/studio) — navegação no projeto, diagnósticos, edições
  revisadas por agente e resultados vinculados ao código-fonte.
- [REPL](/pt-br/docs/tooling/repl) — uma sessão de terminal para experimentos curtos.
- [Verificação gradual](/pt-br/docs/verification/gradual-verification) — contratos e
  níveis de verificação.
