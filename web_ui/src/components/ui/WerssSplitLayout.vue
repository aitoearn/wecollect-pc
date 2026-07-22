<template>
  <div class="werss-split-layout" :style="splitStyle">
    <aside class="werss-split-layout__aside">
      <slot name="aside" />
    </aside>
    <section class="werss-split-layout__main" aria-label="主要内容">
      <slot name="main" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { VNode } from 'vue'

const props = withDefaults(defineProps<{
  sidebarWidth?: number
}>(), {
  sidebarWidth: 216,
})

defineSlots<{
  aside?(): VNode[]
  main?(): VNode[]
}>()

const splitStyle = computed(() => {
  const requestedWidth = Number.isFinite(props.sidebarWidth) ? props.sidebarWidth : 216
  const sidebarWidth = Math.min(224, Math.max(208, requestedWidth))

  return {
    '--werss-split-sidebar-width': `${sidebarWidth}px`,
  }
})
</script>

<style scoped>
.werss-split-layout {
  display: grid;
  grid-template-columns: var(--werss-split-sidebar-width) minmax(0, 1fr);
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--werss-surface);
}

.werss-split-layout__aside {
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--werss-surface-muted);
  border-right: 1px solid var(--werss-border);
  overscroll-behavior: contain;
}

.werss-split-layout__main {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  background: var(--werss-surface);
  overscroll-behavior: contain;
}
</style>
