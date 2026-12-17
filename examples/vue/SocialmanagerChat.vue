<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import { MessagingWidget } from "@socialmanager/messaging-widget";

const props = defineProps<{ widgetId: string; apiBaseUrl: string }>();
onMounted(() => void MessagingWidget.init({ widgetId: props.widgetId, apiBaseUrl: props.apiBaseUrl }));
onBeforeUnmount(() => MessagingWidget.destroy());
</script>

<template></template>
