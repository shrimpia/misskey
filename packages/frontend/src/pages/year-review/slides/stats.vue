<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">{{ review.year }}年のステータス</h2>
	<dl :class="$style.list">
		<div v-for="(item, i) in items" :key="item.label" :class="$style.item" :style="{ animationDelay: `${i * STAGGER}ms` }">
			<dt :class="$style.label">{{ item.label }}</dt>
			<dd :class="$style.value">{{ countUp(item, i) }}</dd>
		</div>
	</dl>
</div>
</template>

<script lang="ts" setup>
import type { SlideProps } from '../types.js';
import bytes from '@/filters/bytes.js';
import number from '@/filters/number.js';
import { prefer } from '@/preferences.js';

const props = defineProps<SlideProps>();

/** 項目ごとに登場をずらす時間と、数え上げにかける時間 (ミリ秒) */
const STAGGER = 400;
const COUNT_DURATION = 1800;

type Item = { label: string; value: number; unit: string; digits?: number };

const { stats } = props.review;
// 途中で単位が変わらないよう、最終的な値の単位に揃えて数える
const [, fileSize, fileUnit] = bytes(stats.fileBytes, 1).match(/^([\d.]+)(.*)$/)!;
const items: Item[] = [
	{ label: '投稿', value: stats.posts, unit: '件' },
	{ label: '送ったリアクション', value: stats.reactionsSent, unit: '回' },
	{ label: 'もらったリアクション', value: stats.reactionsReceived, unit: '回' },
	{ label: '投稿した文字数', value: stats.characters, unit: '文字' },
	{ label: '投稿したファイル', value: Number(fileSize), unit: fileUnit || 'B', digits: fileSize.split('.')[1]?.length },
];

function countUp(item: Item, i: number) {
	const progress = prefer.s.animation ? Math.min(1, Math.max(0, props.elapsed - i * STAGGER) / COUNT_DURATION) : 1;
	const value = item.value * (1 - (1 - progress) ** 3);
	return (item.digits ? value.toFixed(item.digits) : number(Math.round(value))) + item.unit;
}
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
}

.heading {
	color: var(--primary);
	margin: 0;
	font-size: 6cqw;
	text-align: center;
}

.list {
	flex: 1;
	display: flex;
	flex-direction: column;
	justify-content: space-evenly;
	margin: 0;
	text-align: center;
}

.item {
	animation: appear 0.6s both;
}

.label {
	font-size: 4cqw;
}

.value {
	color: var(--primary);
	margin: 0;
	font-size: 10cqw;
	font-weight: bold;
	font-variant-numeric: tabular-nums;
}

@keyframes appear {
	from { opacity: 0; transform: translateY(24px); }
}
</style>
