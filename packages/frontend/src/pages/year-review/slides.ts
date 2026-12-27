/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { Component } from 'vue';
import type { YearReview } from './types.js';
import XTitle from './slides/title.vue';
import XReactions from './slides/reactions.vue';
import XNotes from './slides/notes.vue';
import XMonthly from './slides/monthly.vue';
import XEmojis from './slides/emojis.vue';
import XWords from './slides/words.vue';
import XUsers from './slides/users.vue';
import XStats from './slides/stats.vue';
import XEnd from './slides/end.vue';

export type SlideDef = {
	id: string;
	/** 画面の読み上げで、ページが変わったときに伝える内容 */
	label: string | ((review: YearReview, page: number) => string);
	component: Component;
	/** 1ページの表示時間 (ミリ秒)。内容に合わせて変えるときは関数にする。null なら自動で進まない */
	duration: number | ((review: YearReview) => number) | null;
	/** 複数のページに分けるときのページ数。ページの間は縦に動く */
	pages?: (review: YearReview) => number;
	/** false を返すとスライドごと飛ばす */
	isAvailable?: (review: YearReview) => boolean;
};

/** 表示順に並べたスライドの一覧。順番と長さはここで変える */
export const slideDefs: SlideDef[] = [{
	id: 'title',
	label: review => `${review.year}年の振り返り`,
	component: XTitle,
	duration: 7000,
}, {
	id: 'reactions',
	label: 'よく使ったリアクション',
	component: XReactions,
	duration: 8000,
	isAvailable: review => review.reactions.length >= 3,
}, {
	id: 'notes',
	label: (review, page) => {
		const rank = review.notes.length - page;
		const { note, reactionCount, renoteCount } = review.notes[rank - 1];
		return [`伸びた投稿 ${rank}位`, note.cw ?? note.text, `リアクション${reactionCount}件、リノート${renoteCount}件`].filter(x => x).join('。');
	},
	component: XNotes,
	duration: 4000,
	pages: review => review.notes.length,
	isAvailable: review => review.notes.length > 0,
}, {
	id: 'monthly',
	label: '月ごとの投稿数',
	component: XMonthly,
	duration: 8000,
	isAvailable: review => review.dailyPosts.some(count => count > 0),
}, {
	id: 'emojis',
	label: 'あなたが申請した絵文字',
	component: XEmojis,
	// 数が多いと縦に流すので、そのぶん長くする
	duration: review => 7000 + Math.max(0, review.requestedEmojis.length - 8) * 200,
	isAvailable: review => review.requestedEmojis.length > 0,
}, {
	id: 'words',
	label: 'よく使った言葉',
	component: XWords,
	duration: 8000,
	isAvailable: review => review.words.length >= 5,
}, {
	id: 'users',
	label: 'よく接したユーザー',
	component: XUsers,
	duration: 7000,
	isAvailable: review => review.users.length > 0,
}, {
	id: 'stats',
	label: 'ステータス',
	component: XStats,
	duration: 7000,
}, {
	id: 'end',
	label: 'おわり',
	component: XEnd,
	duration: null,
}];
