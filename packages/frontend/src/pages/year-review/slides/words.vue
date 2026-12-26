<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">よく使った言葉</h2>
	<div :class="$style.cloud" :style="{ aspectRatio: `100 / ${CLOUD_HEIGHT}` }">
		<span
			v-for="(word, i) in placedWords" :key="word.text" :class="$style.word"
			:style="{ left: `${word.x}%`, top: `${word.y / CLOUD_HEIGHT * 100}%`, fontSize: `${word.size}cqw`, animationDelay: `${i * 0.05}s` }"
		>{{ word.text }}</span>
	</div>
</div>
</template>

<script lang="ts" setup>
import type { SlideProps } from '../types.js';
import { layoutWordCloud } from '../word-cloud.js';

const props = defineProps<SlideProps>();

/** 幅を 100 としたときの高さ */
const CLOUD_HEIGHT = 130;

const context = window.document.createElement('canvas').getContext('2d')!;
context.font = `bold 100px ${window.getComputedStyle(window.document.body).fontFamily}`;

const placedWords = layoutWordCloud(props.review.words, CLOUD_HEIGHT, text => context.measureText(text).width / 100);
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

.cloud {
	position: relative;
	width: 100%;
	margin: auto 0;
	container-type: inline-size;
}

.word {
	position: absolute;
	font-weight: bold;
	line-height: 1;
	white-space: nowrap;
	translate: -50% -50%;
	animation: appear 0.5s both;
}

@keyframes appear {
	from { opacity: 0; transform: scale(0.5); }
}
</style>
