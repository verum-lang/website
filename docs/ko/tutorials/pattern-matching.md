---
sidebar_position: 12
title: "패턴 매칭"
description: "작은 표현식 언어 인터프리터를 구현하며 모든 패턴 형태를 실제로 살펴봅니다."
locale: "ko"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/ko/docs/tutorials/pattern-matching"
---

# 튜토리얼: 패턴 매칭 {#tutorial-pattern-matching}

Verum의 패턴 시스템은 가장 표현력이 풍부한 기능 중 하나입니다. 이
튜토리얼에서는 렉서, 파서, 평가기로 구성된 **작은 Scheme 스타일
인터프리터**를 직접 구현하면서, 독립된 단편 예제가 아니라 실제 맥락
속에서 모든 패턴 형태를 살펴봅니다.

**소요 시간: 30분.**

**선수 지식:** [Hello, World](/ko/docs/getting-started/hello-world).

## 프로젝트 설정 {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

`src/main.vr`에 렉서, 파서, 평가기를 단계별로 구현하면서 `verum run --interp src/main.vr`로 중간중간 테스트해 보세요.

## 0단계 — 구현할 언어 {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; x < 0이면 "neg", 아니면 "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; 함수
```

정수, 문자열, 심볼, 리스트, 람다를 지원하는 작은 S-표현식 언어입니다.

## 1단계 — 토큰 타입 (or-패턴, 배리언트 패턴) {#step-1-the-token-type-or-patterns-variant-patterns}

```verum
@derive(Clone, PartialEq, Eq)
type Token is
    | LParen
    | RParen
    | IntTok(Int)
    | StrTok(Text)
    | SymTok(Text);

fn display_token(t: &Token) -> Text {
    match t {
        Token.LParen     => "(".to_text(),
        Token.RParen     => ")".to_text(),
        Token.IntTok(n)  => f"{n}",
        Token.StrTok(s)  => f"\"{s}\"",
        Token.SymTok(s)  => s.clone(),
    }
}
```

**배리언트 패턴**은 합 타입을 구조 분해합니다. `Token.IntTok(n)`은
`IntTok` 배리언트를 매치하고 내부의 정수 페이로드를 `n`에 바인딩합니다.

`match`가 참조를 포함하는 값을 선택할 때, 그 참조는 원래의 수명을
유지합니다. 반환하는 모든 분기(arm)가 호출보다 오래 사는 데이터에서
참조를 취하는 경우 함수는 그 값을 반환할 수 있습니다. 어느 한 분기라도
지역 변수에 대한 참조를 취하면 값이 외부로 이스케이프할 수 없습니다.

## 2단계 — 렉서 (범위 패턴, 가드) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Or-패턴 — ASCII 공백 문자:
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // 범위 패턴 — 10진수 숫자 시작:
            '0'..='9' => {
                let mut num_text = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_ascii_digit() { num_text.push(d); chars.next(); }
                    else { break; }
                }
                tokens.push(Token.IntTok(num_text.parse_int().unwrap()));
            }

            '"' => {
                let mut s = Text.new();
                while let Maybe.Some(d) = chars.next() {
                    if d == '"' { break; }
                    s.push(d);
                }
                tokens.push(Token.StrTok(s));
            }

            // 가드 — 공백이 아닌 모든 심볼 문자:
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // 와일드카드 — 나머지 모든 유니코드 공백 건너뛰기:
            _ => continue,
        }
    }
    tokens
}
```

**Or-패턴**(`' ' | '\t' | '\n' | '\r'`)은 여러 리터럴 중 하나와 매치합니다.
**범위 패턴**(`'0'..='9'`)은 닫힌 범위 안의 모든 문자와 매치합니다.
**가드**(`c if !c.is_whitespace()`)는 이미 바인딩된 변수에 대해 술어를
검사합니다. **와일드카드**(`_`)는 남은 모든 경우를 매치합니다.

## 3단계 — AST (재귀 배리언트) {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // Heap을 통한 재귀
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>`는 재귀 구조이며, `Heap<T>`가 크기 계산의 순환을 끊어 줍니다.

## 4단계 — 파서 (슬라이스 패턴, 중첩 패턴) {#step-4-the-parser-slice-patterns-nested-patterns}

먼저 토큰 리스트를 순회하는 커서입니다:

```verum
type TokenCursor is {
    tokens: List<Token>,
    pos:    Int,
};

implement TokenCursor {
    fn new(tokens: List<Token>) -> Self {
        Self { tokens, pos: 0 }
    }

    fn peek(&self) -> Maybe<Token> {
        self.tokens.get(self.pos)
    }

    fn next(&mut self) -> Maybe<Token> {
        if self.pos >= self.tokens.len() {
            return Maybe.None;
        }
        let tok = self.tokens[self.pos].clone();
        self.pos += 1;
        Maybe.Some(tok)
    }
}

fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // 예기치 않은 토큰
    }
}

fn parse_list(tokens: &mut TokenCursor) -> Maybe<Expr> {
    let mut items = List.new();
    while let Maybe.Some(t) = tokens.peek() {
        if t == Token.RParen { tokens.next(); break; }
        items.push(Heap.new(parse(tokens)?));
    }
    Maybe.Some(Expr.List(items))
}
```

**`match tokens.next()?`** — `?` 연산자가 `Maybe.None`을 전파합니다.

## 5단계 — 평가기 (레코드 패턴, `@` 바인딩) {#step-5-the-evaluator-record-patterns-binding}

런타임 값 표현과 렉시컬 환경을 정의합니다:

```verum
@derive(Clone)
type Value is
    | Int(Int)
    | Str(Text)
    | Nil
    | Function {
        params:       List<Text>,
        body:         Heap<Expr>,
        captured_env: Map<Text, Value>,
    };

implement Value {
    fn as_int(&self) -> Int {
        match self {
            Value.Int(n) => *n,
            _            => panic("expected Int value"),
        }
    }

    fn is_truthy(&self) -> Bool {
        match self {
            Value.Nil    => false,
            Value.Int(0) => false,
            _            => true,
        }
    }
}

type Env is {
    bindings: Map<Text, Value>,
};

implement Env {
    fn new() -> Self {
        Self { bindings: Map.new() }
    }

    fn from_map(bindings: Map<Text, Value>) -> Self {
        Self { bindings }
    }

    fn lookup(&self, name: &Text) -> Maybe<Value> {
        self.bindings.get(name.clone())
    }

    fn define(&mut self, name: Text, value: Value) {
        self.bindings.insert(name, value);
    }

    fn snapshot(&self) -> Map<Text, Value> {
        self.bindings.clone()
    }
}
```

이제 평가기와 특수 형태 헬퍼를 구현합니다:

```verum
fn is_symbol(expr: &Heap<Expr>, expected: &Text) -> Bool {
    match &**expr {
        Expr.Symbol(name) => name == expected,
        _ => false,
    }
}

fn eval_let(bindings: &Expr, body: &Expr, env: &mut Env) -> Value {
    let mut local = Env.from_map(env.snapshot());
    if let Expr.List(pairs) = bindings {
        for pair in pairs.iter() {
            if let Expr.List(kv) = &**pair {
                if let [name_expr, val_expr] = kv.as_slice() {
                    if let Expr.Symbol(name) = &**name_expr {
                        let val = eval(&**val_expr, &mut local);
                        local.define(name.clone(), val);
                    }
                }
            }
        }
    }
    eval(body, &mut local)
}

fn eval_call(func: &Expr, args: &[Heap<Expr>], env: &mut Env) -> Value {
    match eval(func, env) {
        Value.Function { params, body, captured_env } => {
            let mut call_env = Env.from_map(captured_env);
            let mut i = 0;
            while i < params.len() && i < args.len() {
                let arg_val = eval(&**args[i], env);
                call_env.define(params[i].clone(), arg_val);
                i += 1;
            }
            eval(&*body, &mut call_env)
        }
        _ => panic("attempted to call a non-function value"),
    }
}

fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // 슬라이스 패턴 — 첫 번째 원소가 특수 형태를 결정합니다:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // 특수 형태: (+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&**e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // 특수 형태: (* a b c ...)
            [op, rest @ ..] if is_symbol(op, &"*") => {
                let mut prod = 1;
                for e in rest.iter() {
                    prod = prod * eval(&**e, env).as_int();
                }
                Value.Int(prod)
            }

            // 특수 형태: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(&**cond, env).is_truthy() { eval(&**t, env) }
                else                              { eval(&**f, env) }
            }

            // 특수 형태: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(&**bindings, &**body, env)
            }

            // 특수 형태: (lambda (x ...) body)
            [op, param_list, body] if is_symbol(op, &"lambda") => {
                let mut params = List.new();
                if let Expr.List(ps) = &**param_list {
                    for p in ps.iter() {
                        if let Expr.Symbol(name) = &**p {
                            params.push(name.clone());
                        }
                    }
                }
                Value.Function {
                    params,
                    body: body.clone(),
                    captured_env: env.snapshot(),
                }
            }

            // 함수 호출:
            [func, args @ ..] => eval_call(&**func, args, env),
        }

        // 레코드 패턴 — Lambda 필드 매칭:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}

fn main() {
    let source = "(let ((x 5) (y 10)) (* x y))";
    let mut cursor = TokenCursor.new(lex(&source));
    let ast = parse(&mut cursor).unwrap();
    let mut env = Env.new();
    let result = eval(&ast, &mut env);
    print(f"result = {result.as_int()}");    // result = 50
}
```

**슬라이스 패턴**: `[op, rest @ ..]`는 첫 번째 원소를 `op`에 바인딩하고
나머지를 `rest`라는 이름의 슬라이스로 바인딩합니다. **`rest @ ..`**은
`@`-바인딩 형태로, 그렇지 않으면 익명인 `..` 나머지 부분에 이름을 부여합니다
(Verum에서는 축약형 `[op, ..rest]`도 허용합니다).

**레코드 패턴**: `Expr.Lambda { params, body }`는 레코드 배리언트의
필드들을 구조 분해합니다.

## 6단계 — `is` 연산자와 타입 테스트 패턴 {#step-6-the-is-operator-and-type-test-patterns}

Verum의 `is` 연산자는 전체 `match`를 작성하지 않고도 패턴을 간결하게
검사할 수 있는 방법입니다:

```verum
fn is_special_form(e: &Expr) -> Bool {
    if let Expr.List(items) = e {
        if items.len() > 0 {
            if let Expr.Symbol(name) = &*items[0] {
                return name is "if" | "let" | "lambda" | "+";
            }
        }
    }
    false
}
```

불리언 패턴 검사에는 `is`를 사용하십시오(`is` 패턴 내부에서 도입된 바인딩은
`if`/`while` 조건문 밖의 `&&`를 넘어 전파되지 않으므로, 구조 분해된 페이로드가
필요할 때는 `if let` 또는 `match`를 사용하십시오).

타입 테스트 패턴은 컴파일 타임 타입으로 값을 좁힙니다:

```verum
fn describe_typed<T>(v: T) -> Text {
    match v {
        v is Int         => f"int {v}",       // v가 Int로 좁혀짐
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## 7단계 — `if let`과 `while let` {#step-7-if-let-and-while-let}

단일 배리언트 검사를 위한 구문입니다:

```verum
// 매치될 경우 구조 분해:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// 매치되는 동안 루프 실행:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// 다중 바인딩 검사를 위해 &&로 연쇄 연결:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

`ref` 바인딩은 성공한 분기에서 사용할 수 있도록 선택된 페이로드를 대여합니다.
대상(subject)이 쓰기를 허용하는 경우 `ref mut`를 사용하십시오. 연쇄 내의
각 가드는 앞선 성공 가드에서 생성된 바인딩을 볼 수 있습니다. 가드가
실패하면 실행 흐름은 외부 바인딩과 가드 평가 중에 이미 수행된 이동(move)을
유지한 채 `else`로 진입합니다.

## 8단계 — 반박 가능한 바인딩을 위한 `let else` {#step-8-let-else-for-refutable-bindings}

패턴이 **반드시** 매치되어야 하며 그렇지 않으면 함수를 계속 진행할 수
없을 때 사용합니다:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // 아래에서는 원소가 정확히 4개이며 cond/t/f로 바인딩되었음이 보장됩니다.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else`는 `else` 블록이 반드시 **발산(diverge)**(return, panic,
continue, break)해야 합니다.

## 9단계 — 액티브 패턴 {#step-9-active-patterns}

사용자 정의 패턴입니다:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;
pattern Even_Positive(n: Int) -> Bool = n > 0 && n % 2 == 0;

fn describe(v: Value) -> Text {
    match v {
        Value.Int(Even_Positive()) => "positive even",
        Value.Int(Even())          => "even",
        Value.Int(_)               => "odd",
        _                          => "non-integer",
    }
}
```

액티브 패턴에 대한 전체 설명은 [language/active-patterns](/ko/docs/language/active-patterns)를
참고하십시오.

## 10단계 — 망라성 검사(Exhaustiveness) {#step-10-exhaustiveness}

이 합 타입에 대해 컴파일러는 `match`가 모든 배리언트를 빠짐없이 다루는지
검사합니다. 분기를 하나 제거해 보겠습니다:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // Token.SymTok 누락
    }
}
```

```bash
$ verum check
error<E0601>: non-exhaustive patterns: `SymTok(_)` not covered
  --> src/main.vr:2:5
   │
 2 │     match t {
   │     ^
```

## 완성한 것 {#what-you-built}

모든 패턴 형태를 활용하는 작은 인터프리터를 완성했습니다:

- **배리언트 패턴**: `Token.IntTok(n)`.
- **Or-패턴**: `' ' | '\t' | '\n' | '\r'`.
- **범위 패턴**: `'0'..='9'`.
- **가드**: `c if !c.is_whitespace()`.
- **와일드카드**: `_`.
- **슬라이스 패턴**: `[op, rest @ ..]`.
- **레코드 패턴**: `Expr.Lambda { params, body }`.
- **`@` 바인딩**: `rest @ ..`.
- **타입 테스트 패턴**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **`if let` 연쇄**: `if let A = x && let B = y && …`.
- **액티브 패턴**: `Even()`, `Even_Positive()`.

## 다음으로 읽을거리 {#where-to-go-next}

- **[language/patterns](/ko/docs/language/patterns)** — 규범적 패턴 문법.
- **[language/active-patterns](/ko/docs/language/active-patterns)** —
  사용자 정의 패턴 매처.
- **[language/destructuring](/ko/docs/language/destructuring)** —
  `let`, 대입, 매개변수에서의 구조 분해.
- **[tutorials/parser](/ko/docs/tutorials/parser)** — 더 큰 콤비네이터
  파서(자연스러운 다음 단계).
