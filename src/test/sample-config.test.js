import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import YAML from 'yaml';
import { validateConfig } from '../lib/config/schema.js';

describe('sample configs', () => {
  for (const file of ['config/search-fields.yaml', 'config/search-fields.offline.yaml']) {
    it(`${file} が有効な設定である`, () => {
      const raw = YAML.parse(fs.readFileSync(path.resolve(process.cwd(), file), 'utf8'));
      const config = validateConfig(raw, file);
      expect(config.fields.length).toBeGreaterThan(0);
    });
  }
});
