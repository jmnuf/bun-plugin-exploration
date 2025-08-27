import { compile } from './transformer';

Bun.plugin({
  name: 'eifu',

  setup(build) {

    build.onLoad({ filter: /\.eif$/ }, async ({ path }) => {
      const result = await compile(path);
      if (!result.ok) {
        console.error(result.error);
        throw new Error('Compilation of eifu failed');
      }
      const contents = result.value;

      return {
        loader: 'tsx',
        contents,
      };
    });
  },

});
