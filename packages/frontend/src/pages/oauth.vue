<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithAnimBg>
	<div :class="$style.formContainer">
		<div :class="$style.form">
			<MkAuthConfirm
				ref="authRoot"
				:name="name"
				:icon="logo"
				:permissions="permissions"
				:waitOnDeny="true"
				:requiresMcp="requiresMcp"
				@accept="onAccept"
				@deny="onDeny"
			>
				<!-- #region shrimpia -->
				<template #consentAdditionalInfo>
					<div class="_gaps_s" :class="$style.hosts">
						<div v-if="clientHost">
							<div>{{ i18n.ts._auth.clientHost }}</div>
							<div class="_monospace" :class="$style.host">{{ clientHost }}</div>
						</div>
						<div v-if="redirectHost">
							<div>{{ i18n.ts._auth.redirectHost }}</div>
							<div class="_monospace" :class="$style.host">{{ redirectHost }}</div>
						</div>
					</div>
					<MkInfo v-if="isLoopback" warn>{{ i18n.ts._auth.redirectToLoopbackWarning }}</MkInfo>
				</template>
				<!-- #endregion -->
			</MkAuthConfirm>
		</div>
	</div>
</PageWithAnimBg>
</template>

<script lang="ts" setup>
import { definePage } from '@/page.js';
import MkAuthConfirm from '@/components/MkAuthConfirm.vue';
// #region shrimpia
import MkInfo from '@/components/MkInfo.vue';
import { i18n } from '@/i18n.js';
// #endregion

const transactionIdMeta = window.document.querySelector<HTMLMetaElement>('meta[name="misskey:oauth:transaction-id"]');
if (transactionIdMeta) {
	transactionIdMeta.remove();
}

const name = window.document.querySelector<HTMLMetaElement>('meta[name="misskey:oauth:client-name"]')?.content;
const logo = window.document.querySelector<HTMLMetaElement>('meta[name="misskey:oauth:client-logo"]')?.content;
// #region shrimpia misskey-jsのpermissionsにはMCPスコープがないため、文言の有無で絞り込む
const permissions = window.document.querySelector<HTMLMetaElement>('meta[name="misskey:oauth:scope"]')?.content.split(' ').filter((p): p is keyof typeof i18n.ts._permissions => Object.hasOwn(i18n.ts._permissions, p)) ?? [];
const requiresMcp = permissions.some(p => p.startsWith('mcp:'));

const clientId = window.document.querySelector<HTMLMetaElement>('meta[name="misskey:oauth:client-id"]')?.content;
const clientHost = clientId ? new URL(clientId).host : null;
const redirectUri = window.document.querySelector<HTMLMetaElement>('meta[name="misskey:oauth:redirect-uri"]')?.content;
const redirectUrl = redirectUri ? new URL(redirectUri) : null;
// アプリ独自のスキームではホスト名に意味がないので、スキームを表示する
const redirectHost = redirectUrl && (['http:', 'https:'].includes(redirectUrl.protocol) ? redirectUrl.host : redirectUrl.protocol);
const isLoopback = redirectUrl != null && ['localhost', '127.0.0.1', '[::1]'].includes(redirectUrl.hostname);
// #endregion

function doPost(token: string, decision: 'accept' | 'deny') {
	const form = window.document.createElement('form');
	form.action = '/oauth/decision';
	form.method = 'post';
	form.acceptCharset = 'utf-8';

	const loginToken = window.document.createElement('input');
	loginToken.type = 'hidden';
	loginToken.name = 'login_token';
	loginToken.value = token;
	form.appendChild(loginToken);

	const transactionId = window.document.createElement('input');
	transactionId.type = 'hidden';
	transactionId.name = 'transaction_id';
	transactionId.value = transactionIdMeta?.content ?? '';
	form.appendChild(transactionId);

	if (decision === 'deny') {
		const cancel = window.document.createElement('input');
		cancel.type = 'hidden';
		cancel.name = 'cancel';
		cancel.value = 'cancel';
		form.appendChild(cancel);
	}

	window.document.body.appendChild(form);
	form.submit();
}

function onAccept(token: string) {
	doPost(token, 'accept');
}

function onDeny(token: string) {
	doPost(token, 'deny');
}

definePage(() => ({
	title: 'OAuth',
	icon: 'ti ti-apps',
}));
</script>

<style lang="scss" module>
.formContainer {
	min-height: 100svh;
	padding: 32px 32px calc(env(safe-area-inset-bottom, 0px) + 32px) 32px;
	box-sizing: border-box;
	display: grid;
	place-content: center;
}

.form {
	position: relative;
	z-index: 10;
	border-radius: var(--MI-radius);
	background-color: var(--MI_THEME-panel);
	box-shadow: 0 8px 16px rgba(0, 0, 0, 0.1);
	overflow: clip;
	max-width: 500px;
	width: calc(100vw - 64px);
	height: min(65svh, calc(100svh - calc(env(safe-area-inset-bottom, 0px) + 64px)));
	overflow-y: scroll;
}

/* #region shrimpia */
.hosts {
	padding: 16px;
	border-radius: var(--MI-radius);
	background-color: var(--MI_THEME-bg);
}

.host {
	font-weight: bold;
	overflow-wrap: anywhere;
}
/* #endregion */
</style>
