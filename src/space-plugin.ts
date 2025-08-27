
Bun.plugin({
  name: 'space-json',
  setup(bld) {

    bld.onLoad({ filter: /\.json\.space$/ }, async ({ path }) => {
      const base_contents = await Bun.file(path).text();
      const data: unknown = JSON.parse(base_contents);
      const base_load_cfg = { loader: 'json', contents: base_contents } as const;

      if (Array.isArray(data)) return base_load_cfg;
      if (typeof data != 'object' || !data) return base_load_cfg;
      if (!('size' in data) || typeof data.size != 'object' || !data.size) return base_load_cfg;
      if (!('w' in data.size) || !('h' in data.size) || typeof data.size.w != 'number' || typeof data.size.h != 'number') return base_load_cfg;
      if (!('data' in data) || !Array.isArray(data.data) || data.data.some(x => x !== 0 && x !== 1)) return base_load_cfg;

      const sb = { data: '', append: (...args: any[]) => { sb.data += args.map(String).join(''); } };

      sb.append('type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };');
      sb.append('type Vec2 = { x: number; y: number };');
      sb.append('const data = ', JSON.stringify(data.data), ';\n');
      sb.append('const space = {\n');
      sb.append('    get width() { return ', data.size.w, '; },\n');
      sb.append('    get height() { return ', data.size.h, '; },\n');
      sb.append('    get size() { return ', JSON.stringify(data.size), '; },\n');
      sb.append('    get(x: number, y: number): 0 | 1 | undefined {\n');
      sb.append('        if (x < 0 || x >= space.size.w) return undefined;\n');
      sb.append('        if (y < 0 || y >= space.size.h) return undefined;\n');
      sb.append('        const idx = x + y * space.size.w;\n');
      sb.append('        if (idx >= data.length) return undefined;\n');
      sb.append('        return data[idx];\n');
      sb.append('    },\n');
      sb.append('    set(x: number, y: number, val: 0 | 1): void {\n');
      sb.append('        if (x < 0 || x >= space.size.w) return undefined;\n');
      sb.append('        if (y < 0 || y >= space.size.h) return undefined;\n');
      sb.append('        const idx = x + y * space.size.w;\n');
      sb.append('        if (idx >= data.length) return undefined;\n');
      sb.append('        data[idx] = val;\n');
      sb.append('    },\n');
      sb.append('};');
      sb.append('export default space;');

      const contents = sb.data;
      return {
        loader: 'tsx',
        contents,
      };
    });
  },
});

