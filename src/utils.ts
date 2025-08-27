
export type Result<T, E> = { ok: true; value: T; unwrap(): T; } | { ok: false; error: E; unwrap(): never; };
export const Result = Object.freeze({
  Ok<T, E>(value: T): Result<T, E> {
    return {
      ok: true,
      value,
      unwrap: () => value,
    };
  },
  Err<T, E>(error: E): Result<T, E> {
    return {
      ok: false,
      error,
      unwrap() {
        throw new Error('Unwrapping Error Result', { cause: error });
      },
    };
  },
} as const);


export type SourceLocation = {
  file: string;
  line: number;
  column: number;
};

export function comp_log(lvl: 'ERROR' | 'WARN' | 'INFO', loc: SourceLocation, ...data: [any, ...any[]]) {
  const log_prefix = `${loc.file}:${loc.line}:${loc.column}: [${lvl}]`;
  switch (lvl) {
    case 'ERROR':
      console.error(log_prefix, ...data);
      break;
    case 'WARN':
      console.warn(log_prefix, ...data);
      break;
    case 'INFO':
      console.log(log_prefix, ...data);
      break;
  }
}

