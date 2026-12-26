/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { layoutWordCloud } from '@/pages/year-review/word-cloud.js';

const measure = (text: string) => text.length;
const words = Array.from({ length: 60 }, (_, i) => ({ text: '単語'.repeat(1 + i % 3), weight: 1 / (1 + i * 0.2) }));

describe('layoutWordCloud', () => {
	test('領域からはみ出さず、互いに重ならない', () => {
		const placed = layoutWordCloud(words, 130, measure);
		expect(placed.length).toBeGreaterThan(30);

		const boxes = placed.map(({ text, x, y, size }) => ({ x, y, w: measure(text) * size, h: size }));
		for (const [i, a] of boxes.entries()) {
			expect(a.x - a.w / 2).toBeGreaterThanOrEqual(0);
			expect(a.x + a.w / 2).toBeLessThanOrEqual(100);
			expect(a.y - a.h / 2).toBeGreaterThanOrEqual(0);
			expect(a.y + a.h / 2).toBeLessThanOrEqual(130);
			for (const b of boxes.slice(i + 1)) {
				expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2).toBe(true);
			}
		}
	});

	test('重みの差が小さく全体が大きくなるときは、すべて入るまで縮める', () => {
		const flat = Array.from({ length: 40 }, (_, i) => ({ text: '単語'.repeat(1 + i % 2), weight: 1 - i * 0.018 }));
		expect(layoutWordCloud(flat, 130, measure)).toHaveLength(flat.length);
	});

	test('長すぎる単語は幅に収まるまで縮める', () => {
		const [word] = layoutWordCloud([{ text: 'あ'.repeat(40), weight: 1 }], 130, measure);
		expect(word.size * 40).toBeLessThanOrEqual(100);
	});
});
