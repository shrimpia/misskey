/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

type Word = { text: string; weight: number };

export type PlacedWord<T extends Word = Word> = T & {
	/** 中心の位置と文字の大きさ。いずれも領域の幅を 100 とした値 */
	x: number;
	y: number;
	size: number;
};

type Box = { x: number; y: number; w: number; h: number };

const GAP = 1;

/**
 * 単語を重ならないように配置する。重みの大きいものから中心に置き、らせん状に空きを探す。
 * 入りきらない単語があれば、すべて入るまで全体を縮める。読めない大きさになるなら、残りは結果に含めない。
 *
 * @param words - 重みの大きい順に並んだ単語。
 * @param height - 領域の幅を 100 としたときの高さ。
 * @param measure - 文字の大きさを 1 としたときの文字列の幅を返す関数。
 */
export function layoutWordCloud<T extends Word>(
	words: T[],
	height: number,
	measure: (text: string) => number,
	minSize = 3.5,
	maxSize = 17,
): PlacedWord<T>[] {
	let placed: PlacedWord<T>[] = [];
	for (let scale = 1; scale > 0.45; scale *= 0.93) {
		placed = placeWords(words, height, measure, minSize * scale, maxSize * scale);
		if (placed.length === words.length) break;
	}
	return placed;
}

function placeWords<T extends Word>(
	words: T[],
	height: number,
	measure: (text: string) => number,
	minSize: number,
	maxSize: number,
): PlacedWord<T>[] {
	const placed: PlacedWord<T>[] = [];
	const boxes: Box[] = [];

	for (const word of words) {
		const unitWidth = measure(word.text);
		const size = Math.min(minSize + (maxSize - minSize) * word.weight, 92 / unitWidth);
		const w = unitWidth * size + GAP;
		const h = size * 1.15 + GAP;

		for (let step = 0; step < 5000; step++) {
			const angle = step * 0.35;
			const radius = step * 0.018;
			const x = 50 + Math.cos(angle) * radius;
			const y = height / 2 + Math.sin(angle) * radius * (height / 100);

			if (x - w / 2 < 0 || x + w / 2 > 100 || y - h / 2 < 0 || y + h / 2 > height) continue;
			if (boxes.some(box => Math.abs(box.x - x) < (box.w + w) / 2 && Math.abs(box.y - y) < (box.h + h) / 2)) continue;

			boxes.push({ x, y, w, h });
			placed.push({ ...word, x, y, size });
			break;
		}
	}

	return placed;
}
