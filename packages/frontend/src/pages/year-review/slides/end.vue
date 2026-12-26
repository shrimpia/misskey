<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="$style.message">{{ review.year + 1 }}年も、<br/>シュリンピアを<br/>よろしくお願いします</div>
	<MkButton primary rounded @click="share"><i class="ti ti-pencil"></i> 感想を投稿する</MkButton>
	<MkButton rounded @click="emit('replay')"><i class="ti ti-reload"></i> もう一度見る</MkButton>
	<MkButton rounded @click="emit('close')">{{ i18n.ts.close }}</MkButton>
</div>
</template>

<script lang="ts" setup>
import type { SlideProps } from '../types.js';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

const props = defineProps<SlideProps>();

const emit = defineEmits<{
	(ev: 'replay'): void;
	(ev: 'close'): void;
}>();

async function share(ev: PointerEvent) {
	const button = ev.currentTarget as HTMLElement | null;
	await os.post({ initialText: `\n\n#あなたのシュリンピア${props.review.year}` });
	button?.focus();
}
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 16px;
	animation: appear 0.8s both;
}

.message {
	color: var(--primary);
	margin-bottom: 24px;
	font-size: 7cqw;
	font-weight: bold;
	text-align: center;
}

@keyframes appear {
	from { opacity: 0; }
}
</style>
