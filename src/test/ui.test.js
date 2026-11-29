import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../components/App.jsx';
import { sanitizeConfig } from '../lib/config/sanitize.js';
import { makeOneShotConfig, makeTestConfig } from './fixtures.js';

describe('ui', () => {
  it('共有ドロップダウンのカードを表示する', () => {
    const config = sanitizeConfig(makeTestConfig());
    const html = renderToStaticMarkup(React.createElement(App, { config }));

    expect(html).toContain('工場一覧');
    expect(html).toContain('パラメータ');
    expect(html).toContain('表示用');
    expect(html).toContain('グループ / パラメータ');
    expect(html).toContain('範囲を指定');
    expect(html).toContain('CSVダウンロード（パラメータのみ）');
  });

  it('一発版のカードを表示する', () => {
    const config = sanitizeConfig(makeOneShotConfig());
    const html = renderToStaticMarkup(React.createElement(App, { config }));

    expect(html).toContain('工場＋保管場所');
    expect(html).toContain('HKN_CD');
    expect(html).toContain('KOUJYO_CD');
  });
});
