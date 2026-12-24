<script setup lang="ts">
import { computed } from 'vue';
import { i18n } from '@core/i18n';
import RuntimeCreationOptions from '@core/components/shared/RuntimeCreationOptions.vue';
defineEmits<{ change: [options: Readonly<Record<string, unknown>>, ready: boolean] }>();
const names = ['godot', 'Godot'];
const searchDirectories = [
  'C:/Godot',
  'D:/Godot',
  'E:/Godot',
  'F:/Godot',
  '/Applications/Godot.app/Contents/MacOS',
  '/Applications/Godot_mono.app/Contents/MacOS',
  '/Applications',
  '/usr/local/bin',
  '/usr/bin',
  '/opt/godot',
  '/opt',
  '/snap/bin'
];
const downloadUrl = 'https://godotengine.org/download';
const installHint = computed(() =>
  i18n.global.locale.value === 'zh-CN'
    ? '未安装时可前往 Godot 官网下载 Godot 4，安装后点击「重新检测」即可自动识别。'
    : 'Install Godot 4 from the official site, then click Rescan.'
);
</script>

<template>
  <RuntimeCreationOptions
    label="Godot"
    :names="names"
    :search-directories="searchDirectories"
    required-version-prefix="4."
    :download-url="downloadUrl"
    :install-hint="installHint"
    @change="(options, ready) => $emit('change', options, ready)"
  />
</template>
