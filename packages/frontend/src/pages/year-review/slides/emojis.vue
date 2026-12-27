<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">あなたが申請した絵文字</h2>
	<div ref="viewportEl" :class="$style.viewport">
		<div :class="$style.content" :style="{ '--scroll': scroll }">
			<div :class="[$style.tiles, { [$style.ready]: ready }]" :style="{ height: `${layout.height}cqw` }">
				<div
					v-for="(name, i) in names" :key="i" :class="$style.tile"
					:style="{
						left: `${layout.tiles[i].x}cqw`,
						top: `${layout.tiles[i].y}cqw`,
						width: `${layout.tiles[i].width}cqw`,
						height: `${layout.tiles[i].height}cqw`,
						animationDelay: `${Math.min(i * 0.08, 1.2)}s`,
					}"
				>
					<MkCustomEmoji :name="name" :normal="true" :fallbackToImage="true" :class="$style.emoji" @load="onLoad(i, $event)"/>
				</div>
			</div>
			<div :class="[$style.total, { [$style.shown]: elapsed >= scrollEnd || !prefer.s.animation }]">
				全部で<span :class="$style.count">{{ number(names.length) }}</span>個
			</div>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, ref, useTemplateRef } from 'vue';
import type { SlideProps } from '../types.js';
import { layoutJustifiedTiles } from '../justified-tiles.js';
import number from '@/filters/number.js';
import { prefer } from '@/preferences.js';

const props = defineProps<SlideProps>();

/** 縦に流し始めるまでの時間と、流れ終わって総数を見せておく時間 (ミリ秒) */
const SCROLL_DELAY = 1800;
const TOTAL_DURATION = 3000;
/** 画像の大きさが揃うのを待つ時間の上限 (ミリ秒) */
const LOAD_TIMEOUT = 2000;
/** 行の高さの目標と上限、絵文字の間隔、総数の欄の高さ。幅を 100 としたときの値 */
const ROW_HEIGHT = props.review.requestedEmojis.length > 8 ? 20 : 28;
const MAX_ROW_HEIGHT = 40;
const GAP = 4;
const TOTAL_HEIGHT = 30;

const names = props.review.requestedEmojis;
const viewportEl = useTemplateRef('viewportEl');
const ratios = ref<(number | null)[]>(names.map(() => null));

const ready = computed(() => props.elapsed >= LOAD_TIMEOUT || ratios.value.every(ratio => ratio != null));

const layout = computed(() => {
	const knownRatios = ratios.value.map(ratio => ratio ?? 1);
	const create = (rowHeight: number) => layoutJustifiedTiles(knownRatios, rowHeight, Math.min(MAX_ROW_HEIGHT, rowHeight * 2), GAP);

	let result = create(ROW_HEIGHT);
	// 動きを減らす設定では流せないので、1画面に収まるまで縮める
	if (!prefer.s.animation && viewportEl.value != null) {
		// 上下の余白は枠の高さの 5% ずつ
		const available = viewportEl.value.clientHeight * 0.9 / viewportEl.value.clientWidth * 100 - TOTAL_HEIGHT;
		for (let rowHeight = ROW_HEIGHT; result.height > available && rowHeight > 4; rowHeight *= 0.9) result = create(rowHeight);
	}
	return result;
});

const scrollEnd = computed(() => (props.duration ?? 0) - TOTAL_DURATION);
const scroll = computed(() => {
	const progress = Math.min(1, Math.max(0, (props.elapsed - SCROLL_DELAY) / (scrollEnd.value - SCROLL_DELAY)));
	return (1 - Math.cos(progress * Math.PI)) / 2;
});

function onLoad(i: number, ev: Event) {
	const { naturalWidth, naturalHeight } = ev.target as HTMLImageElement;
	ratios.value[i] = naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 1;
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

/* この中では cqw / cqh がこの枠を基準にした大きさになる */
.viewport {
	flex: 1;
	min-height: 0;
	overflow: clip;
	container-type: size;
	mask-image: linear-gradient(transparent, #000 5%, #000 95%, transparent);
}

.content {
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	justify-content: center;
	min-height: 100%;
	padding: 5cqh 0;
	/* 枠からはみ出したぶんだけ流す */
	translate: 0 calc((100cqh - 100%) * var(--scroll));
}

.tiles {
	position: relative;
	flex-shrink: 0;

	&:not(.ready) {
		visibility: hidden;
	}
}

.tile {
	position: absolute;
}

.ready .tile {
	animation: appear 0.5s both;
}

/* MkCustomEmoji 自身の高さの指定より優先させる */
.tile .emoji {
	display: block;
	width: 100%;
	height: 100%;
	object-fit: contain;
}

.total {
	flex-shrink: 0;
	height: 30cqw;
	font-size: 6cqw;
	font-weight: bold;
	line-height: 30cqw;
	text-align: center;
	opacity: 0;
}

.shown {
	opacity: 1;
	animation: appear 0.6s cubic-bezier(0.2, 1.6, 0.4, 1) both;
}

.count {
	color: var(--primary);
	margin: 0 0.15em;
	font-size: 18cqw;
	font-variant-numeric: tabular-nums;
}

@keyframes appear {
	from { opacity: 0; transform: scale(0.5); }
}
</style>
