/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/** ページ送りの動き。レイヤーごとの差はここだけで調整できる */
export const motion = {
	/** 1ページの移動にかける時間 (ミリ秒) */
	duration: 800,
	easing: 'cubic-bezier(0.65, 0, 0.25, 1)',

	/** 横に1ページ進むとき、画面の幅の何倍動くか。content は1未満にすると前後のページが重なる */
	horizontal: {
		content: 1,
		clouds: 0.5,
		bubbles: 0.3,
	},

	/** 縦に1ページ進むとき、画面の高さの何倍動くか。雲は大きくすると画面の下へ隠れていく */
	vertical: {
		content: 1,
		clouds: 0.012,
		bubbles: 0.15,
	},
};
