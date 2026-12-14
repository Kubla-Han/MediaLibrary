<script setup lang="ts">
import { computed } from "vue";

export interface DonutChartSegment {
  id?: string | number;
  label: string;
  value: number;
  colorClass: string;
}

interface ComputedSegment extends DonutChartSegment {
  percent: number;
  dashArray: string;
  dashOffset: number;
}

const CIRCLE_RADIUS = 15.91549431;
const CIRCLE_CENTER = 21;

const props = withDefaults(
  defineProps<{
    title: string;
    subtitle?: string;
    totalLabel?: string;
    emptyMessage?: string;
    data: DonutChartSegment[];
  }>(),
  {
    subtitle: "",
    totalLabel: "Total",
    emptyMessage: "No data recorded yet.",
  },
);

const emit = defineEmits<{
  select: [segment: DonutChartSegment];
}>();

const totalCount = computed(() =>
  props.data.reduce((sum, item) => sum + (item.value > 0 ? item.value : 0), 0),
);

const segments = computed<ComputedSegment[]>(() => {
  const total = totalCount.value;
  if (total <= 0) return [];

  let cumulativePercent = 0;

  return props.data
    .filter((item) => item.value > 0)
    .map((item) => {
      const percent = (item.value / total) * 100;
      const dashOffset = -cumulativePercent;
      cumulativePercent += percent;

      return {
        ...item,
        percent,
        dashArray: `${percent} ${100 - percent}`,
        dashOffset,
      };
    });
});
</script>

<template>
  <div
    class="flex flex-col justify-between gap-5 overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--panel-bg)] p-6"
  >
    <div class="space-y-1">
      <h3 class="text-base font-semibold text-white">{{ title }}</h3>
      <p v-if="subtitle" class="text-xs text-slate-400">{{ subtitle }}</p>
    </div>

    <div
      v-if="totalCount === 0"
      class="flex flex-col items-center justify-center gap-3 py-6 text-center"
    >
      <div class="relative flex h-36 w-36 items-center justify-center">
        <svg viewBox="0 0 42 42" class="h-full w-full -rotate-90">
          <circle
            :cx="CIRCLE_CENTER"
            :cy="CIRCLE_CENTER"
            :r="CIRCLE_RADIUS"
            fill="transparent"
            stroke-width="4.5"
            class="stroke-[var(--border-color)]"
          />
        </svg>
        <div class="absolute inset-0 flex flex-col items-center justify-center">
          <span class="text-2xl font-bold text-slate-400">0</span>
          <span class="text-[11px] uppercase tracking-wider text-slate-500">
            {{ totalLabel }}
          </span>
        </div>
      </div>
      <p class="text-xs text-slate-400">{{ emptyMessage }}</p>
    </div>

    <div
      v-else
      class="flex min-w-0 flex-col items-center gap-6 sm:flex-row sm:items-center"
    >
      <!-- SVG Doughnut -->
      <div class="relative h-40 w-40 shrink-0">
        <svg
          viewBox="0 0 42 42"
          class="h-full w-full -rotate-90"
          role="img"
          :aria-label="`${title}: ${totalCount} ${totalLabel}`"
        >
          <circle
            :cx="CIRCLE_CENTER"
            :cy="CIRCLE_CENTER"
            :r="CIRCLE_RADIUS"
            fill="transparent"
            stroke-width="4.5"
            class="stroke-[var(--border-color)]"
          />
          <circle
            v-for="seg in segments"
            :key="seg.id ?? seg.label"
            :cx="CIRCLE_CENTER"
            :cy="CIRCLE_CENTER"
            :r="CIRCLE_RADIUS"
            fill="transparent"
            stroke-width="4.5"
            :stroke-dasharray="seg.dashArray"
            :stroke-dashoffset="seg.dashOffset"
            :class="seg.colorClass"
            class="transition-all duration-500"
          />
        </svg>

        <div
          class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
        >
          <span class="text-2xl font-bold tracking-tight text-white">
            {{ totalCount }}
          </span>
          <span class="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            {{ totalLabel }}
          </span>
        </div>
      </div>

      <!-- Clickable Legend -->
      <ul class="min-w-0 w-full flex-1 space-y-2 text-xs">
        <li
          v-for="seg in segments"
          :key="seg.id ?? seg.label"
          class="min-w-0 w-full"
        >
          <button
            type="button"
            class="flex min-w-0 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-transparent bg-[var(--app-bg)] px-3 py-1.5 text-left transition hover:border-indigo-500/50 hover:bg-[var(--border-color)]/40"
            @click="emit('select', seg)"
          >
            <span class="flex min-w-0 flex-1 items-center gap-2">
              <svg viewBox="0 0 12 12" class="h-3 w-3 shrink-0" aria-hidden="true">
                <circle
                  cx="6"
                  cy="6"
                  r="4"
                  fill="none"
                  stroke-width="3.5"
                  :class="seg.colorClass"
                />
              </svg>
              <span class="truncate font-medium text-slate-200">
                {{ seg.label }}
              </span>
            </span>

            <span class="shrink-0 font-semibold text-slate-300">
              {{ seg.value }}
              <span class="font-normal text-slate-500">
                ({{ Math.round(seg.percent) }}%)
              </span>
            </span>
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
