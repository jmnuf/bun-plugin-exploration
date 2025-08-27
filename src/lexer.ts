import { Result, type SourceLocation } from './utils';

type Loc = Omit<SourceLocation, 'file'>;

const KEYWORDS = Object.freeze({
  Fn: 'fn',
  If: 'if',
  Else: 'else',
  Return: 'return',
} as const);

type Keyword = (typeof KEYWORDS)[keyof (typeof KEYWORDS)];

export interface LexerTokensMap {
  EOF: {
    T: 'eof';
    loc: Loc;
  };

  String: {
    T: 'string';
    loc: Loc;
    s: string;
  };

  Number: {
    T: 'number';
    loc: Loc;
    is_int: boolean;
    n: number;
  };

  Identifier: {
    T: 'ident';
    loc: Loc;
    s: string;
  };

  Symbol: {
    T: 'sym';
    loc: Loc;
    s: string;
  };

  Semicolon: {
    T: ';';
    loc: Loc;
  };

  Equal: {
    T: '=';
    loc: Loc;
  };

  DoubleEqual: {
    T: '==';
    loc: Loc;
  };

  Arrow: {
    T: 'arrow';
    loc: Loc;
  };

  OpenParen: {
    T: '(';
    loc: Loc;
  };
  CloseParen: {
    T: ')';
    loc: Loc;
  };

  OpenBrace: {
    T: '{';
    loc: Loc;
  };
  CloseBrace: {
    T: '}';
    loc: Loc;
  };

  Colon: {
    T: ':';
    loc: Loc;
  };

  DoubleColon: {
    T: '::';
    loc: Loc;
  };

  ColonEqual: {
    T: ':=';
    loc: Loc;
  };

  KeywordFn: {
    T: 'fn';
    loc: Loc;
  };

  KeywordReturn: {
    T: 'return';
    loc: Loc;
  };

  KeywordIf: {
    T: 'if';
    loc: Loc;
  };
  KeywordElse: {
    T: 'else';
    loc: Loc;
  };

  Directive: {
    T: 'directive';
    loc: Loc;
    name: string;
  };
}

export type LexerToken = LexerTokensMap[keyof LexerTokensMap];

export const LexerTokenKind = Object.freeze({
  EOF: 'eof',
  String: 'string',
  Number: 'number',
  Identifier: 'ident',
  Symbol: 'sym',
  Semicolon: ';',
  Equal: '=',
  DoubleEqual: '==',
  Arrow: 'arrow',
  OpenParen: '(',
  CloseParen: ')',
  OpenBrace: '{',
  CloseBrace: '}',
  Colon: ':',
  ColonEqual: ':=',
  DoubleColon: '::',
  KeywordFn: 'fn',
  KeywordReturn: 'return',
  KeywordIf: 'if',
  KeywordElse: 'else',
  Directive: 'directive',
} as const satisfies { [K in keyof LexerTokensMap]: LexerTokensMap[K]['T'] });

export class SimpLexer {
  private _buf: string;
  private _loc: Loc;
  private _idx: number;

  constructor(buf: string) {
    this._buf = buf;
    this._idx = 0;
    this._loc = {
      line: 1,
      column: 0,
    };
  }

  get_loc() {
    return { ...this._loc };
  }

  is_done() {
    return this._idx >= this._buf.length;
  }

  private is_space(ch: string) {
    return ' \t\r\n'.includes(ch);
  }

  private is_numeric(ch: string) {
    return '0123456789'.includes(ch);
  }

  private is_alphanum(ch: string) {
    return 'abcdefghijklmnopqrstuvwxyz'.includes(ch.toLowerCase()) || this.is_numeric(ch);
  }

  private is_keyword(ident: string): ident is Keyword {
    return Object.values(KEYWORDS).includes(ident as any);
  }

  drop_used() {
    if (this._idx == 0 || this._buf.length == 0) return;
    this._buf = this._buf.slice(this._idx);
    this._idx = 0;
  }

  next(): Result<LexerToken, { message: string; loc: Loc; }> {
    if (this._idx >= this._buf.length) return Result.Ok({ T: 'eof', loc: this.get_loc() });
    let ch = this._buf[this._idx++];
    while (ch !== undefined && this.is_space(ch)) {
      if (ch === '\n') {
        this._loc.column = 0;
        this._loc.line += 1;
      } else {
        this._loc.column += 1;
      }
      ch = this._buf[this._idx++];
    }
    if (!ch) {
      return Result.Ok({
        T: 'eof',
        loc: this.get_loc(),
      });
    }

    let buf = '';
    const loc = this.get_loc();

    if (ch === ';') {
      return Result.Ok({ T: ';', loc, });
    }

    if (ch === '(') {
      return Result.Ok({ T: '(', loc, });
    }
    if (ch === ')') {
      return Result.Ok({ T: ')', loc, });
    }

    if (ch === '{') {
      return Result.Ok({ T: '{', loc, });
    }
    if (ch === '}') {
      return Result.Ok({ T: '}', loc, });
    }

    if (ch === '=') {
      const peek = this._buf[this._idx];
      if (peek === '=') {
        this._idx += 1;
        return Result.Ok({ T: '==', loc, });
      }

      return Result.Ok({ T: '=', loc, });
    }

    if (ch === ':') {
      const peek = this._buf[this._idx];
      if (peek === ':') {
        this._idx += 1;
        return Result.Ok({ T: '::', loc, });
      }
      if (peek === '=') {
        this._idx += 1;
        return Result.Ok({ T: ':=', loc, });
      }

      return Result.Ok({
        T: ':',
        loc,
      });
    }

    if (ch == '\'') {
      const loc = this.get_loc();
      this._loc.column += 1;
      while ((ch = this._buf[this._idx++]) != '`') {
        if (ch == undefined) {
          return Result.Err({
            message: 'Unexpected end of file when parsing string literal',
            loc: this.get_loc(),
          });
        }

        if (ch == '\\') {
          const next = this._buf[this._idx++];
          this._loc.column += 1;
          if (next === undefined) {
            return Result.Err({ message: 'Unexpected end of file when parsing string literal', loc: this.get_loc() });
          }
          switch (next) {
            case '\n': ch = ''; break;
            case 'n': ch = '\n'; break;
            case 'r': ch = '\r'; break;
            case 't': ch = '\t'; break;
          }
        }
        buf += ch;
        if (ch === '\n') {
          this._loc.column = 0;
          this._loc.line += 1;
        } else {
          this._loc.column += 1;
        }
      }
      return Result.Ok({ T: 'string', loc: loc, s: buf, });
    }

    if (ch == '-') {
      const peek = this._buf[this._idx];
      if (peek === undefined) {
        return Result.Ok({ T: 'sym', loc, s: ch, });
      }

      if (peek == '>') {
        this._loc.column += 1;
        this._idx += 1;
        return Result.Ok({ T: 'arrow', loc, });
      }

      if (this.is_numeric(peek)) {
        buf += ch;
        ch = peek;
        this._idx += 1;
      } else {
        return Result.Ok({ T: 'sym', loc, s: ch, });
      }
    }

    if (this.is_numeric(ch)) {
      const loc = this.get_loc();
      let parsed_dot = false;
      while ((ch = this._buf[this._idx++]) !== undefined) {
        if (this.is_numeric(ch)) {
          buf += ch;
          this._loc.column += 1;
          continue;
        }
        if (!parsed_dot && ch != '.') break;
        buf += ch;
        this._loc.column += 1;
        parsed_dot = true;
      }
      if (ch == '\n') {
        this._loc.line += 1;
        this._loc.column = 0;
      }
      const num = Number(buf);
      return Result.Ok({
        T: 'number',
        loc,
        is_int: !parsed_dot,
        n: num,
      });
    }

    let directive = false;
    if (ch === '#') {
      const peek = this._buf[this._idx];
      if (peek === undefined || !this.is_alphanum(ch)) return Result.Ok({ T: 'sym', loc, s: ch, });
      directive = true;
      ch = peek;
      this._idx += 1;
    }

    if (ch == '_' || this.is_alphanum(ch)) {
      while (ch == '_' || this.is_alphanum(ch)) {
        buf += ch;
        this._loc.column += 1;
        ch = this._buf[this._idx++];
        if (ch === undefined) break;
      }
      this._idx--;

      if (!directive && this.is_keyword(buf)) {
        switch (buf) {
          case 'fn': return Result.Ok({ T: 'fn', loc, });
          case 'if': return Result.Ok({ T: 'if', loc, });
          case 'else': return Result.Ok({ T: 'else', loc, });
          case 'return': return Result.Ok({ T: 'return', loc, });
          default:
            throw new Error('Unhandled keyword: ' + buf);
        }
      }

      if (directive) {
        return Result.Ok({ T: 'directive', loc, name: buf, });
      }

      return Result.Ok({ T: 'ident', loc, s: buf, });
    }

    if (ch == ',') {
      return Result.Ok({ T: 'sym', loc, s: ch, });
    }

    return Result.Err({
      message: `Unexpected character ${ch}`,
      loc: this.get_loc(),
    });
  }

  peek() {
    return this.clone().next();
  }

  clone() {
    return new SimpLexer(this._buf.slice(this._idx));
  }
}

