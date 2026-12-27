<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">よく使った言葉</h2>
	<div :class="$style.viewport">
		<div :class="$style.cloud" :style="{ '--height': CLOUD_HEIGHT / 100 }">
			<span
				v-for="(word, i) in placedWords" :key="word.text" :class="[$style.word, { [$style.dimmed]: word.count <= DIMMED_COUNT }]"
				:style="{ left: `${word.x}%`, top: `${word.y / CLOUD_HEIGHT * 100}%`, fontSize: `${word.size}cqw`, animationDelay: `${i * 0.05}s` }"
			>{{ word.text }}</span>
		</div>
	</div>
	<p v-if="showsNote" :class="$style.note">※ グレーは{{ DIMMED_COUNT }}回だけ使った言葉です</p>
</div>
</template>

<script lang="ts" setup>
import type { SlideProps } from '../types.js';
import { layoutWordCloud } from '../word-cloud.js';

const props = defineProps<SlideProps>();

/** 幅を 100 としたときの高さ */
const CLOUD_HEIGHT = 130;
/** 使った回数がこれ以下の言葉は、グレーで表示する */
const DIMMED_COUNT = 2;
/** グレーの言葉がこの割合以上なら、注意書きを出す */
const NOTE_RATIO = 0.7;
/** いちばん多い言葉でもこの回数に届かないときは、そのぶん小さく表示する */
const FULL_SIZE_COUNT = 5;

const context = window.document.createElement('canvas').getContext('2d')!;
context.font = `bold 100px ${window.getComputedStyle(window.document.body).fontFamily}`;

const maxCount = Math.max(FULL_SIZE_COUNT, ...props.review.words.map(word => word.count));
const words = props.review.words.map(word => ({ ...word, weight: word.count / maxCount }));
const placedWords = layoutWordCloud(words, CLOUD_HEIGHT, text => context.measureText(text).width / 100);

const showsNote = words.filter(word => word.count <= DIMMED_COUNT).length >= words.length * NOTE_RATIO;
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

.viewport {
	flex: 1;
	min-height: 0;
	display: grid;
	place-items: center;
	container-type: size;
}

.cloud {
	position: relative;
	width: min(100cqw, 100cqh / var(--height));
	aspect-ratio: 1 / var(--height);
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

.dimmed {
	color: #6a6464;
}

:global(html[data-color-scheme=dark]) .dimmed {
	color: #858085;
}

.note {
	margin: 0;
	color: var(--dimmed);
	font-size: 3cqw;
	text-align: right;
}

@keyframes appear {
	from { opacity: 0; transform: scale(0.5); }
}
</style>
