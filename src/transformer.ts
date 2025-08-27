import path from 'node:path';
import { Result } from './utils';
import { ParserNodeKind, SimpParser, type ParserNode, type ParserNodesMap } from './parser';
import { SimpLexer } from './lexer';

const base_funcs: Record<string, (args: ParserNodesMap['FuncCall']['args']) => string> = {
  string_concat: (args: ParserNodesMap['FuncCall']['args']) => {
    if (args.length == 0) return '""';
    if (args.length == 1) return to_ts_code(args[0]!);
    if (args.every(n => n.T == 'string')) {
      const str = args.reduce((acc, node) => {
        return acc + node.value;
      }, '');
      return JSON.stringify(str);
    }
    return '(' + args.map(to_ts_code).join(' + ') + ')';
  },

  vec2: (args: ParserNodesMap['FuncCall']['args']) => {
    if (args.length == 0) return JSON.stringify({ x: 0, y: 0 });
    if (args.length == 1) {
      const arg = to_ts_code(args[0]);
      let buf = '{';
      buf += '"x":' + arg;
      buf += ',';
      buf += '"y":' + arg;
      buf += '}';
      return buf;
    }
    const arg0 = to_ts_code(args[0]);
    const arg1 = to_ts_code(args[1]);
    let buf = '{';
    buf += '"x":' + arg0;
    buf += ',';
    buf += '"y":' + arg1;
    buf += '}';
    return buf;
  },

  dist_vec2: (args: ParserNodesMap['FuncCall']['args']) => {
    const a0 = to_ts_code(args[0]);
    const a1 = to_ts_code(args[1]);
    return 'Math.sqrt(sqr_dist_vec2(' + a0 + ', ' + a1 + '))';
  },
};

function to_ts_code(node: null | undefined | ParserNode | ParserNodesMap['FuncDecl']['args'][number]): string {
  if (node == null) return '';

  switch (node.T) {
    case 'string':
      return JSON.stringify(node.value);
    case 'number':
      return JSON.stringify(node.value);
    case 'ident':
      return node.ident;
    case 'fn_call': {
      const func = base_funcs[node.name];
      if (func) return func(node.args);
      return node.name + '(' + node.args.map(to_ts_code).join(', ') + ')';
    }
    case 'arg_decl':
      return node.name + ': ' + node.typing;
    case 'return':
      return 'return' + (node.expr ? [' ', to_ts_code(node.expr)].join('') : '');
    case 'var_decl': {
      const decl_kword = node.constant ? 'const' : 'let';
      const name = node.name;
      if (node.init) {
        return [decl_kword, name, '=', to_ts_code(node.init)].join(' ');
      }
      return decl_kword + ' ' + name;
    }
    case 'fn_decl': {
      let buf = '(';
      buf += node.args.map(to_ts_code).join(', ');
      buf += '): ' + node.returns + ' => ';
      if (node.body.length == 1 && node.body[0]!.T == 'return' && node.body[0]!.expr) {
        buf += to_ts_code(node.body[0]!.expr);
      } else if (node.body.length > 0) {
        buf += '{';
        buf += node.body.map(n => '  ' + to_ts_code(n) + ';').join('\n');
        buf += '}';
      } else {
        buf += '{}';
      }
      return buf;
    }
  }
}

function prelude(write: (data: string) => any) {
  write('function sqr_dist_vec2(a, b) {\n');
  write('    if ((typeof a != "object" || a == null) || (typeof b != "object" || b == null)) throw new TypeError("Arguments to sqr_dist_vec2 must be vector2 objects");\n');
  write('    const x = b.x - a.x;\n');
  write('    const y = b.y - a.y;\n');
  write('    if (x == 0 && y == 0) return 0;\n');
  write('    return (x*x) + (y*y);\n');
  write('}\n');
}

export async function compile(input: string): Promise<Result<string, string>> {
  const dir = path.dirname(input);
  const name = path.basename(input);
  const content = await Bun.file(input).text();
  const result = SimpParser.program(dir, name, new SimpLexer(content));
  if (!result.ok) {
    return result;
  }


  let buf = '';
  const write = (data: string) => {
    buf += data;
    return data.length;
  }

  prelude(write);

  for (const n of result.value) {
    if (buf.length != 0) write('\n');
    if (n.T == ParserNodeKind.VarDecl) {
      write('export ');
      write(to_ts_code(n));
      write(';');
      continue;
    }
    console.warn('[DEBUG] Skipping over node kind:', n.T);
  }

  return Result.Ok(buf);
}

