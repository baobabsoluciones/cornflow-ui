<!--
  ExecutionSteps: the steps of a new execution as a bar (Data, Review, Launch). Each step is a
  button; the one on screen is marked with `aria-current="step"`, the ones already passed with a
  check and "done". On a narrow window the steps wrap.

  <ExecutionSteps :steps="steps" :current="draft.step" @go="draft.goToStep" />
-->
<template>
  <nav class="execution-steps" :aria-label="$t('createExecution.steps.label')" data-testid="execution-steps">
    <ol class="execution-steps__list">
      <li v-for="(step, index) in steps" :key="step.key" class="execution-steps__item">
        <button
          type="button"
          class="execution-steps__step"
          :class="{ 'is-current': step.key === current, 'is-done': step.done && step.key !== current }"
          :aria-current="step.key === current ? 'step' : undefined"
          :disabled="step.disabled"
          :data-testid="`execution-step-${step.key}`"
          @click="$emit('go', step.key)"
        >
          <span class="execution-steps__marker" aria-hidden="true">
            <CoreIcon v-if="step.done && step.key !== current" name="mdi-check" :size="14" />
            <template v-else>{{ index + 1 }}</template>
          </span>
          <span class="execution-steps__text">
            <span class="execution-steps__title">
              {{ step.title }}
              <span v-if="step.done && step.key !== current" class="execution-steps__sr">
                {{ $t('createExecution.steps.done') }}
              </span>
            </span>
            <span v-if="step.hint" class="execution-steps__hint">{{ step.hint }}</span>
          </span>
        </button>
        <span v-if="index < steps.length - 1" class="execution-steps__line" aria-hidden="true" />
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'

defineOptions({ name: 'ExecutionSteps' })

export interface ExecutionStepItem {
  key: string
  title: string
  /** A line under the title: what the step holds, or where it stands. */
  hint?: string
  done?: boolean
  disabled?: boolean
}

defineProps<{ steps: ExecutionStepItem[]; current: string }>()

defineEmits<{ go: [key: string] }>()
</script>

<style scoped>
.execution-steps {
  min-width: 0;
  font-family: var(--font-sans);
}

.execution-steps__list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.execution-steps__item {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 1);
}

.execution-steps__step {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 2.5);
  padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2.5);
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  font: inherit;
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
}

.execution-steps__step:hover:not(:disabled) {
  background: var(--color-surface-hover);
}

.execution-steps__step:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.execution-steps__step:disabled {
  cursor: default;
  color: var(--color-text-subtle);
}

.execution-steps__marker {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-full);
  background: var(--color-surface-muted);
  font-size: var(--text-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.execution-steps__step.is-current .execution-steps__marker {
  background: var(--color-primary);
  color: var(--color-on-primary);
}

.execution-steps__step.is-done .execution-steps__marker {
  background: var(--color-primary-soft);
  color: var(--color-primary);
}

.execution-steps__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.execution-steps__title {
  font-size: var(--text-md);
  font-weight: var(--font-weight-medium);
}

.execution-steps__step.is-current .execution-steps__title {
  color: var(--color-primary);
}

.execution-steps__hint {
  max-width: 220px;
  overflow: hidden;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.execution-steps__line {
  width: 24px;
  height: 1px;
  background: var(--color-divider);
}

.execution-steps__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
