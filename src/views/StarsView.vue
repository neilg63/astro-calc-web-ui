<script setup lang="ts">
import { usePerPage } from '../lib/paging'
import RowsPerPage from '../components/RowsPerPage.vue'
import { onMounted } from 'vue'
import { useEndpoint } from '../api/useEndpoint'
import type { StarRef } from '../api/types'
import ResultPanel from '../components/ResultPanel.vue'

const { data, error, loading, run } = useEndpoint<{ stars: StarRef[] }>('/stars')
onMounted(() => run({}))

/** Rows on a page of the tables: the setting, which also hides the pagination of a short table. */
const perPage = usePerPage()
</script>

<template>
  <section class="view-page view-stars">
  <ResultPanel :data="data" :error="error" :loading="loading">
    <template #default="{ data: res }">
      <b-table :data="(res as { stars: StarRef[] }).stars" striped narrowed :paginated="((res as { stars: StarRef[] }).stars).length > perPage" :per-page="perPage">
        <template #bottom-left><RowsPerPage /></template>
        <b-table-column field="key" label="Key" v-slot="props">{{ props.row.key }}</b-table-column>
        <b-table-column field="name" label="Name" v-slot="props">{{ props.row.name }}</b-table-column>
        <b-table-column field="hip" label="HIP" v-slot="props">{{ props.row.hip }}</b-table-column>
        <b-table-column field="magnitude" label="Magnitude" v-slot="props">{{ props.row.magnitude ?? '—' }}</b-table-column>
      </b-table>
    </template>
  </ResultPanel>
  </section>
</template>
