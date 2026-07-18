<script setup lang="ts">
import { ref } from 'vue'

withDefaults(
  defineProps<{
    id: string
    label: string
    autocomplete?: string
    placeholder?: string
    required?: boolean
  }>(),
  {
    autocomplete: 'current-password',
    placeholder: '',
    required: true,
  },
)

const model = defineModel<string>({
  required: true,
})

const isVisible = ref(false)
</script>

<template>
  <label :for="id" class="block">
    <span
      class="mb-2 block text-sm font-bold text-slate-800"
    >
      {{ label }}
    </span>

    <div class="relative">
      <input
        :id="id"
        v-model="model"
        :type="isVisible ? 'text' : 'password'"
        :autocomplete="autocomplete"
        :placeholder="placeholder"
        :required="required"
        class="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 pr-12 text-slate-950 outline-none transition placeholder:text-slate-400 hover:border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
      />

      <button
        type="button"
        class="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        :aria-label="
          isVisible
            ? 'パスワードを非表示にする'
            : 'パスワードを表示する'
        "
        @click="isVisible = !isVisible"
      >
        <svg
          v-if="!isVisible"
          viewBox="0 0 24 24"
          fill="none"
          class="size-5"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M2.1 12S5.5 5 12 5s9.9 7 9.9 7-3.4 7-9.9 7-9.9-7-9.9-7Z"
          />
          <circle cx="12" cy="12" r="3" />
        </svg>

        <svg
          v-else
          viewBox="0 0 24 24"
          fill="none"
          class="size-5"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m3 3 18 18" />
          <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
          <path d="M9.9 4.2A10.8 10.8 0 0 1 12 4c6.5 0 10 8 10 8a17.7 17.7 0 0 1-2.1 3.3" />
          <path d="M6.6 6.6C3.5 8.7 2 12 2 12s3.5 8 10 8a10.8 10.8 0 0 0 5.4-1.4" />
        </svg>
      </button>
    </div>
  </label>
</template>
