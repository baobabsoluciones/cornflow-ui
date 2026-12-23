<!--
  ExecutionDetailHeader: the top of an execution's detail: the name with its quick actions (the ones
  premium modules add in `detail-actions`, delete), its tags (with the ones of `detail-tags`) and
  description, the execution and solution states with their explanation, the server's message when
  it failed, and the main actions (load, download Excel, mark as current plan and the ones premium
  modules add in `detail-main-actions`).
-->
<template>
  <div class="execution-detail-header">
    <button
      v-if="showBack"
      type="button"
      class="execution-detail-header__back"
      @click="emit('back')"
    >
      <CoreIcon name="mdi-arrow-left" :size="18" />
      {{ $t('versionHistory.detail.backToList') }}
    </button>

    <div class="execution-detail-header__title-row">
      <h2 class="execution-detail-header__name">{{ execution.name }}</h2>
      <PremiumViewZone
        view="execution-history"
        zone="detail-actions"
        :props="{ execution }"
      />
      <CoreButton
        v-if="canDelete"
        variant="icon"
        size="small"
        tone="danger"
        icon="mdi-delete-outline"
        :loading="deleting"
        :aria-label="$t('executionTable.deleteExecution')"
        :title="$t('executionTable.deleteExecution')"
        data-testid="history-detail-delete"
        @click="emit('delete')"
      />
    </div>

    <div v-if="showTags" class="execution-detail-header__tags">
      <CoreBadge
        v-if="currentPlan"
        tone="warning"
        icon="mdi-star"
        :label="$t('latestPlan.chip.current')"
        :title="$t('latestPlan.actions.isCurrentPlan')"
        data-testid="history-detail-current-plan"
      />
      <CoreBadge
        v-if="replanning"
        tone="info"
        icon="mdi-calendar-sync"
        :label="$t('executionTable.replanning')"
        data-testid="history-detail-replanning"
      />
      <PremiumViewZone
        view="execution-history"
        zone="detail-tags"
        :props="{ execution }"
      />
    </div>

    <p
      v-if="execution.description"
      class="execution-detail-header__description"
    >
      {{ execution.description }}
    </p>

    <div class="execution-detail-header__states">
      <div class="execution-detail-header__state">
        <span class="execution-detail-header__caption">{{
          $t('versionHistory.detail.executionState')
        }}</span>
        <ExecutionStateBadge
          kind="execution"
          :code="execution.state"
          show-message
        />
      </div>
      <div class="execution-detail-header__state">
        <span class="execution-detail-header__caption">{{
          $t('versionHistory.detail.solutionState')
        }}</span>
        <ExecutionStateBadge
          kind="solution"
          :code="execution.solution_state?.status_code"
          show-message
        />
      </div>
    </div>

    <CoreAlert
      v-if="errorMessage"
      tone="danger"
      :title="$t('versionHistory.detail.serverMessage')"
      :message="errorMessage"
    />

    <div class="execution-detail-header__actions">
      <CoreButton
        icon="mdi-open-in-app"
        :text="$t('executionTable.loadExecution')"
        :loading="loading"
        :loading-text="$t('versionHistory.detail.loading')"
        data-testid="history-detail-load"
        @click="emit('load')"
      />
      <CoreButton
        variant="outlined"
        icon="mdi-microsoft-excel"
        :text="$t('versionHistory.detail.downloadExcel')"
        :loading="downloading"
        :loading-text="$t('versionHistory.detail.downloading')"
        data-testid="history-detail-excel"
        @click="emit('excel')"
      />
      <CoreButton
        v-if="canSetCurrentPlan"
        variant="outlined"
        icon="mdi-star-outline"
        :text="$t('latestPlan.actions.setAsCurrent')"
        data-testid="history-detail-set-current"
        @click="emit('set-current-plan')"
      />
      <PremiumViewZone
        view="execution-history"
        zone="detail-main-actions"
        :props="{ execution }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import CoreAlert from '@cornflow-ui/core/components/core/CoreAlert.vue'
import CoreBadge from '@cornflow-ui/core/components/core/CoreBadge.vue'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import ExecutionStateBadge from '@cornflow-ui/core/components/project-execution/ExecutionStateBadge.vue'
import PremiumViewZone from '@cornflow-ui/core/components/PremiumViewZone.vue'
import { getPremiumViewSlots } from '@cornflow-ui/core/plugins/extensions'
import type { HistoryExecution } from '@cornflow-ui/core/composables/project-execution/useExecutionDetails'
import { FAILED_STATES } from '@cornflow-ui/core/utils/executionStates'

defineOptions({ name: 'ExecutionDetailHeader' })

const props = withDefaults(
  defineProps<{
    execution: HistoryExecution
    currentPlan?: boolean
    /** The "mark as current plan" action applies (feature on, execution finished, not current). */
    canSetCurrentPlan?: boolean
    loading?: boolean
    downloading?: boolean
    deleting?: boolean
    /** Offers deleting the execution. */
    canDelete?: boolean
    /** Shows "Back to the list" (narrow screens, where the detail replaces the list). */
    showBack?: boolean
  }>(),
  {
    currentPlan: false,
    canSetCurrentPlan: false,
    loading: false,
    downloading: false,
    deleting: false,
    canDelete: true,
    showBack: false,
  },
)

const emit = defineEmits<{
  load: []
  excel: []
  'set-current-plan': []
  delete: []
  back: []
}>()

const replanning = computed(() => props.execution.config?.replanning === true)

/**
 * The tags line shows while it has a tag of the core or a module fills `detail-tags`; a module's
 * tag that does not apply to the execution renders nothing, and the line hides when empty (CSS).
 */
const showTags = computed(
  () =>
    props.currentPlan ||
    replanning.value ||
    getPremiumViewSlots('execution-history', 'detail-tags').length > 0,
)

/** What the server said about a failed execution. */
const errorMessage = computed(() =>
  FAILED_STATES.includes(props.execution.state)
    ? props.execution.message?.trim() || ''
    : '',
)
</script>

<style scoped>
.execution-detail-header {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  font-family: var(--font-sans);
}

.execution-detail-header__back {
  display: inline-flex;
  align-self: flex-start;
  align-items: center;
  gap: calc(var(--spacing) * 1);
  margin: -4px 0 0 -4px;
  padding: calc(var(--spacing) * 1);
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  font-size: var(--text-md);
  font-weight: var(--font-weight-medium);
  color: var(--color-primary);
  cursor: pointer;
}

.execution-detail-header__back:hover {
  background: var(--color-surface-hover);
}

.execution-detail-header__title-row {
  display: flex;
  align-items: flex-start;
  gap: calc(var(--spacing) * 1);
}

.execution-detail-header__name {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: var(--text-xl);
  font-weight: var(--font-weight-medium);
  line-height: 30px;
  color: var(--color-primary);
  text-wrap: pretty;
}

.execution-detail-header__tags {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 2);
}

.execution-detail-header__tags:empty {
  display: none;
}

.execution-detail-header__description {
  margin: 0;
  font-size: var(--text-md);
  color: var(--color-text-muted);
  text-wrap: pretty;
}

.execution-detail-header__states {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 3) calc(var(--spacing) * 6);
  margin-top: calc(var(--spacing) * 1);
}

/* Side by side while each has room for its explanation; one under the other otherwise. */
.execution-detail-header__state {
  display: flex;
  flex: 1 1 200px;
  flex-direction: column;
  gap: calc(var(--spacing) * 1.5);
  min-width: 0;
}

.execution-detail-header__caption {
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--color-text-muted);
}

.execution-detail-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 2);
  margin-top: calc(var(--spacing) * 1);
}
</style>
