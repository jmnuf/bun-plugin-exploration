import { Result, type SourceLocation } from './utils';
import { SimpLexer, LexerTokenKind, type LexerToken, type LexerTokensMap } from './lexer';

export interface ParserNodesMap {
  VarDecl: {
    T: 'var_decl';
    loc: SourceLocation;
    name: string;
    constant: boolean;
    init: ParserNode | null;
  };

  FuncDecl: {
    T: 'fn_decl';
    loc: SourceLocation;
    name: string;
    args: Array<{ T: 'arg_decl'; name: string; typing: string; }>
    returns: string;
    body: ParserNode[];
  };

  Identifier: {
    T: 'ident';
    loc: SourceLocation;
    ident: string;
  };

  FuncCall: {
    T: 'fn_call';
    loc: SourceLocation;
    name: string;
    args: ParserNode[];
  };

  StrLit: {
    T: 'string';
    loc: SourceLocation;
    value: string;
  };

  NumLit: {
    T: 'number';
    loc: SourceLocation;
    value: number;
  };

  Returns: {
    T: 'return';
    loc: SourceLocation;
    expr: Exclude<ParserNode, { T: 'return' }>;
  };
}

export type ParserNode = ParserNodesMap[keyof ParserNodesMap];

export const ParserNodeKind = Object.freeze({
  VarDecl: 'var_decl',
  FuncDecl: 'fn_decl',
  Identifier: 'ident',
  FuncCall: 'fn_call',
  NumLit: 'number',
  StrLit: 'string',
  Returns: 'return',
} as const satisfies { [K in keyof ParserNodesMap]: ParserNodesMap[K]['T'] });

export class SimpParser {
  private base_dir: string;
  private input_file: string;
  private program: ParserNode[];
  private lexer: SimpLexer;

  constructor(base_dir: string, input_file: string, l: SimpLexer) {
    this.base_dir = base_dir;
    this.input_file = input_file;
    this.program = [];
    this.lexer = l;
    this.parse = this.parse.bind(this);
  }

  private fmt = (loc: Omit<SourceLocation, 'file'> & { file?: string }, ...msg: [string, ...any[]]): string => {
    const file = loc.file ?? this.input_file;
    const loc_prefix = `${file}:${loc.line}:${loc.column}: `;
    return loc_prefix + msg.join(' ');
  }
  private fmt_lex_error = (error: { loc: LexerToken['loc']; message: string; }): string => this.fmt(error.loc, error.message);

  *parse(): Generator<ParserNode, Result<ParserNode[], string>> {
    const l = this.lexer;
    while (!l.is_done()) {
      const lex_result = l.peek();
      if (!lex_result.ok) return Result.Err(this.fmt_lex_error(lex_result.error));
      const tok = lex_result.value;
      if (tok.T == LexerTokenKind.EOF) break;

      const result = this.parse_stmt();
      if (!result.ok) {
        // console.log(this.program);
        return result;
      }
      const node = result.value;
      yield node;
      this.program.push(node);
    }

    return Result.Ok(this.program);
  }

  private parse_decl(idnt_s: string, idnt_loc: LexerToken['loc']): Result<ParserNodesMap['VarDecl'] | ParserNodesMap['FuncDecl'], string> {
    const name = idnt_s;
    const l = this.lexer;
    let tok_result = l.next();

    if (!tok_result.ok) return Result.Err(this.fmt_lex_error(tok_result.error));
    let tok = tok_result.value;
    if (tok.T != LexerTokenKind.DoubleColon && tok.T != LexerTokenKind.ColonEqual) {
      return Result.Err(this.fmt(tok.loc, 'Declaration must be done with either `::` or `:=` operators'));
    }
    const constant = tok.T == LexerTokenKind.DoubleColon;
    const expr_result = this.parse_expr();
    if (!expr_result.ok) return expr_result;
    const expr = expr_result.value;
    if (constant && expr.T === 'fn_decl') {
      expr.name = idnt_s;
    }
    tok_result = l.next();
    if (!tok_result.ok) return Result.Err(this.fmt_lex_error(tok_result.error));
    tok = tok_result.value;
    if (tok.T != LexerTokenKind.Semicolon) {
      let error = this.fmt(tok.loc, 'Declaration must end with a semicolon');
      error += '\n';
      error += this.fmt(idnt_loc, 'Declaration starts here');
      return Result.Err(error);
    }

    return Result.Ok({
      T: 'var_decl',
      loc: { file: this.input_file, line: idnt_loc.line, column: idnt_loc.column, },
      name,
      constant,
      init: expr,
    });
  }

  private parse_expr(): Result<Exclude<ParserNode, { T: 'var_decl' | 'return' }>, string> {
    const l = this.lexer;
    let tok_result = l.next();
    // console.log('[DEBUG] Parsing expression', (tok_result as any).value);
    if (!tok_result.ok) return Result.Err(this.fmt(tok_result.error.loc, tok_result.error.message));
    let tok = tok_result.value;

    if (tok.T == LexerTokenKind.Number) {
      return Result.Ok({
        T: 'number',
        loc: Object.assign(l.get_loc(), { file: this.input_file }),
        value: tok.n,
      });
    }

    if (tok.T == LexerTokenKind.String) {
      const loc = l.get_loc();
      return Result.Ok({
        T: 'string',
        loc: { file: this.input_file, line: loc.line, column: loc.column, },
        value: tok.s,
      });
    }

    if (tok.T === LexerTokenKind.Identifier) {
      const ident = tok;
      tok_result = l.peek();
      if (!tok_result.ok) return Result.Err(this.fmt_lex_error(tok_result.error));
      tok = tok_result.value;
      if (tok.T != LexerTokenKind.OpenParen) {
        return Result.Ok({
          T: 'ident',
          loc: { file: this.input_file, line: tok.loc.line, column: tok.loc.column, },
          ident: ident.s,
        });
      }
      // console.log('[DEBUG] Parsing function call');

      l.next();
      const args: ParserNode[] = [];
      while (tok.T != LexerTokenKind.CloseParen) {
        if (tok.T == LexerTokenKind.Symbol && tok.s == ',') l.next();
        // console.log('[DEBUG] Parsing argument for function call');
        const expr_result = this.parse_expr();
        // console.log('[DEBUG] Argument for function call', (expr_result as any).value);
        if (!expr_result.ok) return expr_result;
        const expr = expr_result.value;
        args.push(expr);

        tok_result = l.peek();
        if (!tok_result.ok) return Result.Err(this.fmt_lex_error(tok_result.error));
        tok = tok_result.value;
        if (tok.T == LexerTokenKind.EOF) return Result.Err(this.fmt(ident.loc, 'Unexpected EOF while parsing function call'));
        if ((tok.T != LexerTokenKind.Symbol || tok.s != ',') && tok.T != LexerTokenKind.CloseParen) {
          return Result.Err(this.fmt(tok.loc, 'Unexpected ' + tok.T + ' between function call arguments. Expected `,` or `)`'));
        }
      }
      l.next();
      // console.log('[DEBUG] Parsed arguments for call:', args);
      return Result.Ok({
        T: 'fn_call',
        loc: { file: this.input_file, line: tok.loc.line, column: tok.loc.column },
        name: ident.s,
        args,
      });
    }

    if (tok.T == LexerTokenKind.KeywordFn) {
      return this.parse_fn_decl('', Object.assign({ file: this.input_file }, tok.loc));
    }

    return Result.Err(this.fmt(tok.loc, `Don't know how to parse expression from token: ${JSON.stringify(tok)}`));
  }

  parse_stmt(): Result<ParserNode, string> {
    const l = this.lexer;

    let lex_result = l.peek();
    if (!lex_result.ok) return Result.Err(this.fmt_lex_error(lex_result.error));
    let tok = lex_result.value;
    // console.log('[DEBUG] parsing statement token:', tok);
    if (tok.T == LexerTokenKind.KeywordReturn) {
      const ret_tok = l.next().unwrap();
      // console.log('[DEBUG] parsing statement return token:', ret_tok);
      const expr_result = this.parse_expr();
      if (!expr_result.ok) return expr_result;
      const expr = expr_result.value;
      const exp = this.expect_token_kind(LexerTokenKind.Semicolon, 'Missing semicolon');
      if (!exp.ok) return exp;
      // console.log('[DEBUG] Parsed statement:', { T: 'return', expr, });
      // console.log('[DEBUG] Next token:', l.peek().unwrap());
      return Result.Ok({
        T: 'return',
        loc: { file: this.input_file, line: ret_tok.loc.line, column: ret_tok.loc.column, },
        expr,
      });
    }

    let expr_result = this.parse_expr();
    if (!expr_result.ok) return expr_result;
    let expr = expr_result.value;

    if (expr.T != 'ident') {
      const exp = this.expect_token_kind(LexerTokenKind.Semicolon, 'Missing semicolon');
      if (!exp.ok) return exp;
      return Result.Ok(expr);
    }

    lex_result = l.peek();
    if (!lex_result.ok) return Result.Err(this.fmt_lex_error(lex_result.error));
    tok = lex_result.value;
    if (tok.T == LexerTokenKind.ColonEqual || tok.T == LexerTokenKind.DoubleColon) {
      return this.parse_decl(expr.ident, expr.loc);
    }
    const exp = this.expect_token_kind(LexerTokenKind.Semicolon, 'Missing semicolon');
    if (!exp.ok) return exp;
    return Result.Ok(expr);
  }

  parse_fn_decl(name: string, loc: SourceLocation): Result<ParserNodesMap['FuncDecl'], string> {
    const l = this.lexer;
    let expect_result: Result<LexerToken, string>;

    expect_result = this.expect_token_kind(LexerTokenKind.OpenParen, 'Expected open parenthesis at start of function declaration');
    if (!expect_result.ok) return expect_result;

    const args: ParserNodesMap['FuncDecl']['args'] = [];

    {
      let lex_result = l.peek();
      if (!lex_result.ok) return Result.Err(this.fmt_lex_error(lex_result.error));
      let tok = lex_result.value;
      while (tok.T != LexerTokenKind.CloseParen) {
        if (tok.T == LexerTokenKind.Symbol && tok.s == ',') l.next();

        let expected = this.expect_token_kind(LexerTokenKind.Identifier, 'Argument name is not a valid identifier name');
        if (!expected.ok) return expected;
        const name = expected.value.s;

        expected = this.expect_token_kind(LexerTokenKind.Colon, 'Argument type must be specified after a `:` symbol') as any;
        if (!expected.ok) return expected;

        expected = this.expect_token_kind(LexerTokenKind.Identifier, 'Argument type must be a valid identifier');
        if (!expected.ok) return expected;
        const typing = expected.value.s;

        args.push({ T: 'arg_decl', name, typing });

        lex_result = l.peek();
        if (!lex_result.ok) return Result.Err(this.fmt_lex_error(lex_result.error));
        tok = lex_result.value;
        if (tok.T == LexerTokenKind.EOF) return Result.Err(this.fmt(loc, 'Unexpected EOF while parsing function arguments'));
        if ((tok.T == LexerTokenKind.Symbol && tok.s == ',') || tok.T == LexerTokenKind.CloseParen) continue;
        return Result.Err(this.fmt(tok.loc, 'Unexpected ' + tok.T + '. Expected `,` or `)`'));
      }
    }

    expect_result = this.expect_token_kind(LexerTokenKind.CloseParen, 'Expected closing parenthesis ending function declaration arguments');
    if (!expect_result.ok) return expect_result;

    expect_result = this.expect_token_kind(LexerTokenKind.Arrow, 'Expected arrow `->` for declaring function return type');
    if (!expect_result.ok) return expect_result;

    expect_result = this.expect_token_kind(LexerTokenKind.Identifier, 'Expected function return type');
    if (!expect_result.ok) return expect_result;
    const returns = (expect_result.value as LexerTokensMap['Identifier']).s;

    let lex_result = l.peek();
    if (!lex_result.ok) return Result.Err(this.fmt_lex_error(lex_result.error));

    let tok = lex_result.value;
    if (tok.T === LexerTokenKind.OpenBrace) {
      l.next();
      let body: ParserNode[] = [];
      while (tok.T !== LexerTokenKind.CloseBrace) {
        const stmt_result = this.parse_stmt();
        if (!stmt_result.ok) return stmt_result;
        const stmt = stmt_result.value;
        body.push(stmt);

        lex_result = l.peek();
        if (!lex_result.ok) return Result.Err(this.fmt_lex_error(lex_result.error));
        tok = lex_result.value;
        if (tok.T == LexerTokenKind.EOF) return Result.Err(this.fmt(tok.loc, 'Unexpected EOF while parsing function body'));
        // console.log('[DEBUG] Peeked token for statement', tok);
      }
      l.next();

      return Result.Ok({
        T: 'fn_decl',
        name, loc,
        args, body,
        returns,
      });
    }

    // console.log('[DEBUG] Parsing inline function', tok);

    const result = this.parse_expr();
    if (!result.ok) return result;

    const expr = result.value;
    const ret: ParserNodesMap['Returns'] = {
      T: 'return',
      loc: expr.loc,
      expr: expr,
    };

    return Result.Ok({
      T: 'fn_decl',
      name, loc,
      args,
      body: [ret],
      returns,
    });
  }

  expect_token_kind<Kind extends LexerToken['T']>(T: Kind, msg: string): Result<Extract<LexerToken, { T: Kind }>, string> {
    const result = this.lexer.next();
    if (!result.ok) return Result.Err(this.fmt_lex_error(result.error));
    const tok = result.value;
    if (tok.T !== T) {
      return Result.Err(this.fmt(tok.loc, 'Unexpected `' + tok.T + '`.', msg));
    }
    return Result.Ok(tok as any);
  }

  static program(base_dir: string, input_file: string, l: SimpLexer) {
    const p = new SimpParser(base_dir, input_file, l);
    const it = p.parse();
    let step = it.next();
    while (!step.done) {
      step = it.next();
    }
    return step.value;
  }
}

