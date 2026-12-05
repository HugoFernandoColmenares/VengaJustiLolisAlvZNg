import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getAccount, getPost, listAwardCategories, listCharacters, listPosts, loreSummary } from './read.mjs';

describe('conector de solo lectura', () => {
  it('lista posts, elenco y lore sin conteos de una categoría abierta', async () => {
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_API_KEY;
    const posts = await listPosts();
    assert.equal(posts.find(post => post.id === 'premios-2026')?.contest, true);
    assert.equal(listCharacters().some(character => character.name === 'Migueru-san'), true);
    const lore = loreSummary();
    assert.equal(lore.synopsis.some(line => line.includes('<')), false);
    assert.equal(lore.locations[0].id, 'ciudad-nueva-mcondo');
    const open = (await listAwardCategories(2026)).find(category => category.id === 'miembro-del-ano');
    const closed = (await listAwardCategories(2026)).find(category => category.id === 'admin-del-ano');
    assert.equal(open.counts, undefined);
    assert.equal(closed.counts.find(row => row.name === 'Feith Noir')?.votes, 2);
    assert.equal(closed.counts.find(row => row.name === 'Rue')?.votes, 0);
    const post = await getPost('premios-2026');
    assert.equal(post.contestYear, 2026);
    await assert.rejects(() => getAccount(''), /token/);
  });
});
