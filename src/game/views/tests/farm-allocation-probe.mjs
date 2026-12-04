// Instrument only this child process. Count allocation expressions as they execute, even for discarded temporaries.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseAst } from 'vite';

const constructors = new Set(['ArrayExpression', 'ObjectExpression', 'NewExpression', 'ArrowFunctionExpression', 'FunctionExpression']);
const allocatingMethods = new Set(['map', 'filter', 'slice', 'splice', 'concat', 'flat', 'flatMap', 'sort', 'entries', 'keys', 'values', 'from', 'of', 'clone', 'subarray', 'getBoundingClientRect', 'push', 'unshift', 'join', 'split', 'toFixed', 'querySelectorAll']);
const transpiler = new Bun.Transpiler({ loader: 'ts' });
let measuring = false;
export function measure(run) {
  measuring = true;
  try { run(); } finally { measuring = false; }
}
globalThis.__farmAlloc = site => { if (measuring) throw Error('Farm allocated at ' + site); };

Bun.plugin({
  name: 'farm allocation probe',
  setup(build) {
    build.onLoad({ filter: /(?:features\/farmland\/[^/]+|views\/(?:world-(?:farmland|crops|machines)\.view|ui-farms\.view|core-actors\.view|world-label-layout)|farm\/lamp-blocks)\.ts$/ }, ({ path }) => {
      const source = transpiler.transformSync(readFileSync(path, 'utf8'));
      const edits = [];
      function mark(node) {
        const line = source.slice(0, node.start).split('\n').length;
        const site = basename(path) + ':' + line + ' ' + source.slice(node.start, node.end).split('\n')[0].slice(0, 65);
        edits.push([node.start, '(__farmAlloc(' + JSON.stringify(site) + '),'], [node.end, ')']);
      }
      function visit(n, parent) {
        if (!n?.type) return;
        if (constructors.has(n.type) && !(parent?.type === 'Property' && (parent.method || parent.kind !== 'init')))
          mark(n);
        if (n.type === 'TemplateLiteral' && n.expressions.length && parent?.type !== 'TaggedTemplateExpression') mark(n);
        if (n.type === 'CallExpression' && allocatingMethods.has(n.callee.property?.name)) mark(n);
        if (n.type === 'ForOfStatement') mark(n.right);
        for (const v of Object.values(n)) {
          if (Array.isArray(v)) { for (const c of v) visit(c, n); }
          else if (v?.type) visit(v, n);
        }
      }
      visit(parseAst(source));
      let result = source;
      for (const [at, text] of edits.sort((a, b) => b[0] - a[0])) result = result.slice(0, at) + text + result.slice(at);
      return { contents: result, loader: 'js' };
    });
  },
});
