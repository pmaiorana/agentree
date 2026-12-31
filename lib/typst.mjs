// Runs Typst, the program that turns the booklet into a PDF. Uses the first of these the computer has:
// the typst command, the typst Python package, or uv (which downloads the package the first time).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../tools/typst_pdf.py', import.meta.url));
const PACKAGE = 'typst==0.15.2'; // for uv: a version the template is tested with

const works = (cmd, ...args) => spawnSync(cmd, args, { stdio: 'ignore' }).status === 0;

// Returns the command and its first arguments, or null. offline: leave out uv.
export function findTypst({ offline = false } = {}) {
  if (works('typst', '--version')) return ['typst'];
  for (const py of ['python3', 'python', 'py']) if (works(py, '-c', 'import typst')) return [py, SCRIPT];
  if (!offline && works('uv', '--version')) return ['uv', 'run', '--quiet', '--no-project', '--with', PACKAGE, 'python', SCRIPT];
  return null;
}

export function compile(root, main, out, found = findTypst()) {
  if (!found) throw new Error('Making the PDF needs Typst. Install it one of these ways:\n  python3 -m pip install typst\n  or the typst command (https://github.com/typst/typst#installation)\n  or uv (https://docs.astral.sh/uv/)');
  const [cmd, ...args] = found;
  const r = spawnSync(cmd, cmd === 'typst' ? ['compile', '--root', root, main, out] : [...args, root, main, out], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Typst could not make the PDF:\n${(r.stderr || r.error?.message || '').trim()}`);
}
