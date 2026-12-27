<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root" :style="{ '--column': column, '--row': row, '--last-column': columns - 1, '--last-row': rows - 1 }" aria-hidden="true">
	<div :class="$style.layer" :style="{ '--parallax-x': motion.horizontal.bubbles, '--parallax-y': motion.vertical.bubbles }">
		<div v-for="(bubble, i) in bubbles" :key="i" :class="$style.bubble" :style="bubble">
			<div :class="$style.ring"></div>
		</div>
	</div>
	<div :class="$style.layer" :style="{ '--parallax-x': motion.horizontal.clouds, '--parallax-y': motion.vertical.clouds }">
		<div v-for="(cloud, i) in clouds" :key="i" :class="$style.cloud" :style="{ '--x': cloud.x, '--height': cloud.height }"></div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { motion } from './motion.js';

const props = defineProps<{
	/** 表示中のページの位置。column は右へ、row は上へ進むほど大きい */
	column: number;
	row: number;
	columns: number;
	rows: number;
}>();

const BUBBLES_PER_SCREEN = 7;

const random = (min: number, max: number) => min + Math.random() * (max - min);

// 位置と高さの単位は style の --u。最初の6つはキービジュアルと同じ並びにする
const clouds = [
	{ x: 88, height: 269 }, { x: 422, height: 148 }, { x: 763, height: 269 },
	{ x: 1140, height: 105 }, { x: 1515, height: 201 }, { x: 1832, height: 128 },
];
// どの縦横比でも1画面の幅は 3000 に収まる
const cloudsWidth = 3000 * (1 + (props.columns - 1) * motion.horizontal.clouds);
while (clouds.at(-1)!.x < cloudsWidth) {
	const previous = clouds.at(-1)!;
	clouds.push({
		x: previous.x + random(310, 370),
		// 高い雲と低い雲を交互に並べて、平らに見えないようにする
		height: previous.height > 170 ? random(100, 150) : random(190, 270),
	});
}

// 泡が漂う範囲は、画面が動くぶんだけ広い
const bubblesWidth = 1 + (props.columns - 1) * motion.horizontal.bubbles;
const bubblesHeight = 1 + (props.rows - 1) * motion.vertical.bubbles;
const bubbleCount = Math.round(BUBBLES_PER_SCREEN * bubblesWidth * bubblesHeight);
const bubbles = Array.from({ length: bubbleCount }, (_, i) => {
	const riseDuration = random(28, 50) * bubblesHeight;
	return {
		'--x': `${(i + random(0.1, 0.9)) / bubbleCount * 100}%`,
		'--size': random(46, 150),
		'--rise-duration': `${riseDuration}s`,
		// 負の遅延で、最初から画面のあちこちに浮かべておく
		'--rise-delay': `${-random(0, riseDuration)}s`,
		'--sway-a': random(12, 36),
		'--sway-a-duration': `${random(3, 5)}s`,
		'--sway-b': random(8, 24),
		'--sway-b-duration': `${random(5.5, 9)}s`,
		'--sway-delay': `${-random(0, 9)}s`,
	};
});
</script>

<style lang="scss" module>
.root {
	/* キービジュアル (1920x1080) の 1px にあたる長さ */
	--u: calc((100vw + 100vh) / 3000);
	/* 泡は広い画面で大きくなりすぎないように抑える */
	--bubble-u: min(var(--u), 0.5px);

	position: absolute;
	inset: 0;
	overflow: clip;
	pointer-events: none;
	background: var(--background);
}

.layer {
	position: absolute;
	top: 0;
	bottom: 0;
	left: 0;
	width: calc(100vw * (1 + var(--last-column) * var(--parallax-x)));
	transform: translate(calc(var(--column) * var(--parallax-x) * -100vw), calc(var(--row) * var(--parallax-y) * 100vh));
	transition: transform var(--slide-duration) var(--slide-easing);
}

.cloud {
	position: absolute;
	top: calc(100% - var(--height) * var(--u));
	left: calc((var(--x) - 230) * var(--u));
	width: calc(460 * var(--u));
	height: calc(460 * var(--u));
	border-radius: 50%;
	background: var(--cloud);
}

.bubble {
	position: absolute;
	top: 100%;
	left: var(--x);
	animation: rise var(--rise-duration) var(--rise-delay) linear infinite;
}

/* 周期の違う揺れを2つ重ねて、不規則に見せる */
.ring {
	box-sizing: border-box;
	width: calc(var(--size) * var(--bubble-u));
	height: calc(var(--size) * var(--bubble-u));
	border: solid 4px var(--cloud);
	border-radius: 50%;
	opacity: 0.6;
	animation:
		swayA var(--sway-a-duration) var(--sway-delay) ease-in-out infinite alternate,
		swayB var(--sway-b-duration) var(--sway-delay) ease-in-out infinite alternate;
}

@keyframes rise {
	to { transform: translateY(calc(-100vh * (1 + var(--last-row) * var(--parallax-y)) - 150 * var(--bubble-u))); }
}

@keyframes swayA {
	from { transform: translateX(calc(var(--sway-a) * -1 * var(--bubble-u))); }
	to { transform: translateX(calc(var(--sway-a) * var(--bubble-u))); }
}

@keyframes swayB {
	from { translate: calc(var(--sway-b) * -1 * var(--bubble-u)); }
	to { translate: calc(var(--sway-b) * var(--bubble-u)); }
}
</style>
