import { expect, it } from 'vitest';
import { placeVisible } from '../../src/jeu/interface/cadre';

it('page grossie : le jeu se loge dans la partie visible, jamais plus large ; sinon il ne change rien', () => {
  expect(placeVisible({ scale: 1, offsetLeft: 0, offsetTop: 0, width: 1880, height: 1010 })).toBeNull();
  expect(placeVisible({ scale: 1.3, offsetLeft: 200.4, offsetTop: 30, width: 1446.2, height: 776.9 })).toEqual({ x: 201, y: 30, l: 1446, h: 776 });
});
