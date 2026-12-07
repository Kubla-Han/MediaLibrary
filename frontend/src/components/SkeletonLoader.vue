<script setup lang="ts">
withDefaults(
  defineProps<{
    roundedClass?: string;
  }>(),
  {
    roundedClass: "rounded-xl",
  },
);
</script>

<template>
  <div
    class="animate-pulse bg-[var(--border-color)]"
    :class="roundedClass"
    aria-hidden="true"
  />
</template>
