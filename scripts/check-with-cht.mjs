/**
 * Converts the example forms with the real cht-conf tool, to prove the exports are valid CHT forms.
 * Needs Python 3.10+. Set CHT_CONF to a local cht-conf checkout to avoid downloading it.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { buildFiles } from '../src/lib/export.ts';
import { TEMPLATES } from '../src/lib/templates.ts';
import { kitchenSink } from '../tests/sample.ts';

const keep = process.argv[2];
const project = keep ?? mkdtempSync(join(tmpdir(), 'cht-form-builder-'));
const [command, ...args] = process.env.CHT_CONF
  ? ['node', join(process.env.CHT_CONF, 'src/bin/index.js')]
  : ['npx', '--yes', '--package=cht-conf@6.7.0', 'cht'];

try {
  const ids = [];
  for (const input of [kitchenSink(), ...TEMPLATES.map(t => t.create())]) {
    const { form, files } = buildFiles(input);
    ids.push(form.formId);
    for (const [path, bytes] of Object.entries(files)) {
      mkdirSync(dirname(join(project, path)), { recursive: true });
      writeFileSync(join(project, path), bytes);
    }
  }
  writeFileSync(join(project, 'package.json'), '{"name":"check","version":"1.0.0"}');
  const { stdout, stderr } = await promisify(execFile)(
    command, [...args, '--skip-dependency-check', '--skip-git-check', 'convert-app-forms'], { cwd: project });
  const problems = (stdout + stderr).split('\n').filter(l => /WARN|ERROR/.test(l));
  for (const id of ids) {
    const xml = join(project, 'forms/app', `${id}.xml`);
    if (!existsSync(xml) || !readFileSync(xml, 'utf8').includes(`id="${id}"`)) {
      problems.push(`${id}: no XForm was produced`);
    }
  }
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`cht-conf converted ${ids.length} forms without warnings: ${ids.join(', ')}`);
  }
} catch (e) {
  console.error(e.stdout ?? '', e.stderr ?? '', e.message);
  process.exitCode = 1;
} finally {
  if (!keep) {
    rmSync(project, { recursive: true, force: true });
  }
}
