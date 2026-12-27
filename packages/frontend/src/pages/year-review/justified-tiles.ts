/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export type Tile = { x: number; y: number; width: number; height: number };

/**
 * 縦横比の違う画像を、順番を変えずに、各行が横幅いっぱいになるように敷き詰める。
 * 行の高さが目標にいちばん近く揃うように改行する位置を選ぶ。長さはすべて、領域の幅を 100 としたときの値。
 *
 * @param ratios - 画像の縦横比 (幅 / 高さ)。
 * @param targetHeight - 行の高さの目標。
 * @param maxHeight - 行の高さの上限。これに達した行は、横幅を埋めずに中央に寄せる。
 * @param gap - 画像の間隔。
 */
export function layoutJustifiedTiles(ratios: number[], targetHeight: number, maxHeight: number, gap: number): { tiles: Tile[]; height: number } {
	// best[end] は、先頭から end 個までを並べたときの、目標とのずれの合計が最小になる並べ方
	const best: { cost: number; start: number; rowHeight: number }[] = [{ cost: 0, start: 0, rowHeight: 0 }];

	for (let end = 1; end <= ratios.length; end++) {
		best[end] = { cost: Infinity, start: 0, rowHeight: 0 };
		let ratioSum = 0;
		for (let start = end - 1; start >= 0; start--) {
			ratioSum += ratios[start];
			const rowHeight = (100 - gap * (end - start - 1)) / ratioSum;
			if (rowHeight <= 0) break;
			const cost = best[start].cost + Math.log(rowHeight / targetHeight) ** 2;
			if (cost < best[end].cost) best[end] = { cost, start, rowHeight: Math.min(rowHeight, maxHeight) };
		}
	}

	const rows: { start: number; end: number; height: number }[] = [];
	for (let end = ratios.length; end > 0; end = best[end].start) {
		rows.unshift({ start: best[end].start, end, height: best[end].rowHeight });
	}

	const tiles: Tile[] = [];
	let y = 0;
	for (const { start, end, height } of rows) {
		const widths = ratios.slice(start, end).map(ratio => ratio * height);
		let x = (100 - widths.reduce((sum, width) => sum + width, gap * (widths.length - 1))) / 2;
		for (const width of widths) {
			tiles.push({ x, y, width, height });
			x += width + gap;
		}
		y += height + gap;
	}

	return { tiles, height: Math.max(0, y - gap) };
}
