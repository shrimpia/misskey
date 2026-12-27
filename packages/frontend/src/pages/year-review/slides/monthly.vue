<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">月ごとの投稿数</h2>
	<div :class="$style.legend">
		<span><span :class="$style.legendBar"></span>月の合計</span>
		<span><span :class="$style.legendLine"></span>1日ごと</span>
	</div>
	<ol :class="$style.chart">
		<li v-for="(days, i) in months" :key="i" :class="$style.month" :style="{ '--row': i + 1, '--delay': `${0.4 + i * 0.1}s` }">
			<div :class="$style.label">{{ i + 1 }}月</div>
			<div :class="$style.track">
				<div :class="$style.bar" :style="{ width: `${sum(days) / monthlyMax * 100}%` }"></div>
			</div>
			<svg :class="$style.daily" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
				<polyline :points="getPoints(days)" vector-effect="non-scaling-stroke"/>
			</svg>
			<div :class="$style.count">{{ number(sum(days)) }}</div>
		</li>
	</ol>
</div>
</template>

<script lang="ts" setup>
import type { SlideProps } from '../types.js';
import number from '@/filters/number.js';

const props = defineProps<SlideProps>();

const { year, dailyPosts } = props.review;
const sum = (counts: number[]) => counts.reduce((total, count) => total + count, 0);

let offset = 0;
const months = Array.from({ length: 12 }, (_, i) => {
	const days = new Date(year, i + 1, 0).getDate();
	return dailyPosts.slice(offset, offset += days);
});
const monthlyMax = Math.max(...months.map(sum));

// 折れ線は、月の行の中を1日から末日へ左から右に進む。高さは1年でいちばん多い日に合わせる
const dailyMax = Math.max(...dailyPosts);

function getPoints(days: number[]) {
	return days.map((count, day) => `${day / (days.length - 1)},${1 - count / dailyMax}`).join(' ');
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
	font-size: 9cqw;
	text-align: center;
}

.legend {
	display: flex;
	justify-content: center;
	gap: 5cqw;
	margin: 0.5cqh 0 1.5cqh;
	font-size: 3.5cqw;
}

.legendBar,
.legendLine {
	display: inline-block;
	width: 1em;
	margin-right: 0.4em;
	vertical-align: middle;
}

.legendBar {
	height: 1em;
	background: var(--bar);
}

.legendLine {
	height: 2px;
	background: var(--line);
}

.chart {
	flex: 1;
	display: grid;
	grid-template-columns: auto 1fr auto;
	grid-template-rows: repeat(12, minmax(0, 1fr));
	column-gap: 3cqw;
	align-items: center;
	min-height: 0;
	margin: 0;
	padding: 0;
	font-size: 4cqw;
	list-style: none;
}

.month {
	display: contents;
}

.label {
	grid-area: var(--row) / 1;
	text-align: right;
}

.track {
	grid-area: var(--row) / 2;
	height: 60%;
}

.bar {
	height: 100%;
	background: var(--bar);
	transform-origin: left;
	animation: grow 0.8s var(--delay) cubic-bezier(0.2, 0.8, 0.3, 1) both;
}

.count {
	grid-area: var(--row) / 3;
	font-weight: bold;
	font-variant-numeric: tabular-nums;
	text-align: right;
	animation: appear 0.4s calc(var(--delay) + 0.5s) both;
}

.daily {
	grid-area: var(--row) / 2;
	width: 100%;
	height: 80%;
	overflow: visible;
	fill: none;
	stroke: var(--line);
	stroke-width: 1.5px;
	stroke-linejoin: round;
	animation: draw 1.2s calc(var(--delay) + 0.6s) linear both;
}

@keyframes draw {
	from { clip-path: inset(-4px 100% -4px 0); }
	to { clip-path: inset(-4px 0); }
}

@keyframes grow {
	from { transform: scaleX(0); }
}

@keyframes appear {
	from { opacity: 0; }
}
</style>
