<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<template>
  <main
    class="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 sm:px-6"
  >
    <section class="w-full max-w-md">
      <div class="mb-7 flex justify-center">
        <div class="flex items-center gap-3">
          <div
            class="flex size-11 items-center justify-center rounded-full bg-emerald-700 text-white"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              class="size-7"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path
                d="M12 21c4.5-2.6 7-6.2 7-10.2C19 6.5 15.9 3 12 3S5 6.5 5 10.8C5 14.8 7.5 18.4 12 21Z"
              />
              <path d="M8.5 12.5c2.8 0 5-2.2 5-5" />
              <path d="M10 16c0-3.2 2.4-5.8 5.5-6.3" />
              <circle
                cx="9"
                cy="9"
                r="1"
                fill="currentColor"
                stroke="none"
              />
            </svg>
          </div>

          <p class="text-xl font-black text-emerald-800">
            再生医療クイズ
          </p>
        </div>
      </div>

      <div
        class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <header>
          <h1
            class="text-3xl font-black tracking-tight text-slate-950"
          >
            {{ title }}
          </h1>

          <p
            v-if="description"
            class="mt-2 text-sm font-medium leading-6 text-slate-500"
          >
            {{ description }}
          </p>
        </header>

        <div class="mt-7">
          <slot />
        </div>

        <footer
          v-if="$slots.footer"
          class="mt-7 border-t border-slate-100 pt-6"
        >
          <slot name="footer" />
        </footer>
      </div>
    </section>
  </main>
</template>
