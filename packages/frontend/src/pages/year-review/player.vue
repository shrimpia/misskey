<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	ref="rootEl"
	:class="[$style.root, { [$style.paused]: paused, [$style.noAnimation]: !prefer.s.animation }]"
	:style="{
		zIndex,
		'--slide-duration': `${motion.duration}ms`,
		'--slide-easing': motion.easing,
		'--slide-x': `${motion.horizontal.content * 100}vw`,
		'--slide-y': `${motion.vertical.content * 100}vh`,
	}"
	role="dialog"
	aria-modal="true"
	aria-label="1年の振り返り"
	tabindex="-1"
	@keydown="onKeydown"
	@pointerdown="onPointerdown"
	@pointerup="onPointerup"
	@click="onClick"
	@pointercancel="releaseHold"
	@pointerleave="releaseHold"
	@contextmenu.prevent
>
	<div :class="$style.announcement" aria-live="polite">{{ announcement }}</div>

	<XBackground :class="$style.background" :column="current.column" :row="index - current.column" :columns="columns" :rows="rows"/>

	<div :class="$style.stage">
		<Transition
			type="transition"
			:enterActiveClass="$style.slideActive"
			:leaveActiveClass="$style.slideActive"
			:enterFromClass="direction ? $style[`enter_${direction}`] : ''"
			:leaveToClass="direction ? $style[`leave_${direction}`] : $style.slideGone"
		>
			<component
				:is="current.def.component"
				:key="`${current.def.id}:${current.page}:${playCount}`"
				:class="$style.slide"
				:review="review"
				:page="current.page"
				:elapsed="elapsed"
				:duration="current.duration"
				@replay="goTo(0)"
				@close="emit('close')"
			/>
		</Transition>

		<div ref="headerEl" :class="$style.header">
			<div :class="$style.progress" aria-hidden="true">
				<div v-for="(_, i) in slides" :key="i" :class="$style.progressTrack">
					<div :class="$style.progressValue" :style="{ transform: `scaleX(${getProgress(i)})` }"></div>
				</div>
			</div>
			<div :class="$style.controls">
				<button class="_button" :class="$style.control" :aria-label="pausedByUser ? '再生' : '一時停止'" @click="pausedByUser = !pausedByUser">
					<i :class="pausedByUser ? 'ti ti-player-play' : 'ti ti-player-pause'"></i>
				</button>
				<button class="_button" :class="$style.control" :aria-label="i18n.ts.close" @click="emit('close')">
					<i class="ti ti-x"></i>
				</button>
			</div>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import XBackground from './background.vue';
import { motion } from './motion.js';
import { slideDefs } from './slides.js';
import type { YearReview } from './types.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';
import { focusTrap } from '@/utility/focus-trap.js';

const props = defineProps<{
	review: YearReview;
	/** 最初に表示するスライドの ID */
	initialSlide?: string;
}>();

const emit = defineEmits<{
	(ev: 'close'): void;
}>();

/** これより長く押したら、タップではなく長押しでの一時停止とみなす */
const HOLD_THRESHOLD = 250;

const slides = slideDefs
	.filter(def => def.isAvailable?.(props.review) ?? true)
	.flatMap((def, column) => {
		const duration = typeof def.duration === 'function' ? def.duration(props.review) : def.duration;
		return Array.from({ length: def.pages?.(props.review) ?? 1 }, (_, page) => ({ def, column, page, duration }));
	});
const columns = slides.at(-1)!.column + 1;
// 横にも縦にも動くのは一度に片方だけなので、縦に動いた回数は index - column になる
const rows = slides.length - columns + 1;

const rootEl = useTemplateRef('rootEl');
const headerEl = useTemplateRef('headerEl');
const zIndex = os.claimZIndex('low');
const index = ref(Math.max(0, slides.findIndex(slide => slide.def.id === props.initialSlide)));
const playCount = ref(0);
const direction = ref<'left' | 'right' | 'up' | 'down' | null>(null);
const elapsed = ref(0);
const pausedByUser = ref(false);
const heldAt = ref<number | null>(null);
const hidden = ref(window.document.hidden);

const current = computed(() => slides[index.value]);
const announcement = computed(() => {
	const { def, page } = current.value;
	return typeof def.label === 'function' ? def.label(props.review, page) : def.label;
});
const paused = computed(() => pausedByUser.value || heldAt.value != null || hidden.value);

function getProgress(i: number) {
	if (i !== index.value) return i < index.value ? 1 : 0;
	const duration = current.value.duration;
	return duration == null ? 1 : Math.min(1, elapsed.value / duration);
}

/** 視点が動く向き。同じスライドの中では、先のページほど上にある */
function getDirection(from: number, to: number) {
	if (from === to) return null;
	if (slides[from].column === slides[to].column) return to > from ? 'up' : 'down';
	return to > from ? 'right' : 'left';
}

function goTo(i: number) {
	const target = Math.min(Math.max(i, 0), slides.length - 1);
	direction.value = getDirection(index.value, target);
	index.value = target;
	elapsed.value = 0;
	// 止めたまま移ると、登場アニメーションが始まらず中身が見えない
	pausedByUser.value = false;
	playCount.value++;

	// フォーカス中の要素が前のスライドごと消えると、キー操作を受け取れなくなる
	if (!headerEl.value?.contains(window.document.activeElement)) rootEl.value?.focus();
}

function next() {
	if (index.value < slides.length - 1) goTo(index.value + 1);
}

function isInteractive(target: EventTarget | null) {
	return target instanceof Element && target.closest('button, a') != null;
}

let tapped = false;

function onPointerdown(ev: PointerEvent) {
	tapped = false;
	if (ev.button !== 0 || isInteractive(ev.target)) return;
	heldAt.value = performance.now();
}

function releaseHold() {
	heldAt.value = null;
}

function onPointerup() {
	tapped = heldAt.value != null && performance.now() - heldAt.value < HOLD_THRESHOLD;
	releaseHold();
}

// pointerup で切り替えると、続けて発火する click が次のスライドのボタンに当たる
function onClick(ev: MouseEvent) {
	if (!tapped || rootEl.value == null) return;
	tapped = false;

	if (ev.clientX < rootEl.value.clientWidth / 3) {
		goTo(index.value - 1);
	} else {
		next();
	}
}

function onKeydown(ev: KeyboardEvent) {
	if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
	// 裏の画面のショートカットを動かさない
	ev.stopPropagation();

	switch (ev.key) {
		case 'ArrowLeft': goTo(index.value - 1); break;
		case 'ArrowRight': next(); break;
		case 'Escape': emit('close'); break;
		case ' ':
			if (isInteractive(ev.target)) return;
			pausedByUser.value = !pausedByUser.value;
			break;
		default: return;
	}
	ev.preventDefault();
}

function onVisibilitychange() {
	hidden.value = window.document.hidden;
	// 隠れていた時間を経過時間に含めない
	lastTime = null;
}

let frame: number;
let releaseFocusTrap: (() => void) | null = null;
let lastTime: number | null = null;

function tick(time: number) {
	frame = window.requestAnimationFrame(tick);
	const delta = lastTime == null ? 0 : time - lastTime;
	lastTime = time;
	// 更新のお知らせなどのダイアログが上に重なっている間は、裏で進めない
	if (paused.value || current.value.duration == null || rootEl.value?.closest('[inert]') != null) return;

	elapsed.value += delta;
	if (elapsed.value >= current.value.duration) next();
}

onMounted(() => {
	if (rootEl.value != null) {
		releaseFocusTrap = focusTrap(rootEl.value, { zIndex }).release;
		rootEl.value.focus();
	}
	window.document.addEventListener('visibilitychange', onVisibilitychange);
	frame = window.requestAnimationFrame(tick);
});

onBeforeUnmount(() => {
	releaseFocusTrap?.();
	window.document.removeEventListener('visibilitychange', onVisibilitychange);
	window.cancelAnimationFrame(frame);
});
</script>

<style lang="scss" module>
/* Lutica Design System の色。ユーザーのテーマによらず、ライトとダークだけを切り替える */
.root {
	--background: #ffe5e4;
	--panel: #f8eeed;
	--panel-button: #fffafa;
	--foreground: #393535;
	--foreground-strong: #000000;
	--divider: #dcbcbc;
	--dimmed: #495a6b;
	--brand: #f24149;
	--primary: #d30e17;
	--primary-fg: #ffffff;
	--danger: #be0c15;
	--shadow-sm: 0 1px 2px rgba(60, 20, 22, 0.08);
	--cloud: color-mix(in srgb, var(--brand) 70%, var(--background));
	--bar: color-mix(in srgb, var(--brand) 60%, var(--background));
	--line: var(--primary);
}

:global(html[data-color-scheme=dark]) .root {
	--background: #0f0f1a;
	--panel: #161625;
	--panel-button: #2e2e45;
	--foreground: #c9baba;
	--foreground-strong: #e1e1e1;
	--divider: #303046;
	--dimmed: #a59ea3;
	--primary: var(--brand);
	--primary-fg: #000000;
	--danger: #f44336;
	--shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.3);
	--cloud: color-mix(in srgb, var(--brand) 35%, var(--background));
	--line: var(--foreground-strong);
}

.root {
	/* 中で使う Misskey の部品にも同じ色を使わせる */
	--MI_THEME-bg: var(--background);
	--MI_THEME-panel: var(--panel);
	--MI_THEME-fg: var(--foreground);
	--MI_THEME-fgHighlighted: var(--foreground-strong);
	--MI_THEME-divider: var(--divider);
	--MI_THEME-accent: var(--primary);
	--MI_THEME-fgOnAccent: var(--primary-fg);
	--MI_THEME-buttonGradateA: var(--primary);
	--MI_THEME-buttonGradateB: var(--primary);
	--MI_THEME-buttonBg: var(--panel-button);
	--MI_THEME-buttonHoverBg: color-mix(in srgb, var(--panel-button) 90%, var(--foreground));
	--MI_THEME-link: var(--primary);
	--MI_THEME-hashtag: var(--primary);
	--MI_THEME-mention: var(--primary);
	--MI_THEME-mentionMe: var(--primary);
	--MI_THEME-focus: var(--primary);
	--MI_THEME-error: var(--danger);

	position: fixed;
	inset: 0;
	display: flex;
	justify-content: center;
	overflow: clip;
	outline: none;
	color: var(--foreground);
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
	touch-action: manipulation;
}

.announcement {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: clip;
	clip-path: inset(50%);
}

/* スライドの中では cqw / cqh で、この枠を基準にした大きさを指定できる */
.stage {
	position: relative;
	width: 100%;
	max-width: calc(100dvh * 9 / 16);
	height: 100dvh;
	container-type: size;
}

@media (max-width: 500px) {
	.stage {
		max-width: none;
	}
}

.slide {
	position: absolute;
	inset: 0;
	box-sizing: border-box;
	/* 下はいちばん高い雲のぶん空ける */
	padding: calc(64px + env(safe-area-inset-top, 0px)) 24px calc((100vw + 100vh) * 0.09 + env(safe-area-inset-bottom, 0px));
}

/* transform は各スライドの登場アニメーションが使うので、重ならない translate で動かす */
.slideActive {
	pointer-events: none;
	transition: translate var(--slide-duration) var(--slide-easing);
}

.enter_right,
.leave_left {
	translate: var(--slide-x);
}

.enter_left,
.leave_right {
	translate: calc(var(--slide-x) * -1);
}

.enter_up,
.leave_down {
	translate: 0 calc(var(--slide-y) * -1);
}

.enter_down,
.leave_up {
	translate: 0 var(--slide-y);
}

.slideGone {
	visibility: hidden;
}

.header {
	position: absolute;
	top: env(safe-area-inset-top, 0px);
	left: 0;
	right: 0;
	padding: 8px 12px;
}

.progress {
	display: flex;
	gap: 4px;
}

.progressTrack {
	flex: 1;
	height: 3px;
	overflow: clip;
	border-radius: 999px;
	background: color-mix(in srgb, var(--foreground) 25%, transparent);
}

.progressValue {
	height: 100%;
	background: var(--foreground);
	transform-origin: left;
}

.controls {
	display: flex;
	justify-content: flex-end;
}

.control {
	width: 40px;
	height: 40px;
	font-size: 18px;
}

.paused .slide,
.paused .slide *,
.paused .background *,
.noAnimation .background * {
	animation-play-state: paused !important;
}

.noAnimation .slide,
.noAnimation .slide * {
	animation: none !important;
}

.noAnimation .slide,
.noAnimation .background * {
	transition: none !important;
}
</style>
