import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { resolveLibrary, knownLibraries, loadConfig, configPath, DEFAULT_CONFIG_PATH } from '../src/libraries.js';

const HOME = os.homedir();
const FIXTURE = process.env.EAGLEFILER_LIBRARIES!;

function withConfig(contents: string | null): void {
  if (contents === null) {
    process.env.EAGLEFILER_LIBRARIES = path.join(os.tmpdir(), `ef-missing-${process.pid}.json`);
    return;
  }
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ef-config-')), 'libraries.json');
  fs.writeFileSync(file, contents);
  process.env.EAGLEFILER_LIBRARIES = file;
}

afterEach(() => {
  process.env.EAGLEFILER_LIBRARIES = FIXTURE;
});

describe('configPath', () => {
  it('uses EAGLEFILER_LIBRARIES when set', () => {
    expect(configPath()).toBe(FIXTURE);
  });
  it('falls back to ~/.config/eaglefiler-mcp/libraries.json', () => {
    delete process.env.EAGLEFILER_LIBRARIES;
    expect(configPath()).toBe(DEFAULT_CONFIG_PATH);
    expect(DEFAULT_CONFIG_PATH).toBe(`${HOME}/.config/eaglefiler-mcp/libraries.json`);
  });
});

describe('loadConfig', () => {
  it('reads the fixture map and expands ~ paths', () => {
    expect(knownLibraries()).toEqual({
      docs: `${HOME}/EagleFiler/docs/docs.eflibrary`,
      archive: '/Volumes/Data/EagleFiler/archive/archive.eflibrary',
      scratch: '/tmp/scratch.eflibrary',
    });
    expect(loadConfig().quickenLinkLibraries).toEqual(['docs', 'archive']);
  });
  it('returns an empty map when the file is missing', () => {
    withConfig(null);
    expect(loadConfig()).toEqual({ libraries: {}, quickenLinkLibraries: [] });
  });
  it('rejects invalid JSON with the file name', () => {
    withConfig('{ nope');
    expect(() => loadConfig()).toThrow(/not valid JSON/);
  });
  it('rejects a path that is not a string', () => {
    withConfig('{"libraries": {"docs": 3}}');
    expect(() => loadConfig()).toThrow(/must be a string/);
  });
  it('rejects quickenLinkLibraries that is not a list of names', () => {
    withConfig('{"quickenLinkLibraries": "docs"}');
    expect(() => loadConfig()).toThrow(/list of names/);
  });
});

describe('resolveLibrary', () => {
  it('resolves a known short name', () => {
    expect(resolveLibrary('docs')).toBe(`${HOME}/EagleFiler/docs/docs.eflibrary`);
  });
  it('passes through an absolute path unchanged', () => {
    const p = '/tmp/test.eflibrary';
    expect(resolveLibrary(p)).toBe(p);
  });
  it('expands ~ paths', () => {
    expect(resolveLibrary('~/some/lib.eflibrary')).toBe(`${HOME}/some/lib.eflibrary`);
  });
  it('throws for unknown short names and names the config file', () => {
    expect(() => resolveLibrary('nonexistent')).toThrow(`Unknown library: "nonexistent". Use a short name from ${FIXTURE}`);
  });
  it('does not treat inherited object keys as library names', () => {
    expect(() => resolveLibrary('toString')).toThrow('Unknown library');
  });
  it('still accepts paths when no config file exists', () => {
    withConfig(null);
    expect(resolveLibrary('/tmp/x.eflibrary')).toBe('/tmp/x.eflibrary');
    expect(() => resolveLibrary('docs')).toThrow('Unknown library');
  });
});
