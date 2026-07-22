<template>
  <section class="werss-state-panel" :aria-busy="isBusy">
    <div
      v-if="state === 'initial-loading'"
      class="werss-state-panel__center"
      role="status"
      aria-live="polite"
    >
      <a-spin :loading="true" tip="正在加载" />
    </div>

    <div
      v-else-if="state === 'empty'"
      class="werss-state-panel__center"
      role="status"
      aria-live="polite"
    >
      <a-empty>
        <div class="werss-state-panel__empty-copy">
          <strong class="werss-state-panel__title">{{ title || '暂无数据' }}</strong>
          <p v-if="description" class="werss-state-panel__description">
            {{ description }}
          </p>
        </div>
      </a-empty>
      <div v-if="$slots.action || retryable" class="werss-state-panel__action">
        <!-- retryable 始终提供默认重试操作，action 插槽仅用于追加自定义操作。 -->
        <a-button v-if="retryable" @click="retry">重试</a-button>
        <slot v-if="$slots.action" name="action" :retry="retry" />
      </div>
    </div>

    <div
      v-else-if="state === 'error'"
      class="werss-state-panel__center"
      role="alert"
      aria-live="assertive"
    >
      <a-result
        status="error"
        :title="title || '加载失败'"
        :subtitle="description || '请稍后重试'"
      >
        <template v-if="$slots.action || retryable" #extra>
          <div class="werss-state-panel__action">
            <a-button v-if="retryable" type="primary" @click="retry">重试</a-button>
            <slot v-if="$slots.action" name="action" :retry="retry" />
          </div>
        </template>
      </a-result>
    </div>

    <div
      v-else
      class="werss-state-panel__content"
      :role="state === 'refreshing' ? 'status' : undefined"
      :aria-live="state === 'refreshing' ? 'polite' : undefined"
      :aria-label="state === 'refreshing' ? '正在刷新' : undefined"
    >
      <a-spin :loading="state === 'refreshing'" tip="正在刷新">
        <slot />
      </a-spin>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { VNode } from 'vue'

type ViewState = 'initial-loading' | 'refreshing' | 'empty' | 'error' | 'data'

const props = withDefaults(defineProps<{
  state: ViewState
  title?: string
  description?: string
  retryable?: boolean
}>(), {
  title: '',
  description: '',
  retryable: false,
})

const emit = defineEmits<{
  retry: []
}>()

defineSlots<{
  default?(): VNode[]
  action?(props: { retry: () => void }): VNode[]
}>()

const isBusy = computed(() => (
  props.state === 'initial-loading' || props.state === 'refreshing'
))

function retry() {
  emit('retry')
}
</script>

<style scoped>
.werss-state-panel {
  width: 100%;
  min-width: 0;
  min-height: 100%;
}

.werss-state-panel__center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 280px;
  padding: var(--werss-space-8) var(--werss-space-6);
}

.werss-state-panel__empty-copy {
  text-align: center;
}

.werss-state-panel__title {
  color: var(--werss-text);
  font-size: var(--werss-font-size-md);
  font-weight: var(--werss-font-weight-medium);
}

.werss-state-panel__description {
  margin: var(--werss-space-2) 0 0;
  color: var(--werss-text-secondary);
  font-size: var(--werss-font-size-sm);
  line-height: var(--werss-line-height-normal);
  text-align: center;
}

.werss-state-panel__action {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--werss-space-2);
  margin-top: var(--werss-space-4);
}

.werss-state-panel__content {
  width: 100%;
  min-height: 100%;
}

.werss-state-panel__content :deep(.arco-spin) {
  width: 100%;
  min-height: 100%;
}

.werss-state-panel__content :deep(.arco-spin-mask) {
  background: var(--color-mask-bg);
}

@media (max-width: 1199px) {
  .werss-state-panel__center {
    min-height: 220px;
    padding: var(--werss-space-6) var(--werss-space-4);
  }
}
</style>
