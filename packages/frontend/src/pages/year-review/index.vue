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
	/** 1 にすると、サーバーからデータを取得せずにダミーデータを表示する。サードパーティのクライアントでの表示確認にも使う */
	mock?: string;
	slide?: string;
}>();

const router = useRouter();

const review = shallowRef<YearReview | null>(null);
const fetching = ref(true);
const failed = ref(false);

const fullPath = router.getCurrentFullPath();
let active = false;
let loadId = 0;
let closePlayer: (() => void) | null = null;

async function init() {
	const id = ++loadId;
	fetching.value = true;
	failed.value = false;
	try {
		const year = Number(props.year);
		let result: YearReview | null = null;
		if (Number.isSafeInteger(year)) {
			if (props.mock === '1') {
				const { createMockYearReview } = await import('./mock.js');
				result = createMockYearReview(year);
			} else {
				result = await loadYearReview(year);
			}
		}
		if (id !== loadId) return;
		review.value = result;
		openPlayer();
	} catch (err) {
		if (id !== loadId) return;
		console.error(err);
		failed.value = true;
	}
	fetching.value = false;
}

/** 投稿フォームなどを上に重ねられるよう、ほかのダイアログと同じ場所に描画する */
function openPlayer() {
	if (closePlayer != null || review.value == null) return;
	const { dispose } = os.popup(XPlayer, {
		review: review.value,
		initialSlide: props.slide,
	}, {
		close: () => {
			disposePlayer();
			router.replaceByPath('/');
		},
	});
	closePlayer = dispose;
}

function disposePlayer() {
	closePlayer?.();
	closePlayer = null;
}

/** ページはキャッシュされるので、表示されるたびに取得し直す */
function enter() {
	if (active) return;
	active = true;
	init();
}

function leave() {
	active = false;
	loadId++;
	disposePlayer();
}

onActivated(enter);
onDeactivated(leave);
onBeforeUnmount(leave);

// ページを重ねて表示する設定では、ほかのページに移っても onDeactivated が呼ばれない
router.useListener('change', () => {
	if (router.getCurrentFullPath() === fullPath) {
		enter();
	} else {
		leave();
	}
});

enter();

definePage(computed(() => ({
	title: `${props.year}年の振り返り`,
	icon: 'ti ti-sparkles',
})));
</script>
