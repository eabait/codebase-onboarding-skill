// validate_diagrams.mjs — Parse-check every Mermaid block in a wiki directory
// using the real Mermaid parser (headless, via jsdom). Rendering is not
// attempted; a diagram that parses here renders in Mermaid-compatible
// viewers (GitHub, CLion, VS Code, ...).
//
// Usage: node validate_diagrams.mjs <wiki_dir_or_file.md>
//
// Exit codes: 0 = all diagrams parse, 1 = at least one parse failure.
// This file must live next to an installed `mermaid` + `jsdom`
// (node_modules/) — scripts/validate_diagrams.py sets that up.

import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
global.Element = dom.window.Element;
global.HTMLElement = dom.window.HTMLElement;
global.SVGElement = dom.window.SVGElement;
global.Node = dom.window.Node;

const mermaid = (await import('mermaid')).default;
mermaid.initialize({ startOnLoad: false, securityLevel: 'loose' });

const target = process.argv[2];
if (!target) {
  console.error('Usage: node validate_diagrams.mjs <wiki_dir_or_file.md>');
  process.exit(2);
}

let files;
if (fs.statSync(target).isDirectory()) {
  files = fs.readdirSync(target).filter(f => f.endsWith('.md')).sort()
    .map(f => path.join(target, f));
} else {
  files = [target];
}

let checked = 0;
let failures = 0;

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const blocks = [...text.matchAll(/```mermaid\n([\s\S]*?)\n```/g)];
  for (let i = 0; i < blocks.length; i++) {
    checked++;
    const def = blocks[i][1];
    try {
      await mermaid.parse(def);
      console.log(`OK    ${path.basename(file)} diagram ${i + 1}`);
    } catch (e) {
      failures++;
      const firstLine = (e.message || '').split('\n')[0];
      const lineNo = firstLine.match(/line (\d+)/)?.[1];
      const badLine = lineNo ? def.split('\n')[Number(lineNo) - 1] : undefined;
      console.log(`FAIL  ${path.basename(file)} diagram ${i + 1}: ${firstLine}`);
      if (badLine !== undefined) console.log(`      line ${lineNo}: ${badLine.trim()}`);
      const token = (e.hash?.loc?.token || e.hash?.token || '').trim();
      if (token) console.log(`      token: ${token.slice(0, 80)}`);
    }
  }
}

if (checked === 0) {
  console.log('No Mermaid diagrams found.');
} else if (failures === 0) {
  console.log(`\nAll ${checked} diagram(s) parse.`);
} else {
  console.log(`\n${failures} of ${checked} diagram(s) failed.`);
}
process.exit(failures ? 1 : 0);
