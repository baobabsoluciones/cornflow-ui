<!--
  CreateExecutionView: core's "create execution" flow. The same three pieces in two layouts
  (`newExecutionLayout` in the app's parameters):
  - `panel`: one page. The data on the left (what was understood from the files while something
    needs the planner, the tables to review otherwise) and the launch panel on the right.
  - `steps`: Data, Review and Launch as steps, with a bar at the top.
  The pieces:
  - Data: the files are read as they are dropped; it lists what was understood and what needs the
    planner. Data that matches the tables goes straight to the review.
  - Review: the tables, to look at and edit. Optional.
  - Launch: name, checks, parameters, what is missing and Resolve.
  Everything it does goes through `useExecutionDraft`, which also holds the step on screen; an app
  that wants a flow of its own builds it the same way (docs/create-execution-flows.md).
-->
<template>
  <div
    ref="root"
    class="view-container create-execution-view"
    :class="[`is-${layout}`, { 'is-narrow': narrow }]"
    data-testid="create-execution-view"
    :data-layout="layout"
    @dragover.prevent
    @drop.prevent="onDrop"
  >
    <CoreTitleView
      icon="mdi-play-circle-outline"
      :title="$t('createExecution.title')"
      :description="
        layout === 'steps' ? $t('createExecution.steps.description') : $t('createExecution.description')
      "
      class="create-execution-title"
    >
      <template v-if="canSwitchLayout" #actions>
        <CoreSegmentedControl
          size="small"
          :model-value="layout"
          :options="layoutOptions"
          :aria-label="$t('createExecution.layout.label')"
          data-testid="create-execution-layout-switch"
          @update:model-value="setLayout($event as NewExecutionLayout)"
        />
      </template>
    </CoreTitleView>

    <div v-if="layout === 'steps'" class="create-execution-bar">
      <ExecutionSteps :steps="steps" :current="shownStep" @go="goTo" />
      <span class="create-execution-spacer" />
      <CoreButton
        v-if="canChangeFiles"
        variant="text"
        icon="mdi-file-replace-outline"
        :text="$t('createExecution.steps.changeFiles')"
        data-testid="create-execution-change-files"
        @click="browse('ask')"
      />
    </div>

    <input
      ref="fileInput"
      type="file"
      multiple
      hidden
      :accept="accept"
      data-testid="data-card-file-input"
      @change="onFilesPicked"
    />
    <div class="create-execution-sr" aria-live="polite" data-testid="create-execution-announcement">
      {{ announcement }}
    </div>

    <div
      class="create-execution-layout"
      :style="layout === 'panel' ? { gridTemplateColumns: columns } : undefined"
    >
      <div ref="main" class="create-execution-main">
        <DraftBanner
          v-if="savedDraft && showDraftBanner"
          data-tour="create-draft"
          :draft="savedDraft"
          @resume="resumeDraft"
          @discard="discardDraft"
        />

        <section
          class="create-execution-stage"
          :class="[`is-${shownStep}`, { 'is-highlighted': flashData }]"
          data-testid="data-card"
          data-tour="create-data"
          :data-load-status="draft.loadStatus"
          :data-step="shownStep"
        >
          <DataStep
            v-if="shownStep === 'data'"
            :draft="draft"
            @browse="browse('add')"
            @files="takeFiles($event, 'ask')"
          />
          <ReviewStep v-if="reviewMounted" v-show="shownStep === 'review'" ref="review" :draft="draft" />
          <LaunchPanel
            v-if="layout === 'steps' && shownStep === 'launch'"
            :draft="draft"
            :collapsible="false"
            class="create-execution-launch"
            @go="onGo"
            @view="viewResult"
            @history="goToHistory"
          />
        </section>

        <footer v-if="showFooter" class="create-execution-footer" data-testid="create-execution-footer">
          <CoreButton
            v-if="shownStep !== 'data'"
            variant="outlined"
            icon="mdi-arrow-left"
            :text="shownStep === 'launch' ? $t('createExecution.steps.review') : $t('createExecution.steps.data')"
            data-testid="create-execution-back"
            @click="goTo(shownStep === 'launch' ? 'review' : 'data')"
          />
          <CoreButton
            v-if="layout === 'panel' && canChangeFiles"
            variant="text"
            icon="mdi-file-replace-outline"
            :text="$t('createExecution.steps.changeFiles')"
            data-testid="create-execution-change-files"
            @click="browse('ask')"
          />
          <span class="create-execution-spacer" />
          <span v-if="footerNote" class="create-execution-note">{{ footerNote }}</span>
          <CoreButton
            v-if="shownStep === 'data'"
            icon="mdi-arrow-right"
            icon-position="after"
            :text="$t('createExecution.steps.toReview')"
            :disabled="!draft.isLoaded"
            data-testid="create-execution-next"
            @click="goTo('review')"
          />
          <CoreButton
            v-else-if="layout === 'steps' && shownStep === 'review'"
            icon="mdi-arrow-right"
            icon-position="after"
            :text="$t('createExecution.steps.launch')"
            data-testid="create-execution-next"
            @click="goTo('launch')"
          />
        </footer>
      </div>

      <LaunchPanel
        v-if="layout === 'panel'"
        v-model:collapsed="collapsed"
        :draft="draft"
        class="create-execution-panel"
        @go="onGo"
        @view="viewResult"
        @history="goToHistory"
      />
    </div>

    <ExitCreateExecutionDialog
      :model-value="pendingLeave !== null"
      :saving="savingDraft"
      @save="saveAndLeave"
      @leave="leaveWithoutSaving"
      @cancel="stay"
    />

    <CoreDialog
      :model-value="pendingFiles !== null"
      :title="$t('createExecution.files.askTitle')"
      :width="460"
      data-testid="create-execution-files-dialog"
      @update:model-value="!$event && (pendingFiles = null)"
    >
      <p class="create-execution-dialog-text">{{ $t('createExecution.files.askMessage') }}</p>
      <template #actions>
        <CoreButton variant="text" :text="$t('createExecution.data.cancel')" @click="pendingFiles = null" />
        <CoreButton
          variant="outlined"
          icon="mdi-file-replace-outline"
          :text="$t('createExecution.files.replace')"
          data-testid="create-execution-files-replace"
          @click="settlePendingFiles('replace')"
        />
        <CoreButton
          icon="mdi-plus"
          :text="$t('createExecution.files.add')"
          data-testid="create-execution-files-add"
          @click="settlePendingFiles('add')"
        />
      </template>
    </CoreDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter, type NavigationGuardNext } from 'vue-router'
import { useI18n } from 'vue-i18n'
import CoreButton from '@cornflow-ui/core/components/core/CoreButton.vue'
import CoreDialog from '@cornflow-ui/core/components/core/CoreDialog.vue'
import CoreSegmentedControl from '@cornflow-ui/core/components/core/CoreSegmentedControl.vue'
import CoreTitleView from '@cornflow-ui/core/components/core/CoreTitleView.vue'
import DataStep from '@cornflow-ui/core/components/create-execution/DataStep.vue'
import DraftBanner from '@cornflow-ui/core/components/create-execution/DraftBanner.vue'
import ExecutionSteps, {
  type ExecutionStepItem,
} from '@cornflow-ui/core/components/create-execution/ExecutionSteps.vue'
import ExitCreateExecutionDialog from '@cornflow-ui/core/components/create-execution/ExitCreateExecutionDialog.vue'
import LaunchPanel from '@cornflow-ui/core/components/create-execution/LaunchPanel.vue'
import ReviewStep from '@cornflow-ui/core/components/create-execution/ReviewStep.vue'
import { useDraftAutosave } from '@cornflow-ui/core/composables/create-execution/useDraftAutosave'
import {
  useExecutionDraft,
  type FlowStep,
} from '@cornflow-ui/core/composables/create-execution/useExecutionDraft'
import type { ExecutionDraft } from '@cornflow-ui/core/composables/create-execution/executionDraftStore'
import { useExecutionLanding } from '@cornflow-ui/core/composables/navigation/useExecutionLanding'
import { showSnackbar } from '@cornflow-ui/core/services/SnackbarService'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'

defineOptions({ name: 'CreateExecutionView' })

const draft = useExecutionDraft()
const autosave = useDraftAutosave(draft)
const store = useGeneralStore()
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { openSelectedExecution } = useExecutionLanding()

// ── Layout ───────────────────────────────────────────────────────────────────

type NewExecutionLayout = 'steps' | 'panel'

/** Where the layout the user picked with the switch is remembered. */
const LAYOUT_STORAGE_KEY = 'cornflow-ui:new-execution-layout'
const isLayout = (value: unknown): value is NewExecutionLayout =>
  value === 'steps' || value === 'panel'

const parameters = computed(() => store.appConfig?.parameters as Record<string, any> | undefined)
const canSwitchLayout = computed(() => Boolean(parameters.value?.enableNewExecutionLayoutSwitch))

function rememberedLayout(): NewExecutionLayout | null {
  try {
    const value = localStorage.getItem(LAYOUT_STORAGE_KEY)
    return isLayout(value) ? value : null
  } catch {
    return null
  }
}

const pickedLayout = ref<NewExecutionLayout | null>(rememberedLayout())
/** The layout the user picked, where the app lets them; the app's otherwise. */
const layout = computed<NewExecutionLayout>(() => {
  if (canSwitchLayout.value && pickedLayout.value) return pickedLayout.value
  const configured = parameters.value?.newExecutionLayout
  return isLayout(configured) ? configured : 'panel'
})

const layoutOptions = computed(() => [
  { value: 'steps', label: t('createExecution.layout.steps') },
  { value: 'panel', label: t('createExecution.layout.panel') },
])

function setLayout(value: NewExecutionLayout) {
  if (!isLayout(value)) return
  pickedLayout.value = value
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, value)
  } catch {
    // Without storage the choice lasts while the page is open
  }
}

const root = ref<HTMLElement | null>(null)
const main = ref<HTMLElement | null>(null)
const width = ref(1440)
const collapsed = ref(false)
const narrow = computed(() => width.value < 1200)

/** One page: the data and, on the right, the launch panel (a strip when folded). */
const columns = computed(() => {
  if (collapsed.value && !draft.isLaunched) return 'minmax(0, 1fr) 56px'
  return `minmax(0, 1fr) ${narrow.value ? 320 : 380}px`
})

let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  if (!root.value || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(([entry]) => {
    width.value = entry.contentRect.width
  })
  resizeObserver.observe(root.value)
})
onBeforeUnmount(() => resizeObserver?.disconnect())

// ── Steps ────────────────────────────────────────────────────────────────────

/**
 * What the data area shows. In steps, the step of the draft (once launched, the launch, which
 * follows the execution). On one page the launch has its panel, so the area shows the data step
 * while it is needed and the review otherwise.
 */
const shownStep = computed<FlowStep>(() => {
  if (layout.value === 'panel') return draft.step === 'data' ? 'data' : 'review'
  return draft.isLaunched ? 'launch' : draft.step
})

const steps = computed<ExecutionStepItem[]>(() => {
  const [first, ...others] = draft.files
  const fileHint = first
    ? others.length > 0
      ? t('createExecution.steps.filesHint', { file: first.name, count: others.length })
      : first.name
    : ''
  return [
    {
      key: 'data',
      title: t('createExecution.steps.data'),
      hint: fileHint || draft.fromExecution || t('createExecution.steps.dataHint'),
      done: draft.isLoaded,
    },
    {
      key: 'review',
      title: t('createExecution.steps.review'),
      hint: t('createExecution.steps.reviewHint'),
      done: shownStep.value === 'launch',
      disabled: !draft.isLoaded,
    },
    {
      key: 'launch',
      title: t('createExecution.steps.launch'),
      hint: t('createExecution.steps.launchHint'),
      disabled: !draft.isLoaded,
    },
  ]
})

function goTo(step: string) {
  draft.goToStep(step as FlowStep)
}

/**
 * A missing item of the launch points at the data: at its edits, or at where it comes from. The
 * data area is outlined for a moment.
 */
const flashData = ref(false)
let flashTimer: ReturnType<typeof setTimeout> | null = null

function onGo() {
  draft.goToStep(draft.dataErrors ? 'review' : 'data')
  flashData.value = true
  main.value?.scrollTo?.({ top: 0, behavior: 'smooth' })
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => (flashData.value = false), 1800)
}

// The review is mounted the first time it is opened and then kept, hidden in the other steps:
// it holds the unapplied edits, which the launch applies through it.
const review = ref<InstanceType<typeof ReviewStep> | null>(null)
const reviewMounted = ref(false)
watch(
  () => [draft.isLoaded, shownStep.value] as const,
  ([loaded, step]) => {
    if (!loaded) reviewMounted.value = false
    else if (step === 'review') reviewMounted.value = true
  },
  { immediate: true },
)

/** What was read, said to a screen reader when the review opens after the data step. */
const announcement = ref('')
watch(
  () => draft.step,
  async (step, before) => {
    if (step !== 'review') return
    await nextTick()
    await nextTick()
    review.value?.focus()
    if (before !== 'data') return
    const { tables, rows } = draft.dataSize
    announcement.value = t('createExecution.steps.readAnnouncement', { tables, rows })
  },
)

const footerNote = computed(() => {
  if (shownStep.value === 'review') {
    return layout.value === 'steps' ? t('createExecution.steps.reviewNote') : ''
  }
  if (shownStep.value !== 'data' || draft.loadStatus === 'loading') return ''
  const pending = draft.readingBlockerCount + (draft.loadErrors ? 1 : 0)
  if (pending > 0) return t('createExecution.dataStep.summaryNeeds', { count: pending }, pending)
  return draft.isLoaded ? t('createExecution.steps.dataReady') : ''
})

const showFooter = computed(
  () => !draft.isLaunched && (draft.isLoaded || draft.files.length > 0 || shownStep.value !== 'data'),
)

// ── Files ────────────────────────────────────────────────────────────────────

type FilesIntake = 'add' | 'replace' | 'ask'

const fileInput = ref<HTMLInputElement | null>(null)
const accept = computed(() => draft.acceptedExtensions.map((ext: string) => `.${ext}`).join(','))
/** What to do with the files the picker returns. */
let pickerIntake: FilesIntake = 'add'
/** Files waiting for the user to say whether they are added or replace the current ones. */
const pendingFiles = ref<File[] | null>(null)

const canChangeFiles = computed(
  () =>
    draft.dataSourceMode === 'files' &&
    !draft.isLaunched &&
    (draft.isLoaded || draft.files.length > 0),
)

function browse(intake: FilesIntake) {
  pickerIntake = intake
  fileInput.value?.click()
}

function onFilesPicked(event: Event) {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  const intake = pickerIntake
  pickerIntake = 'add'
  takeFiles(files, intake)
}

function onDrop(event: DragEvent) {
  if (draft.isLaunched) return
  takeFiles([...(event.dataTransfer?.files ?? [])], 'ask')
}

/**
 * Files only: they are read at once, added to the current ones or instead of them; with data
 * already loaded, `ask` lets the user say which. With a database, they wait for "Load data".
 */
function takeFiles(files: File[], intake: FilesIntake) {
  if (files.length === 0) return
  if (draft.dataSourceMode !== 'files') {
    draft.addFiles(files)
    draft.goToStep('data')
    return
  }
  if (intake === 'ask' && draft.isLoaded) {
    pendingFiles.value = files
    return
  }
  void draft.readFiles(files, { replace: intake === 'replace' })
}

function settlePendingFiles(intake: 'add' | 'replace') {
  const files = pendingFiles.value
  pendingFiles.value = null
  if (files) takeFiles(files, intake)
}

// ── Starting points: relaunch and saved draft ────────────────────────────────

/**
 * "Create a new execution from the current input data" opens this view with the query; the view
 * is kept alive, so it starts from the selected execution each time the query turns up.
 */
watch(
  () => route.query.editInstance,
  (edit) => {
    if (edit === 'true' && store.selectedExecution) draft.startFrom(store.selectedExecution)
  },
  { immediate: true },
)

const savedDraft = ref<ExecutionDraft | null>(null)
const showDraftBanner = computed(
  () =>
    draft.loadStatus === 'empty' &&
    draft.files.length === 0 &&
    !draft.isLaunched &&
    !draft.fromExecution,
)

async function lookForDraft() {
  savedDraft.value = await draft.readDraft()
}
onMounted(lookForDraft)
onActivated(lookForDraft)

async function resumeDraft() {
  if (!savedDraft.value) return
  await draft.resumeDraft(savedDraft.value)
  savedDraft.value = null
  // Files that were not data yet (something needed the planner) are read again.
  if (!draft.isLoaded && draft.files.length > 0 && draft.readsFilesAtOnce) await draft.readFiles()
  showSnackbar(t('createExecution.draft.resumed'))
}

async function discardDraft() {
  autosave.cancel()
  await draft.discardDraft()
  savedDraft.value = null
}

// ── After launching ──────────────────────────────────────────────────────────

/** Selects the launched execution and opens its default view, as loading one does. */
function viewResult() {
  const id = draft.launch.executionId
  if (!id) return
  store.setSelectedExecution(id)
  void openSelectedExecution()
}

function goToHistory() {
  router.push('/history-execution')
}

// ── Leaving with something half done ─────────────────────────────────────────

const pendingLeave = ref<NavigationGuardNext | null>(null)
const savingDraft = ref(false)

onBeforeRouteLeave((_to, _from, next) => {
  if (!draft.hasProgress) {
    next()
    return
  }
  pendingLeave.value = next
})

async function saveAndLeave() {
  autosave.cancel()
  savingDraft.value = true
  const saved = await draft.saveDraft()
  savingDraft.value = false
  if (!saved) {
    showSnackbar(t('createExecution.draft.saveError'), 'error')
    return
  }
  leave()
}

/** The draft kept while working goes too: the user said not to keep it. */
async function leaveWithoutSaving() {
  autosave.cancel()
  await draft.discardDraft()
  leave()
}

function leave() {
  const next = pendingLeave.value
  pendingLeave.value = null
  draft.reset()
  nextTick(() => next?.())
}

function stay() {
  const next = pendingLeave.value
  pendingLeave.value = null
  next?.(false)
}
</script>

<style scoped>
/* The view fills the viewport above the tab bar and scrolls inside its columns, not as a page. */
.create-execution-view {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 40px - var(--app-top-offset, 0px));
  max-height: calc(100vh - 40px - var(--app-top-offset, 0px));
  min-height: 0;
  overflow: hidden;
}

.create-execution-title {
  flex: none;
}

.create-execution-bar,
.create-execution-footer {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 2) calc(var(--spacing) * 3);
}

.create-execution-bar {
  margin-bottom: calc(var(--spacing) * 3);
}

.create-execution-spacer {
  flex: 1;
}

.create-execution-layout {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: calc(var(--spacing) * 4);
  transition: grid-template-columns var(--duration-base) var(--ease-standard);
}

.create-execution-main {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  min-width: 0;
  min-height: 0;
  overflow: auto;
}

.create-execution-stage {
  flex: 1 0 460px;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  outline: 2px solid transparent;
  outline-offset: -2px;
  transition: outline-color var(--duration-base) var(--ease-standard);
}

.create-execution-stage.is-highlighted {
  outline-color: var(--color-danger);
}

.create-execution-stage.is-data {
  flex-basis: auto;
}

.create-execution-stage.is-launch {
  display: flex;
  justify-content: center;
  padding: calc(var(--spacing) * 4);
  border: 0;
  background: none;
  box-shadow: none;
}

.create-execution-launch {
  width: 100%;
  max-width: 560px;
  height: auto;
  max-height: 100%;
}

.create-execution-panel {
  min-height: 0;
}

.create-execution-note {
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.create-execution-dialog-text {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-md);
  color: var(--color-text-muted);
  text-wrap: pretty;
}

.create-execution-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
