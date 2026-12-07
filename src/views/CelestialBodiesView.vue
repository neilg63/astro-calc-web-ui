<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEndpoint } from '../api/useEndpoint'
import type { BodyRef, StarRef } from '../api/types'
import { usePerPage } from '../lib/paging'
import BodyKey from '../components/BodyKey.vue'
import ResultPanel from '../components/ResultPanel.vue'
import RowsPerPage from '../components/RowsPerPage.vue'

/** The panes: what the server can place in the sky, and the named fixed stars. */
const TABS = [
  { key: 'bodies', label: 'Bodies', icon: 'earth' },
  { key: 'stars', label: 'Stars', icon: 'star-four-points-outline' },
] as const
type TabKey = (typeof TABS)[number]['key']

const route = useRoute()
const router = useRouter()
/** The open pane, kept in the address: `?tab=stars`; the first pane needs no parameter. */
const activeTab = computed({
  get: () => Math.max(TABS.findIndex((t) => t.key === route.query.tab), 0),
  set: (index: number) => {
    router.replace({ query: { ...route.query, tab: index > 0 ? TABS[index]?.key : undefined } })
  },
})
const tab = computed<TabKey>(() => TABS[activeTab.value]!.key)

const bodies = useEndpoint<{ bodies: BodyRef[] }>('/bodies')
const stars = useEndpoint<{ stars: StarRef[] }>('/stars')

// Each list is fetched once, when its pane is first shown.
watch(
  tab,
  (key) => {
    const list = key === 'stars' ? stars : bodies
    if (!list.data.value && !list.loading.value) list.run({})
  },
  { immediate: true },
)

/** Rows on a page of the tables: the setting, which also hides the pagination of a short table. */
const perPage = usePerPage()
</script>

<template>
  <section class="view-page view-celestial-bodies">
    <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs celestial-bodies-tabs">
      <b-tab-item :label="TABS[0].label" :icon="TABS[0].icon">
        <ResultPanel :data="bodies.data.value" :error="bodies.error.value" :loading="bodies.loading.value">
          <template #default="{ data: res }">
            <b-table :data="(res as { bodies: BodyRef[] }).bodies" striped narrowed class="bodies-table">
              <b-table-column field="key" label="Key" v-slot="props"><BodyKey :value="props.row.key" /></b-table-column>
              <b-table-column field="name" label="Name" v-slot="props">{{ props.row.name }}</b-table-column>
              <b-table-column field="available" label="Available" v-slot="props">
                <b-tag :type="props.row.available ? 'is-success' : 'is-light'">{{ props.row.available ? 'yes' : 'no' }}</b-tag>
              </b-table-column>
            </b-table>
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item :label="TABS[1].label" :icon="TABS[1].icon">
        <ResultPanel :data="stars.data.value" :error="stars.error.value" :loading="stars.loading.value">
          <template #default="{ data: res }">
            <b-table :data="(res as { stars: StarRef[] }).stars" striped narrowed :paginated="(res as { stars: StarRef[] }).stars.length > perPage" :per-page="perPage" class="stars-table">
              <template #bottom-left><RowsPerPage /></template>
              <b-table-column field="key" label="Key" v-slot="props">{{ props.row.key }}</b-table-column>
              <b-table-column field="name" label="Name" v-slot="props">{{ props.row.name }}</b-table-column>
              <b-table-column field="hip" label="HIP" v-slot="props">{{ props.row.hip }}</b-table-column>
              <b-table-column field="magnitude" label="Magnitude" v-slot="props">{{ props.row.magnitude ?? '—' }}</b-table-column>
            </b-table>
          </template>
        </ResultPanel>
      </b-tab-item>
    </b-tabs>
  </section>
</template>
