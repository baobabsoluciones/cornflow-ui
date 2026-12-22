<!--
  CreateExecutionView: core's "create execution" flow, on one page. The data on the left and the
  launch panel on the right:
  - Data: the files are read as they are dropped; it lists what was understood and what needs the
    planner. Data that matches the tables goes straight to the review.
  - Review: the tables, to look at and edit. It takes the place of the data once it is read.
  - Launch panel: name, checks, parameters, what is missing and Resolve. The data checks run by
    themselves once the review shows; what they find is listed at the top of the review.
  Everything it does goes through `useExecutionDraft`, which also holds what the left side shows;
  an app that wants a flow of its own builds it the same way (docs/create-execution-flows.md).
-->
<template>
  <div
    ref="root"
    class="view-container create-execution-view"
    :class="{ 'is-narrow': narrow }"
    data-testid="create-execution-view"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <CoreTitleView
      icon="mdi-play-circle-outline"
      :title="$t('createExecution.title')"
      :description="$t('createExecution.description')"
      class="create-execution-title"
    />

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

    <div class="create-execution-layout" :style="{ gridTemplateColumns: columns }">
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
            :dragging="dragging"
            @browse="browse"
            @files="onFilesDropped"
          />
          <ReviewStep v-if="reviewMounted" v-show="shownStep === 'review'" ref="review" :draft="draft" />
          <div
            v-if="dragging && shownStep === 'review'"
            class="create-execution-drop"
            data-testid="create-execution-drop"
          >
            <CoreIcon name="mdi-tray-arrow-up" :size="28" />
            <span>{{ $t('createExecution.files.dropToAdd') }}</span>
          </div>
        </section>

        <footer v-if="showFooter" class="create-execution-footer" data-testid="create-execution-footer">
          <template v-if="shownStep === 'review'">
            <CoreButton
              v-if="canChangeFiles"
              variant="text"
              icon="mdi-file-replace-outline"
              :text="$t('createExecution.steps.changeFiles')"
              data-testid="create-execution-change-files"
              @click="goTo('data')"
            />
            <CoreButton
              v-else
              variant="outlined"
              icon="mdi-arrow-left"
              :text="$t('createExecution.steps.data')"
              data-testid="create-execution-back"
              @click="goTo('data')"
            />
          </template>
          <CoreButton
            v-else-if="canChangeFiles"
            variant="text"
            tone="danger"
            icon="mdi-restart"
            :text="$t('createExecution.steps.startOver')"
            data-testid="create-execution-start-over"
            @click="confirmStartOver = true"
          />
          <span class="create-execution-spacer" />
          <span v-if="footerNote" class="create-execution-note">{{ footerNote }}</span>
          <CoreButton
            v-if="shownStep === 'data'"
            :icon="reviewMounted ? 'mdi-arrow-left' : 'mdi-arrow-right'"
            :icon-position="reviewMounted ? 'before' : 'after'"
            :text="reviewMounted ? $t('createExecution.steps.backToReview') : $t('createExecution.steps.toReview')"
            :disabled="!draft.isLoaded"
            data-testid="create-execution-next"
            @click="goTo('review')"
          />
        </footer>
      </div>

      <LaunchPanel
        v-model:collapsed="collapsed"
        :draft="draft"
        findings-in-review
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
      v-model="confirmStartOver"
      :title="$t('createExecution.files.startOverTitle')"
      icon="mdi-restart"
      tone="danger"
      :width="460"
      data-testid="create-execution-start-over-dialog"
    >
      <p class="create-execution-dialog-text">{{ $t('createExecution.files.startOverMessage') }}</p>
      <template #actions>
        <CoreButton variant="text" :text="$t('createExecution.data.cancel')" @click="confirmStartOver = false" />
        <CoreButton
          tone="danger"
          icon="mdi-restart"
          :text="$t('createExecution.steps.startOver')"
          data-testid="create-execution-start-over-confirm"
          @click="startOver"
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
import CoreIcon from '@cornflow-ui/core/components/core/CoreIcon.vue'
import CoreTitleView from '@cornflow-ui/core/components/core/CoreTitleView.vue'
import DataStep from '@cornflow-ui/core/components/create-execution/DataStep.vue'
import DraftBanner from '@cornflow-ui/core/components/create-execution/DraftBanner.vue'
import ExitCreateExecutionDialog from '@cornflow-ui/core/components/create-execution/ExitCreateExecutionDialog.vue'
import LaunchPanel from '@cornflow-ui/core/components/create-execution/LaunchPanel.vue'
import ReviewStep from '@cornflow-ui/core/components/create-execution/ReviewStep.vue'
import { checksStatusText } from '@cornflow-ui/core/composables/create-execution/checksStatusText'
import { useDraftAutosave } from '@cornflow-ui/core/composables/create-execution/useDraftAutosave'
import {
  useExecutionDraft,
  type FlowStep,
  type MissingTarget,
} from '@cornflow-ui/core/composables/create-execution/useExecutionDraft'
import type { ExecutionDraft } from '@cornflow-ui/core/composables/create-execution/executionDraftStore'
import { useExecutionLanding } from '@cornflow-ui/core/composables/navigation/useExecutionLanding'
import { readableName } from '@cornflow-ui/core/utils/tablePresentation'
import { showSnackbar } from '@cornflow-ui/core/services/SnackbarService'
import { useGeneralStore } from '@cornflow-ui/core/stores/general'

defineOptions({ name: 'CreateExecutionView' })

const draft = useExecutionDraft()
const autosave = useDraftAutosave(draft)
const store = useGeneralStore()
const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const { openSelectedExecution } = useExecutionLanding()

// ── Layout ───────────────────────────────────────────────────────────────────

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

// ── What the left side shows ─────────────────────────────────────────────────

/**
 * The data while it is read, while it needs the planner or when they ask for it ("Change the
 * files"); the review otherwise.
 */
const shownStep = computed<'data' | 'review'>(() =>
  draft.step === 'data' || draft.loadStatus === 'loading' ? 'data' : 'review',
)

function goTo(step: string) {
  draft.goToStep(step as FlowStep)
}

/**
 * A missing item of the launch points at the data: at its edits, or at where it comes from. The
 * data area is outlined for a moment.
 */
const flashData = ref(false)
let flashTimer: ReturnType<typeof setTimeout> | null = null

async function onGo(target: MissingTarget) {
  if (target === 'checks') {
    // What the checks found is at the top of the review's overview
    if (!draft.goToStep('review')) return
    await nextTick()
    await nextTick()
    review.value?.showFindings()
    return
  }
  draft.goToStep(draft.dataErrors ? 'review' : 'data')
  flashData.value = true
  main.value?.scrollTo?.({ top: 0, behavior: 'smooth' })
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => (flashData.value = false), 1800)
}

// The review is mounted the first time it is opened and then kept, hidden while the data is on
// screen: it holds the unapplied edits, which the launch applies through it.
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

/** What was read, said to a screen reader when the review opens after the data. */
const announcement = ref('')
watch(
  shownStep,
  async (step) => {
    if (step !== 'review') return
    await nextTick()
    await nextTick()
    review.value?.focus()
    const { tables, rows } = draft.dataSize
    announcement.value = t('createExecution.steps.readAnnouncement', { tables, rows })
  },
)

// Said when the review opens: until then the user can still choose the file the edits were made on
watch(
  [shownStep, () => draft.lostEdits],
  ([step, lost]) => {
    if (step !== 'review' || lost.length === 0) return
    const properties = store.schemaConfig?.instanceSchema?.properties ?? {}
    const tables = lost.map((key) => readableName(properties[key]?.title, key, locale.value)).join(', ')
    showSnackbar(t('createExecution.files.editsLost', { tables }, lost.length), 'warning')
    draft.acknowledgeLostEdits()
  },
)

// The status of the checks is said by the launch panel; folded, the panel does not show it
watch(
  () => draft.checks.status,
  (status) => {
    if (!collapsed.value || !draft.hasChecks || status === 'none') return
    const { title } = checksStatusText(status, draft.checks.results, t)
    announcement.value = `${t('createExecution.checks.label')}: ${title}`
  },
)

const footerNote = computed(() => {
  if (shownStep.value !== 'data' || draft.loadStatus === 'loading') return ''
  const pending = draft.readingBlockerCount + (draft.loadErrors ? 1 : 0)
  if (pending > 0) return t('createExecution.dataStep.summaryNeeds', { count: pending }, pending)
  return draft.isLoaded ? t('createExecution.steps.dataReady') : ''
})

const showFooter = computed(
  () => !draft.isLaunched && (draft.isLoaded || draft.files.length > 0 || shownStep.value !== 'data'),
)

// ── Files ────────────────────────────────────────────────────────────────────

const fileInput = ref<HTMLInputElement | null>(null)
const accept = computed(() => draft.acceptedExtensions.map((ext: string) => `.${ext}`).join(','))

const canChangeFiles = computed(
  () =>
    draft.dataSourceMode === 'files' &&
    !draft.isLaunched &&
    (draft.isLoaded || draft.files.length > 0),
)

/** Opens the file dialog; only "Browse" of the data does. */
function browse() {
  fileInput.value?.click()
}

function onFilesPicked(event: Event) {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  takeFiles(files)
}

/** Files are being dragged over the page: the data area shows it takes them. */
const dragging = ref(false)
let dragDepth = 0

const carriesFiles = (event: DragEvent) =>
  !draft.isLaunched && [...(event.dataTransfer?.types ?? [])].includes('Files')

function onDragEnter(event: DragEvent) {
  if (!carriesFiles(event)) return
  dragDepth++
  dragging.value = true
}

function onDragOver(event: DragEvent) {
  // Without this the browser opens the file instead of handing it to the page
  event.preventDefault()
  if (carriesFiles(event)) dragging.value = true
}

function onDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) dragging.value = false
}

function endDrag() {
  dragDepth = 0
  dragging.value = false
}

function onDrop(event: DragEvent) {
  endDrag()
  if (draft.isLaunched) return
  takeFiles([...(event.dataTransfer?.files ?? [])])
}

/** Dropped on the data: the step hands them over. */
function onFilesDropped(files: File[]) {
  endDrag()
  takeFiles(files)
}

/**
 * Files only: they are read at once and added to the ones there are (a file with the same name
 * takes its place); the page then shows the review, or the data when something needs the planner.
 * On an editable copy of an execution they take the place of its data. With a database, they wait
 * for "Load data".
 */
function takeFiles(files: File[]) {
  if (files.length === 0) return
  if (draft.dataSourceMode !== 'files') {
    draft.addFiles(files)
    draft.goToStep('data')
    return
  }
  void draft.readFiles(files, { replace: Boolean(draft.fromExecution) && draft.files.length === 0 })
}

/** "Start over": the files and the data go, after the user confirms. */
const confirmStartOver = ref(false)

function startOver() {
  confirmStartOver.value = false
  void draft.readFiles([], { replace: true })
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

.create-execution-footer {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: calc(var(--spacing) * 2) calc(var(--spacing) * 3);
}

.create-execution-spacer {
  flex: 1;
}

.create-execution-layout {
  flex: 1;
  min-width: 0;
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
  position: relative;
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

/* The data fills the area, so all of it takes a drop. */
.create-execution-stage.is-data {
  display: flex;
  flex-direction: column;
  flex-basis: auto;
}

/* Files dragged over the review: the area says it takes them. */
.create-execution-drop {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: calc(var(--spacing) * 2.5);
  border-radius: var(--radius-lg);
  outline: 2px dashed var(--color-primary);
  outline-offset: -6px;
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-surface) 92%);
  font-family: var(--font-sans);
  font-size: var(--text-base);
  font-weight: var(--font-weight-medium);
  color: var(--color-primary);
  pointer-events: none;
}

.create-execution-panel {
  min-width: 0;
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
