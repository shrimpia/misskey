<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">あなたが申請した絵文字</h2>
	<div :class="$style.list">
		<div v-for="(name, i) in review.requestedEmojis" :key="name" :class="$style.item" :style="{ animationDelay: `${Math.min(i * 0.2, 3)}s` }">
			<MkCustomEmoji :name="name" :normal="true" :fallbackToImage="true" :class="$style.emoji"/>
			<div :class="$style.name">:{{ name }}:</div>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import type { SlideProps } from '../types.js';

defineProps<SlideProps>();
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

@keyframes appear {
	from { opacity: 0; transform: scale(0.5); }
}
</style>
