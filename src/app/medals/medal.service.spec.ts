import { MedalService } from './medal.service';

describe('medallas', () => {
  it('entrega rango y grupo, y acepta una fuente nueva', () => {
    const medals = new MedalService();
    expect(medals.medalsFor({ role: 'editor', groupId: 'caos', groupName: 'Caos' }).map(m => m.id))
      .toEqual(['rank-editor', 'group-caos']);
    medals.register({
      kind: 'fundador',
      collect: () => [{ id: 'fundador', kind: 'fundador', label: 'Fundador', detail: 'Estuvo desde el chat.', tone: 'orange' }],
    });
    expect(medals.medalsFor({ role: 'user' }).map(m => m.kind)).toEqual(['rank', 'fundador']);
  });
});
