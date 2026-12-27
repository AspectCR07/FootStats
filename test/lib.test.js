import test from 'node:test';
import assert from 'node:assert/strict';

const { html, safeUrl, kits, textOn } = await import('../public/js/lib.js');

test('templates escape everything that is not already a template', () => {
  assert.equal(String(html`<p title="${'"><img>'}">${'<script>'}${[html`<b>ok</b>`, '&']}${false}${null}${0}</p>`),
    '<p title="&quot;&gt;&lt;img&gt;">&lt;script&gt;<b>ok</b>&amp;0</p>');
});
test('only web links are followed', () => {
  assert.equal(safeUrl('javascript:alert(1)'), '#');
  assert.equal(safeUrl('https://example.com'), 'https://example.com');
});
test('clashing kits switch to a change colour', () => {
  assert.equal(kits({ color: '#e20520' }, { color: '#d01317', altColor: '#ffffff' }).a, '#ffffff');
  assert.equal(kits({ color: '#e20520' }, { color: '#0000ff' }).a, '#0000ff');
  assert.equal(textOn('#ffffff'), '#101c3a');
});
