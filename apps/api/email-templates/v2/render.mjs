/**
 * Tiny local renderer for the Pinpoint template syntax these emails use:
 *   {{Var.Name}}                       value (throws if the variable is missing: Pinpoint drops the email)
 *   {{#eq Var ''}}A{{else}}B{{/eq}}    A when Var is '', otherwise B (else branch optional)
 * Used by the unit tests and by the PNG render script. Values may be a string or Pinpoint's [string].
 */
const TOKEN = /\{\{\s*(#eq\s+([\w.]+)\s+''|else|\/eq|([\w.]+))\s*\}\}/g;

function parse(src) {
  const root = { type: 'root', yes: [], no: [] };
  const stack = [root];
  let branch = 'yes';
  const branchStack = [];
  let last = 0;
  const cur = () => stack[stack.length - 1];
  const push = (node) => cur()[branch].push(node);
  for (const m of src.matchAll(TOKEN)) {
    if (m.index > last) push({ type: 'text', value: src.slice(last, m.index) });
    last = m.index + m[0].length;
    if (m[2]) {
      const node = { type: 'eq', name: m[2], yes: [], no: [] };
      push(node);
      branchStack.push(branch);
      stack.push(node);
      branch = 'yes';
    } else if (m[1] === 'else') {
      branch = 'no';
    } else if (m[1] === '/eq') {
      stack.pop();
      branch = branchStack.pop();
    } else {
      push({ type: 'var', name: m[3] });
    }
  }
  if (last < src.length) push({ type: 'text', value: src.slice(last) });
  if (stack.length !== 1) throw new Error('Unbalanced {{#eq}} blocks');
  return root;
}

const valueOf = (vars, name) => {
  if (!(name in vars)) throw new Error(`Missing template variable: ${name}`);
  const v = vars[name];
  return String(Array.isArray(v) ? (v[0] ?? '') : (v ?? ''));
};

function run(nodes, vars) {
  let out = '';
  for (const n of nodes) {
    if (n.type === 'text') out += n.value;
    else if (n.type === 'var') out += valueOf(vars, n.name);
    else out += run(valueOf(vars, n.name) === '' ? n.yes : n.no, vars);
  }
  return out;
}

export function renderTemplate(src, vars) {
  return run(parse(src).yes, vars);
}

/** Every variable a template reads (conditions and values). */
export function templateVariables(src) {
  const names = new Set();
  for (const m of src.matchAll(TOKEN)) if (m[2] || m[3]) names.add(m[2] || m[3]);
  return [...names];
}
