import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const PROJECT_ROOT = join(import.meta.dirname, '..', '..');
const SRC_DIR = join(PROJECT_ROOT, 'src');
const ASSETS_DIR = join(PROJECT_ROOT, 'dist', 'assets');
const ICON_REF_PATTERN = /\bi-(heroicons|lucide)-([a-z0-9][a-z0-9-]*)/g;
const TEMPLATE_PAYLOAD_PATTERN = /JSON\.parse\(`((?:\\[\s\S]|[^`\\])*)`\)/g;

interface IconCollection {
  prefix: string;
  icons?: Record<string, unknown>;
  aliases?: Record<string, unknown>;
}

function collectSourceFiles(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(fullPath, files);
    } else if (
      /\.(vue|ts)$/.test(entry.name) &&
      !entry.name.endsWith('.spec.ts')
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractIconRefs(files: string[]): Set<string> {
  const refs = new Set<string>();
  for (const file of files) {
    const code = readFileSync(file, 'utf-8');
    for (const match of code.matchAll(ICON_REF_PATTERN)) {
      refs.add(`${match[1]}:${match[2]}`);
    }
  }
  return refs;
}

function untemplateLiteral(raw: string): string {
  let result = '';
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    if (char !== '\\') {
      result += char;
      continue;
    }
    if (index + 1 >= raw.length) {
      result += '\\';
      break;
    }
    const escaped = raw[++index];
    switch (escaped) {
      case '\\':
        result += '\\';
        break;
      case '`':
        result += '`';
        break;
      case '$':
        result += '$';
        break;
      case 'n':
        result += '\n';
        break;
      case 't':
        result += '\t';
        break;
      case 'r':
        result += '\r';
        break;
      case 'b':
        result += '\b';
        break;
      case 'f':
        result += '\f';
        break;
      case 'v':
        result += '\v';
        break;
      default:
        result += escaped;
        break;
    }
  }
  return result;
}

function parseBundledIcons(assetsDir: string): Set<string> {
  const bundled = new Set<string>();
  const entryFile = readdirSync(assetsDir).find((name) =>
    /^index-.*\.js$/.test(name),
  );
  if (!entryFile) {
    return bundled;
  }
  const bundle = readFileSync(join(assetsDir, entryFile), 'utf-8');
  for (const match of bundle.matchAll(TEMPLATE_PAYLOAD_PATTERN)) {
    const rawPayload = match[1];
    if (!rawPayload.includes('"prefix"')) {
      continue;
    }
    const collections = JSON.parse(
      untemplateLiteral(rawPayload),
    ) as IconCollection[];
    for (const collection of collections) {
      for (const name of Object.keys(collection.icons ?? {})) {
        bundled.add(`${collection.prefix}:${name}`);
      }
      for (const name of Object.keys(collection.aliases ?? {})) {
        bundled.add(`${collection.prefix}:${name}`);
      }
    }
  }
  return bundled;
}

describe.skipIf(!existsSync(ASSETS_DIR))('icon bundling', () => {
  it('bundles every heroicons and lucide icon referenced in src', () => {
    const refs = extractIconRefs(collectSourceFiles(SRC_DIR));
    const bundled = parseBundledIcons(ASSETS_DIR);
    const missing = [...refs].filter((ref) => !bundled.has(ref));

    expect(bundled.size).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
