<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="$style.logo">
		<img src="/client-assets/shrimpia.svg" alt="" :class="[$style.symbol, $style.fromRight]">
		<div>
			<div :class="[$style.tagline, $style.fromRight]">#あなたの</div>
			<div :class="[$style.name, $style.fromRight]">シュリンピア<span :class="$style.year">{{ review.year }}</span></div>
		</div>
	</div>
	<div :class="$style.user">
		<MkAvatar :user="review.me" :class="$style.avatar"/>
		<MkUserName :user="review.me" :class="$style.userName"/>
	</div>
	<p :class="$style.message">{{ message.slice(0, typed) }}<span :class="$style.untyped">{{ message.slice(typed) }}</span></p>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import type { SlideProps } from '../types.js';
import { prefer } from '@/preferences.js';

const props = defineProps<SlideProps>();

/** 文章を打ち始めるまでの時間と、1文字にかける時間 (ミリ秒) */
const TYPING_DELAY = 2600;
const TYPING_INTERVAL = 30;

const message = `${props.review.year}年、あなたがシュリンピアで\nどんな風に過ごしたか。\nこの雲の上で、一緒に振り返りましょう。`;
const typed = computed(() => {
	if (!prefer.s.animation) return message.length;
	return Math.max(0, Math.floor((props.elapsed - TYPING_DELAY) / TYPING_INTERVAL));
});
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 7cqh;
}

.logo {
	display: flex;
	align-items: center;
	gap: 4cqw;
	color: var(--primary);
	font-weight: bold;
	line-height: 1.3;
	white-space: nowrap;
}

.fromRight {
	animation: fromRight 0.8s cubic-bezier(0.2, 0.8, 0.3, 1) both;
}

.symbol {
	animation-delay: 0.5s;
	width: 22cqw;
	height: 22cqw;
}

.tagline {
	animation-delay: 0.8s;
	font-size: 4.5cqw;
}

.name {
	animation-delay: 1.1s;
	font-size: 7cqw;
}

.year {
	margin-left: 1.5cqw;
	font-size: 5.5cqw;
}

.user {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 2.5cqh;
	max-width: 100%;
	animation: fromBelow 0.8s 1.7s cubic-bezier(0.2, 0.8, 0.3, 1) both;
}

.avatar {
	width: 25cqw;
	height: 25cqw;
}

.userName {
	max-width: 100%;
	overflow: clip;
	color: var(--foreground-strong);
	font-size: 5cqw;
	font-weight: bold;
	text-overflow: ellipsis;
	white-space: nowrap;

	/* 横長の絵文字だけで名前の欄が埋まらないようにする */
	img {
		max-width: 6em;
		object-fit: contain;
	}
}

.message {
	margin: 0;
	color: var(--dimmed);
	font-size: 4cqw;
	line-height: 1.6;
	white-space: pre-line;
}

/* 打ち終わる前から場所を取っておき、行の位置がずれないようにする */
.untyped {
	opacity: 0;
}

@keyframes fromRight {
	from { opacity: 0; transform: translateX(20cqw); }
}

@keyframes fromBelow {
	from { opacity: 0; transform: translateY(8cqh); }
}
</style>
