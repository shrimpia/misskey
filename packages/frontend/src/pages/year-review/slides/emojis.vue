<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">あなたが申請した絵文字</h2>
	<div :class="[$style.list, { [$style.dense]: columns !== undefined }]" :style="{ '--columns': columns }">
		<div v-for="(name, i) in review.requestedEmojis" :key="name" :class="$style.item" :style="{ animationDelay: `${Math.min(i * 0.2, 3)}s` }">
			<MkCustomEmoji :name="name" :normal="true" :fallbackToImage="true" :class="$style.emoji"/>
			<div :class="$style.name">:{{ name }}:</div>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import type { SlideProps } from '../types.js';

const props = defineProps<SlideProps>();

// 横長の絵文字が1行に1つずつ並んでも収まる数を超えたら、格子状に縮めて並べる
const count = props.review.requestedEmojis.length;
const columns = count > 8 ? Math.max(3, Math.ceil(Math.sqrt(count * 0.7))) : count > 4 ? 2 : undefined;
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
	flex-wrap: wrap;
	align-content: center;
	justify-content: center;
	gap: 24px;
	min-height: 0;
	overflow: clip;
}

.item {
	max-width: 100%;
	text-align: center;
	animation: appear 0.5s both;
}

/* MkCustomEmoji 自身の高さの指定より優先させる */
.item .emoji {
	max-width: 100%;
	height: 10cqh;
	object-fit: contain;
}

.name {
	font-size: 3.5cqw;
	overflow-wrap: anywhere;
}

.dense {
	display: grid;
	grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
	grid-auto-rows: minmax(0, 14cqh);
	gap: 1.5cqh 2cqw;
	margin-top: 2cqh;

	.item {
		display: flex;
		flex-direction: column;
		align-items: center;
		min-height: 0;
	}

	.emoji {
		flex: 1;
		min-height: 0;
	}

	.name {
		max-width: 100%;
		overflow: clip;
		font-size: 2.5cqw;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
}

@keyframes appear {
	from { opacity: 0; transform: scale(0.5); }
}
</style>
