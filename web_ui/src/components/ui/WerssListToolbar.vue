<template>
  <section class="werss-list-toolbar" aria-label="列表工具栏">
    <div
      v-if="$slots.default || $slots.left || $slots.search || $slots.filters"
      class="werss-list-toolbar__group werss-list-toolbar__left"
    >
      <div v-if="$slots.default || $slots.left" class="werss-list-toolbar__slot">
        <slot name="left">
          <slot />
        </slot>
      </div>
      <div v-if="$slots.search" class="werss-list-toolbar__slot werss-list-toolbar__search">
        <slot name="search" />
      </div>
      <div v-if="$slots.filters" class="werss-list-toolbar__slot">
        <slot name="filters" />
      </div>
    </div>
    <div
      v-if="$slots.right || $slots.refresh || $slots.columns || $slots.more"
      class="werss-list-toolbar__group werss-list-toolbar__right"
    >
      <div v-if="$slots.refresh" class="werss-list-toolbar__slot">
        <slot name="refresh" />
      </div>
      <div v-if="$slots.columns" class="werss-list-toolbar__slot">
        <slot name="columns" />
      </div>
      <div v-if="$slots.more" class="werss-list-toolbar__slot">
        <slot name="more" />
      </div>
      <div v-if="$slots.right" class="werss-list-toolbar__slot">
        <slot name="right" />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { VNode } from 'vue'

defineSlots<{
  default?(): VNode[]
  left?(): VNode[]
  right?(): VNode[]
  search?(): VNode[]
  filters?(): VNode[]
  refresh?(): VNode[]
  columns?(): VNode[]
  more?(): VNode[]
}>()
</script>

<style scoped>
.werss-list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  width: 100%;
  min-width: 0;
  gap: var(--werss-space-3);
  padding: var(--werss-space-3) 0;
}

.werss-list-toolbar__group {
  display: flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  gap: var(--werss-space-2);
}

.werss-list-toolbar__left {
  flex: 1 1 auto;
}

.werss-list-toolbar__right {
  flex: 0 1 auto;
  justify-content: flex-end;
}

.werss-list-toolbar__slot {
  min-width: 0;
  max-width: 100%;
}

.werss-list-toolbar__search {
  flex: 1 1 auto;
}

@media (max-width: 1199px) {
  .werss-list-toolbar {
    gap: var(--werss-space-2);
    padding: var(--werss-space-2) 0;
  }

  .werss-list-toolbar__group {
    flex-wrap: nowrap;
    flex-basis: auto;
    gap: var(--werss-space-1);
  }

  .werss-list-toolbar__left {
    flex-grow: 1;
    overflow-x: auto;
  }

  .werss-list-toolbar__right {
    flex-shrink: 0;
    margin-left: auto;
  }
}
</style>
