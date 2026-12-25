import { randomNickname, randomNicknames } from './random-nicknames';

describe('randomNickname', () => {
  it('arma un mote corto y estable si el azar está fijo', () => {
    const mote = randomNickname(() => 0);
    expect(mote).toBe('Loli Caótico');
    expect(mote.length).toBeLessThanOrEqual(40);
  });

  it('devuelve varios motes distintos', () => {
    let tick = 0;
    const motes = randomNicknames(3, () => {
      tick += 0.17;
      return tick % 1;
    });
    expect(motes.length).toBeGreaterThan(1);
    expect(new Set(motes).size).toBe(motes.length);
  });
});
