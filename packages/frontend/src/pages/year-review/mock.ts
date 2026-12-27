/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type * as Misskey from 'misskey-js';
import type { YearReview } from './types.js';
import { customEmojis } from '@/custom-emojis.js';
import { ensureSignin } from '@/i.js';

function mockNote(user: Misskey.entities.UserLite, id: string, text: string): Misskey.entities.Note {
	return {
		id,
		createdAt: '2026-08-01T12:00:00.000Z',
		text,
		cw: null,
		userId: user.id,
		user,
		visibility: 'public',
		files: [],
		fileIds: [],
		emojis: {},
		reactions: {},
		reactionEmojis: {},
		reactionCount: 0,
		renoteCount: 0,
		repliesCount: 0,
		reactionAcceptance: null,
	} as unknown as Misskey.entities.Note;
}

const words = [
	'エビ', 'シュリンピア', 'お絵描き', '新刊', '帝都', 'ゲーム', 'ラーメン', '進捗', '締め切り', '眠い',
	'コーヒー', '原稿', '推し', 'もくもく会', '有給', '寿司', 'リファクタリング', '散歩', '猫', '通院',
	'作曲', 'ドット絵', 'キーボード', '温泉', '早起き', 'カレー', '配信', '積みゲー', '花火', '台風',
	'夏コミ', '引っ越し', '筋トレ', 'デプロイ', '焼肉', '映画', '電車', '残業', '確定申告', 'アイス',
];

function mockDailyPosts(year: number) {
	return [120, 98, 143, 210, 187, 92, 164, 305, 276, 198, 231, 154].flatMap((total, month) => {
		const days = new Date(year, month + 1, 0).getDate();
		return Array.from({ length: days }, () => Math.round(total / days * Math.random() ** 2 * 3));
	});
}

/** デザイン確認用のダミーデータ。開発ビルドで `?mock` を付けたときだけ使う */
export function createMockYearReview(year: number): YearReview {
	const me = ensureSignin();
	const emojiNames = customEmojis.value.length > 0 ? customEmojis.value.map(emoji => emoji.name) : ['shrimp_dance', 'ebi_naruhodo', 'shimekiri'];
	const texts = [
		'新しいアイコンを描きました！どうですか？',
		'エビは**実質カロリーゼロ**\nなぜなら丸まっているから',
		'今日は一日中ドット絵を描いていた。気づいたら外が暗い。',
		'長めの投稿のサンプル。'.repeat(12),
		'おはよう',
	];

	return {
		version: 1,
		year,
		me,
		reactions: ['👍', '❤️', '😆', '🤔', '🎉', ':shrimp_dance@.:', '😢', '🦐', '🙏', '👀'].map((reaction, i) => ({ reaction, count: Math.round(1284 / (i + 1)) })),
		notes: texts.map((text, i) => ({ note: mockNote(me, `mock${i}`, text), reactionCount: 86 - i * 13, renoteCount: 21 - i * 4 })),
		dailyPosts: mockDailyPosts(year),
		requestedEmojis: Array.from({ length: 32 }, (_, i) => emojiNames[i % emojiNames.length]),
		words: words.map((text, i) => ({ text, count: Math.max(2, Math.round(60 * 0.89 ** i)) })),
		users: ['ひとりめ', 'ふたりめ', 'さんにんめ', '名前がとっても長いよにんめのユーザー', 'ごにんめ'].map((name, i) => ({ ...me, id: `mock${i}`, name, username: `user${i + 1}` })),
		stats: { posts: 2178, reactionsSent: 5310, reactionsReceived: 4096, characters: 98765, fileBytes: 1_234_567_890 },
	};
}
