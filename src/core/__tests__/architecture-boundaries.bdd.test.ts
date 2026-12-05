import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);

    if (stat.isDirectory()) {
      if (entry === '__tests__') continue;
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx|css)$/.test(entry)) {
      files.push(fullPath);
    }
  }

  return files;
}

describe('Feature: PyME Modular Decoupling & Design Token Boundaries', () => {
  const srcRoot = resolve(process.cwd(), 'src');
  const protectedDirs = [join(srcRoot, 'core'), join(srcRoot, 'modules')];

  it('Given core and module source files, When scanned, Then zero brand names, HEX colors, or font families are hardcoded', () => {
    const hexColorRegex = /#[0-9a-fA-F]{3,8}\b/;
    const forbiddenFontRegex = /(Cormorant|Plus Jakarta|JetBrains)/i;
    const forbiddenBrandRegex = /auremar/i;

    for (const dir of protectedDirs) {
      const files = collectSourceFiles(dir);
      expect(files.length).toBeGreaterThan(0);

      for (const filePath of files) {
        const content = readFileSync(filePath, 'utf8');
        expect(content, `Brand leak found in ${filePath}`).not.toMatch(forbiddenBrandRegex);
        expect(content, `Hardcoded HEX color found in ${filePath}`).not.toMatch(hexColorRegex);
        expect(content, `Hardcoded font family found in ${filePath}`).not.toMatch(forbiddenFontRegex);
      }
    }
  });
});
