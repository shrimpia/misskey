<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">よく使ったリアクション</h2>
	<ol :class="$style.list">
		<li v-for="(item, i) in review.reactions" :key="item.reaction" :class="$style.item" :style="{ animationDelay: `${(review.reactions.length - i) * 0.25}s` }">
			<span :class="$style.rank">{{ i + 1 }}</span>
			<MkReactionIcon :reaction="item.reaction" :class="$style.emoji"/>
			<span :class="$style.count">{{ number(item.count) }}回</span>
		</li>
	</ol>
</div>
</template>

<script lang="ts" setup>
import type { SlideProps } from '../types.js';
import MkReactionIcon from '@/components/MkReactionIcon.vue';
import number from '@/filters/number.js';

defineProps<SlideProps>();
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
}

.heading {
	color: var(--primary);
	margin: 0 0 2cqh;
	font-size: 6cqw;
	text-align: center;
}

.list {
	flex: 1;
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	grid-template-rows: repeat(10, minmax(0, 1fr));
	min-height: 0;
	margin: 0;
	padding: 0;
	list-style: none;
}

.item {
	display: flex;
	align-items: center;
	gap: 4cqw;
	animation: appear 0.5s both;
}

.rank {
	color: var(--primary);
	width: 8cqw;
	font-size: 5cqw;
	font-weight: bold;
	text-align: right;
}

/* 絵文字コンポーネント自身の高さの指定より優先させる */
.item .emoji {
	flex: 1;
	min-width: 0;
	height: 5cqh;
	object-fit: contain;
	object-position: left;
}

.count {
	flex-shrink: 0;
	font-size: 5cqw;
	font-variant-numeric: tabular-nums;
}

@keyframes appear {
	from { opacity: 0; transform: translateX(-24px); }
}
</style>
