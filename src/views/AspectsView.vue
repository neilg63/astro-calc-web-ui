<script setup lang="ts">
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import { usePerPage } from '../lib/paging'
import RowsPerPage from '../components/RowsPerPage.vue'
import BodyKey from '../components/BodyKey.vue'
import RunButton from '../components/RunButton.vue'
import { computed, reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEndpoint } from '../api/useEndpoint'
import { CORE_BODY_KEYS, useReferenceStore } from '../stores/reference'
import { aspectsParam, momentParams, useMomentForm } from '../lib/queryForms'
import { PERSPECTIVES, isTerrestrial, observableBodies, type PerspectiveKey } from '../lib/perspectives'
import PerspectiveSelect from '../components/PerspectiveSelect.vue'
import MomentFields from '../components/MomentFields.vue'
import LocationFields from '../components/LocationFields.vue'
import BodySelect from '../components/BodySelect.vue'
import { initialBodies } from '../lib/bodySets'
import AspectWheel from '../components/AspectWheel.vue'
import AspectName from '../components/AspectName.vue'
import AspectOrbsEditor from '../components/AspectOrbsEditor.vue'
import ResultPanel from '../components/ResultPanel.vue'
import { usePreferencesStore, type AspectDef } from '../stores/preferences'
import { round, roundSigned } from '../lib/format'
import type { AspectMatch, AspectTarget, BodyPosition } from '../api/types'

const moment = useMomentForm()
const prefs = usePreferencesStore()
const bodies = reactive({ keys: initialBodies('aspects', CORE_BODY_KEYS) })
const ps = reactive({ value: (prefs.ps === 'local' ? 'topo' : prefs.ps) as PerspectiveKey })
/** `/aspects` takes every perspective; local space would only repeat topocentric. */
const ASPECT_PERSPECTIVES = PERSPECTIVES.map((p) => p.key).filter((key) => key !== 'local')
const aspects = reactive<{ defs: AspectDef[] }>({ defs: prefs.aspects.map((a) => ({ ...a })) })

interface AspectsResult {
  date: unknown
  ps: string
  targets: AspectTarget[]
  bodies: Pick<BodyPosition, 'key' | 'lng'>[]
  aspects: AspectMatch[]
}

const { data, error, loading, run, lastUrl } = useEndpoint<AspectsResult>('/aspects')

function submit() {
  run({
    bodies: observableBodies(bodies.keys, ps.value),
    ...momentParams(moment),
    ps: ps.value,
    loc: ps.value === 'topo' ? prefs.loc : undefined,
    aspects: aspectsParam(aspects.defs),
  })
}

/**
 * The aspects drawn on a wheel, or listed in a table. Both show the one answer the page holds,
 * so moving between them asks the API for nothing; only Calculate does, once the form has
 * changed. The pane in force is in the address (`?tab=table`).
 */
const TABS = ['wheel', 'table']
const route = useRoute()
const router = useRouter()
const activePane = computed({
  get: () => Math.max(TABS.indexOf(String(route.query.tab ?? '')), 0),
  set: (index: number) => {
    router.replace({ query: { ...route.query, tab: index > 0 ? TABS[index] : undefined } })
  },
})

const reference = useReferenceStore()
function bodyName(key: string): string {
  return reference.bodies.find((b) => b.key === key)?.name ?? key
}

/** Rows on a page of the tables: the setting, which also hides the pagination of a short table. */
const perPage = usePerPage()
</script>

<template>
  <section class="view-page view-aspects">

  <ControlPanel>
    <BodySelect v-model="bodies.keys" view="aspects" :perspective="ps.value" />
    <MomentFields :form="moment" />
    <PerspectiveSelect v-model="ps.value" :allow="ASPECT_PERSPECTIVES" />
    <LocationFields v-if="ps.value === 'topo'" />
    <AspectOrbsEditor v-model="aspects.defs" />
    <RunButton :loading="loading" @click="submit" />
  </ControlPanel>

  <InfoNote>Every aspect between the selected bodies, by ecliptic longitude. Divergence is how far their separation is from the exact angle: negative when they are closer together. On the wheel a line is thicker the nearer its aspect is to exact; point at a line or a body to single out its aspects.</InfoNote>

  <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
    <template #default="{ data: res }">
      <b-tabs v-model="activePane" size="is-small" :animated="false" class="rise-sets-tabs aspects-tabs">
        <b-tab-item label="Wheel" icon="chart-donut">
          <AspectWheel
            v-if="activePane === 0"
            :bodies="(res as AspectsResult).bodies"
            :aspects="(res as AspectsResult).aspects"
            :name-of="bodyName"
            :terrestrial="isTerrestrial((res as AspectsResult).ps)"
          />
        </b-tab-item>
        <b-tab-item label="Table" icon="table">
          <b-table :data="(res as AspectsResult).aspects" striped narrowed :paginated="((res as AspectsResult).aspects).length > perPage" :per-page="perPage">
            <template #bottom-left><RowsPerPage /></template>
            <b-table-column field="a" label="Body A" v-slot="props"><BodyKey :value="props.row.a" /></b-table-column>
            <b-table-column field="b" label="Body B" v-slot="props"><BodyKey :value="props.row.b" /></b-table-column>
            <b-table-column field="aspect" label="Aspect" v-slot="props"><AspectName :angle="props.row.aspect" /></b-table-column>
            <b-table-column field="orb" label="Orb" v-slot="props">{{ round(props.row.orb, 2) }}</b-table-column>
            <b-table-column field="divergence" label="Divergence" v-slot="props">{{ roundSigned(props.row.separation - props.row.aspect, 3) }}</b-table-column>
            <b-table-column field="separation" label="Separation" v-slot="props">{{ round(props.row.separation, 3) }}</b-table-column>
          </b-table>
        </b-tab-item>
      </b-tabs>
    </template>
  </ResultPanel>
  </section>
</template>
