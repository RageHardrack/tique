import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const NGINX_CONF_PATH = resolve(process.cwd(), 'nginx.conf');
const rawConfig = readFileSync(NGINX_CONF_PATH, 'utf8');
const config = rawConfig.replace(/#.*$/gm, '');

const REQUIRED_HEADERS = [
  'Content-Security-Policy',
  'X-Content-Type-Options',
  'Referrer-Policy',
  'X-Frame-Options',
  'Permissions-Policy',
] as const;

interface Block {
  selector: string;
  body: string;
}

function findBlocks(source: string, selectorPattern: RegExp): Block[] {
  const blocks: Block[] = [];
  const matcher = new RegExp(`${selectorPattern.source}\\s*\\{`, 'g');
  let match: RegExpExecArray | null;
  while ((match = matcher.exec(source)) !== null) {
    const openIndex = source.indexOf('{', match.index);
    let depth = 0;
    let closeIndex = -1;
    for (let i = openIndex; i < source.length; i += 1) {
      if (source[i] === '{') depth += 1;
      if (source[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          closeIndex = i;
          break;
        }
      }
    }
    if (closeIndex === -1) {
      throw new Error(`Unbalanced block for ${match[0]}`);
    }
    blocks.push({
      selector: match[0].trim(),
      body: source.slice(openIndex + 1, closeIndex),
    });
  }
  return blocks;
}

function hasHeaderAlways(scope: string, header: string): boolean {
  const escaped = header.replace(/[-]/g, '\\-');
  return new RegExp(`add_header\\s+${escaped}\\s+"[^"]*"\\s+always\\s*;`).test(
    scope,
  );
}

function headerValue(scope: string, header: string): string {
  const escaped = header.replace(/[-]/g, '\\-');
  const match = scope.match(
    new RegExp(`add_header\\s+${escaped}\\s+"([^"]*)"\\s+always\\s*;`),
  );
  return match?.[1] ?? '';
}

describe('nginx.conf security headers (AUTH-10, C1)', () => {
  it('keeps the unprivileged port, hidden version, SPA fallback and error page', () => {
    expect(config).toMatch(/listen\s+8080\s*;/);
    expect(config).toMatch(/server_tokens\s+off\s*;/);
    expect(config).toMatch(/try_files\s+\$uri\s+\$uri\/\s+\/index\.html\s*;/);
    expect(config).toMatch(
      /error_page\s+500\s+502\s+503\s+504\s+\/50x\.html\s*;/,
    );
  });

  it('sets every required security header with always at server level', () => {
    const [server] = findBlocks(config, /server/);
    expect(server).toBeDefined();

    for (const header of REQUIRED_HEADERS) {
      expect(
        hasHeaderAlways(server.body, header),
        `${header} must use always`,
      ).toBe(true);
    }
  });

  it('repeats every required header in any location that declares add_header', () => {
    const locations = findBlocks(config, /location/);

    for (const location of locations) {
      if (!/add_header\s+/.test(location.body)) continue;
      for (const header of REQUIRED_HEADERS) {
        expect(
          hasHeaderAlways(location.body, header),
          `${location.selector} sets add_header so it must repeat ${header} with always`,
        ).toBe(true);
      }
    }
  });

  it('builds a strict CSP from the origins and assets the app actually loads', () => {
    const [server] = findBlocks(config, /server/);
    const csp = headerValue(server.body, 'Content-Security-Policy');

    expect(csp).not.toBe('');
    expect(csp).not.toContain('unsafe-eval');

    const directives = new Map(
      csp
        .split(';')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const [name, ...values] = part.split(/\s+/);
          return [name, values] as const;
        }),
    );

    expect(directives.get('default-src')).toEqual(["'self'"]);
    expect(directives.get('script-src')).toEqual(["'self'"]);
    expect(directives.get('script-src')).not.toContain("'unsafe-inline'");
    expect(directives.get('connect-src')).toEqual([
      "'self'",
      'https://api.dragon-azul.dev',
    ]);
    expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
    expect(directives.get('object-src')).toEqual(["'none'"]);
    expect(directives.get('base-uri')).toEqual(["'self'"]);
    expect(directives.get('form-action')).toEqual(["'self'"]);
    expect(directives.get('worker-src')).toEqual(["'self'"]);
  });

  it('sets nosniff, referrer policy, frame denial and a minimal permissions policy', () => {
    const [server] = findBlocks(config, /server/);

    expect(headerValue(server.body, 'X-Content-Type-Options')).toBe('nosniff');
    expect(headerValue(server.body, 'Referrer-Policy')).toBe(
      'strict-origin-when-cross-origin',
    );
    expect(headerValue(server.body, 'X-Frame-Options')).toBe('DENY');

    const permissions = headerValue(server.body, 'Permissions-Policy');
    expect(permissions).toContain('camera=()');
    expect(permissions).toContain('microphone=()');
    expect(permissions).toContain('geolocation=()');
    expect(permissions).toContain('payment=()');
    expect(permissions).toContain('usb=()');
  });

  it('does not set HSTS (nginx-proxy owns it)', () => {
    expect(config).not.toMatch(/add_header\s+Strict-Transport-Security/i);
  });
});
