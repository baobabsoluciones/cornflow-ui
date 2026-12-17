<!--
  CoreCard: a block of a page (a chart, a table, a group of figures) on a white surface, with its
  title, an optional subtitle (the unit or the scope of what it shows) and an optional icon.

  - `actions` slot: buttons or controls beside the title.
  - `flush`: the body goes edge to edge, for a table that draws its own padding.
  - `footer` slot: a line under the body (a legend, a total).
  - The body gives way to its state while it has nothing to show, first match wins:
    - `loading`: a placeholder of `body-height` px.
    - `error`: the message, with "Try again" when the page listens to `retry`.
    - `empty`: a note that there is nothing to show; a text replaces the default one, and the
      `empty` slot replaces the note.
    `body-height` also keeps the card's height while it changes state.

  <CoreCard title="Production per day" subtitle="Units" icon="mdi-chart-bar">
    <template #actions><CoreSegmentedControl … /></template>
    …
  </CoreCard>
-->
<template>
  <section class="core-card" :class="{ 'core-card--flush': flush }">
    <header v-if="title || $slots.actions" class="core-card__header">
      <span v-if="icon" class="core-card__icon">
        <CoreIcon :name="icon" :size="18" />
      </span>
      <div class="core-card__heading">
        <h2 v-if="title" class="core-card__title">{{ title }}</h2>
        <p v-if="subtitle" class="core-card__subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.actions" class="core-card__actions">
        <slot name="actions" />
      </div>
    </header>
    <div
      class="core-card__body"
      :class="{ 'core-card__body--state': state !== 'ready' }"
      :style="bodyHeight ? { minHeight: `${bodyHeight}px` } : undefined"
      :aria-busy="loading || undefined"
    >
      <CoreSkeleton
        v-if="state === 'loading'"
        shape="block"
        :height="bodyHeight || 160"
      />
      <CoreAlert
        v-else-if="state === 'error'"
        class="core-card__error"
        tone="danger"
        :message="error"
        :action-label="onRetry ? i18n.global.t('dashboard.card.retry') : ''"
        @action="onRetry?.()"
      />
      <slot
        v-else-if="state === 'empty'"
        name="empty"
      >
        <CoreEmptyState
          icon="mdi-chart-box-outline"
          :title="typeof empty === 'string' && empty ? empty : i18n.global.t('dashboard.card.empty')"
        />
      </slot>
      <slot v-else />
    </div>
    <footer v-if="$slots.footer" class="core-card__footer">
      <slot name="footer" />
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import CoreAlert from '@cornflow-ui/core/components/core/CoreAlert.vue'
import CoreEmptyState from '@cornflow-ui/core/components/core/CoreEmptyState.vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CoreSkeleton from '@cornflow-ui/core/components/core/CoreSkeleton.vue'
import { i18n } from '@cornflow-ui/core/plugins/i18n'

defineOptions({ name: 'CoreCard' })

const props = withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    icon?: string
    flush?: boolean
    loading?: boolean
    error?: string
    empty?: boolean | string
    bodyHeight?: number
    /**
     * The `retry` listener (`@retry`), taken as a prop so the card knows whether the page
     * listens to it.
     */
    onRetry?: () => void
  }>(),
  {
    title: '',
    subtitle: '',
    icon: '',
    flush: false,
    loading: false,
    error: '',
    empty: false,
    bodyHeight: undefined,
    onRetry: undefined,
  },
)

const state = computed<'loading' | 'error' | 'empty' | 'ready'>(() => {
  if (props.loading) return 'loading'
  if (props.error) return 'error'
  if (props.empty) return 'empty'
  return 'ready'
})
</script>

<style scoped>
.core-card {
  --core-card-padding: calc(var(--spacing) * 5);
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-xl);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  color: var(--color-text);
  font-family: var(--font-sans);
}

.core-card__header {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 3);
  padding: var(--core-card-padding) var(--core-card-padding) 0;
}

.core-card__icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-md);
  background: var(--color-primary-subtle);
  color: var(--color-primary);
}

.core-card__heading {
  flex: 1;
  min-width: 0;
}

.core-card__title {
  margin: 0;
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
  line-height: var(--leading-tight);
}

.core-card__subtitle {
  margin: 2px 0 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.core-card__actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: calc(var(--spacing) * 2);
}

.core-card__body {
  flex: 1;
  min-width: 0;
  min-height: 0;
  padding: calc(var(--spacing) * 4) var(--core-card-padding) var(--core-card-padding);
}

.core-card--flush .core-card__body {
  padding: calc(var(--spacing) * 4) 0 0;
}

.core-card__body--state {
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.core-card--flush .core-card__body--state {
  padding: calc(var(--spacing) * 4) var(--core-card-padding) var(--core-card-padding);
}

.core-card__footer {
  padding: calc(var(--spacing) * 3) var(--core-card-padding);
  border-top: 1px solid var(--color-divider);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
