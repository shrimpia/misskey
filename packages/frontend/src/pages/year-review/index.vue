<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader>
	<div class="_spacer" style="--MI_SPACER-w: 700px;">
		<MkLoading v-if="fetching"/>
		<MkError v-else-if="failed" @retry="init()"/>
		<MkResult v-else-if="review == null" type="empty" text="この年の振り返りはありません"/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, shallowRef } from 'vue';
import XPlayer from './player.vue';
import { loadYearReview } from './load.js';
import type { YearReview } from './types.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';

const props = defineProps<{
	year: string;
	/** デザイン確認用。開発ビルドでのみ有効 */
	mock?: string;
	slide?: string;
}>();

const router = useRouter();

const review = shallowRef<YearReview | null>(null);
const fetching = ref(true);
const failed = ref(false);

let active = true;
let closePlayer: (() => void) | null = null;

async function init() {
	fetching.value = true;
	failed.value = false;
	try {
		if (_DEV_ && props.mock != null) {
			const { createMockYearReview } = await import('./mock.js');
			review.value = createMockYearReview(Number(props.year));
		} else {
			review.value = await loadYearReview(props.year);
		}
		openPlayer();
	} catch (err) {
		console.error(err);
		failed.value = true;
	} finally {
		fetching.value = false;
	}
}

/** 投稿フォームなどを上に重ねられるよう、ほかのダイアログと同じ場所に描画する */
function openPlayer() {
	if (!active || closePlayer != null || review.value == null) return;
	const { dispose } = os.popup(XPlayer, {
		review: review.value,
		initialSlide: props.slide,
	}, {
		close: () => {
			disposePlayer();
			router.pushByPath('/');
		},
	});
	closePlayer = dispose;
}

function disposePlayer() {
	closePlayer?.();
	closePlayer = null;
}

function leave() {
	active = false;
	disposePlayer();
}

onActivated(() => {
	active = true;
	openPlayer();
});
onDeactivated(leave);
onBeforeUnmount(leave);

init();

definePage(computed(() => ({
	title: `${props.year}年の振り返り`,
	icon: 'ti ti-sparkles',
})));
</script>
