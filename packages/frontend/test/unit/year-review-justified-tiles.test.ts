/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { layoutJustifiedTiles } from '@/pages/year-review/justified-tiles.js';

const GAP = 3;
const ratios = Array.from({ length: 32 }, (_, i) => [1, 3, 6, 2, 10, 5, 0.4, 8, 1, 1][i % 10]);

describe('layoutJustifiedTiles', () => {
	test('縦横比と順番を保ち、すべての行が横幅いっぱいになる', () => {
		const { tiles, height } = layoutJustifiedTiles(ratios, 20, 40, GAP);
		expect(tiles).toHaveLength(ratios.length);

		const rows = Map.groupBy(tiles, tile => tile.y);
		let bottom = -GAP;
		for (const [y, row] of rows) {
			expect(y).toBeCloseTo(bottom + GAP);
			expect(row[0].x).toBeCloseTo(0);
			expect(row.at(-1)!.x + row.at(-1)!.width).toBeCloseTo(100);
			for (const [i, tile] of row.slice(1).entries()) expect(tile.x).toBeCloseTo(row[i].x + row[i].width + GAP);
			bottom = y + row[0].height;
		}
		expect(height).toBeCloseTo(bottom);
		for (const [i, tile] of tiles.entries()) expect(tile.width / tile.height).toBeCloseTo(ratios[i]);
	});

	test('最後の行に1個だけ余らせない', () => {
		const { tiles } = layoutJustifiedTiles(Array(9).fill(1), 22, 40, GAP);
		expect([...Map.groupBy(tiles, tile => tile.y).values()].map(row => row.length)).not.toContain(1);
	});

	test('1個だけなら上限の大きさで中央に置く', () => {
		const { tiles, height } = layoutJustifiedTiles([1], 22, 40, GAP);
		expect(tiles).toEqual([{ x: 30, y: 0, width: 40, height: 40 }]);
		expect(height).toBe(40);
	});

	test('空なら何も置かない', () => {
		expect(layoutJustifiedTiles([], 22, 40, GAP)).toEqual({ tiles: [], height: 0 });
	});
});
