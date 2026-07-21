<script setup lang="ts">
/*
 * サーバー上のブックマークと現在の問題カタログを結合し、絞り込み・ページング・再出題を行う画面。
 * 永続化はBookmark Store、問題準備と復習セッション生成はQuiz Storeへ委譲する。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import AppBadge from '@/components/common/AppBadge.vue'
import { DIFFICULTY_LABELS, THEME_LABELS } from '@/constants/quiz'
import { ROUTES } from '@/router'
import type { BookmarkItem } from '@/types/bookmark'
import { useBookmarkStore } from '@/stores/bookmarkStore'
import { useQuizStore } from '@/stores/quizStore'
import type { Difficulty, Question, QuizTheme } from '@/types/question'
import PageHeader from '@/components/common/PageHeader.vue'
import WeeklyAnswerCountCard from '@/components/quiz/WeeklyAnswerCountCard.vue'

type ThemeFilter = QuizTheme | 'all'
type DifficultyFilter = Difficulty | 'all'

type BookmarkDisplayItem = BookmarkItem & {
  question: Question
}

// 1ページの表示件数。絞り込み結果全体からこの単位で切り出す。
const PAGE_SIZE = 4

const router = useRouter()
const bookmarkStore = useBookmarkStore()
const quizStore = useQuizStore()

const selectedTheme = ref<ThemeFilter>('all')
const selectedDifficulty = ref<DifficultyFilter>('all')
const currentPage = ref(1)
const isStartingQuiz = ref(false)
const errorMessage = ref('')

const themeOptions: Array<{
  value: ThemeFilter
  label: string
}> = [
  {
    value: 'all',
    label: 'すべて',
  },
  ...Object.entries(THEME_LABELS).map(([value, label]) => ({
    value: value as QuizTheme,
    label,
  })),
]

const difficultyOptions: Array<{
  value: DifficultyFilter
  label: string
}> = [
  {
    value: 'all',
    label: 'すべて',
  },
  ...Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({
    value: value as Difficulty,
    label,
  })),
]

/**
 * キーは問題ID、値は現在公開中の問題です。
 * ブックマーク自体はIDだけを持つため、一覧表示と再出題に必要な本文をここで補います。
 */
const questionMap = computed(() => {
  return new Map<number, Question>(
    quizStore.allQuestions.map((question) => [question.id, question]),
  )
})

/**
 * ブックマーク情報と現在の問題カタログを結合します。
 *
 * 非公開化などで現在カタログに存在しない問題は、表示用データから除外します。
 */
const bookmarkItems = computed<BookmarkDisplayItem[]>(() => {
  return bookmarkStore.items.flatMap((bookmark) => {
    const question = questionMap.value.get(bookmark.questionId)

    if (!question) {
      return []
    }

    return [
      {
        ...bookmark,
        question,
      },
    ]
  })
})

// フィルター後の配列を唯一の基準にし、件数・ページング・一括出題を一致させる。
const filteredItems = computed(() => {
  return bookmarkItems.value.filter((item) => {
    const matchesTheme =
      selectedTheme.value === 'all' || item.question.theme === selectedTheme.value

    const matchesDifficulty =
      selectedDifficulty.value === 'all' || item.question.difficulty === selectedDifficulty.value

    return matchesTheme && matchesDifficulty
  })
})

const totalPages = computed(() => {
  return Math.max(1, Math.ceil(filteredItems.value.length / PAGE_SIZE))
})

const paginatedItems = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE

  return filteredItems.value.slice(start, start + PAGE_SIZE)
})

const formatBookmarkDate = (dateText: string): string => {
  const date = new Date(dateText)

  if (Number.isNaN(date.getTime())) {
    return '追加日不明'
  }

  return (
    new Intl.DateTimeFormat('ja-JP', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(date)
      .replace(/\//g, '/') + ' に追加'
  )
}

// const difficultyBadgeClass = (difficulty: Difficulty): string => {
//   const classMap: Record<Difficulty, string> = {
//     beginner: 'border-emerald-100 bg-emerald-50 text-emerald-700',
//     intermediate: 'border-sky-100 bg-sky-50 text-sky-700',
//     advanced: 'border-violet-100 bg-violet-50 text-violet-700',
//   }

//   return classMap[difficulty]
// }

/**
 * 指定された問題IDでクイズを開始します。
 */
const startQuiz = async (questionIds: number[]): Promise<void> => {
  // ボタン連打による複数セッション生成と重複遷移を防ぐ。
  if (questionIds.length === 0 || isStartingQuiz.value) {
    return
  }

  errorMessage.value = ''
  isStartingQuiz.value = true

  try {
    // 既存の復習クイズ開始処理を再利用します。
    const started = await quizStore.startReviewQuiz(questionIds, 'review')

    if (!started) {
      errorMessage.value = quizStore.errorMessage || 'クイズを開始できませんでした。'

      return
    }

    await router.push(ROUTES.QUIZ)
  } catch (error) {
    console.error('[BookmarkView] クイズ開始に失敗しました。', error)

    errorMessage.value = 'クイズを開始できませんでした。'
  } finally {
    isStartingQuiz.value = false
  }
}

/**
 * 現在の絞り込み条件に一致する問題を、
 * すべて出題します。
 *
 * 現在表示中のページだけではなく、
 * 絞り込み結果全体が対象です。
 */
const startFilteredQuiz = async (): Promise<void> => {
  const questionIds = filteredItems.value.map((item) => item.question.id)

  await startQuiz(questionIds)
}

const startSingleQuestion = async (questionId: number): Promise<void> => {
  await startQuiz([questionId])
}

const removeBookmark = (questionId: number): void => {
  bookmarkStore.remove(questionId)
}

const goToPreviousPage = (): void => {
  if (currentPage.value <= 1) {
    return
  }

  currentPage.value -= 1
}

const goToNextPage = (): void => {
  if (currentPage.value >= totalPages.value) {
    return
  }

  currentPage.value += 1
}

/**
 * 絞り込み条件を変えたら先頭ページへ戻します。
 */
watch([selectedTheme, selectedDifficulty], () => {
  currentPage.value = 1
  errorMessage.value = ''
})

/**
 * 最後のページでブックマークを解除した場合など、
 * 現在ページが存在しなくなったときに補正します。
 */
watch(totalPages, (newTotalPages) => {
  if (currentPage.value > newTotalPages) {
    currentPage.value = newTotalPages
  }
})

onMounted(async () => {
  // ブックマーク一覧と問題カタログは独立したStoreから取得し、揃った時点でcomputedが結合する。
  bookmarkStore.reload()

  try {
    // 問題本文がなければ一覧と再出題を組み立てられないため、現在カタログを準備する。
    await quizStore.ensureQuestionsLoaded()
  } catch (error) {
    console.error('[BookmarkView] 問題データの読み込みに失敗しました。', error)

    errorMessage.value = '問題データを読み込めませんでした。'
  }
})

const selectedThemeLabel = computed(() => {
  return themeOptions.find((option) => option.value === selectedTheme.value)?.label ?? 'すべて'
})

const selectedDifficultyLabel = computed(() => {
  return (
    difficultyOptions.find((option) => option.value === selectedDifficulty.value)?.label ?? 'すべて'
  )
})
</script>

<template>
  <AppLayout>
    <div class="mx-auto w-full max-w-280">
      <!-- ページヘッダー -->
      <header class="mb-7 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <PageHeader title="ブックマーク" description="あとで見返したい問題を確認できます。" />
        <WeeklyAnswerCountCard :count="156" />
      </header>

      <!-- ブックマーク一覧全体 -->
      <section class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <!-- フィルター -->
        <div
          class="flex flex-col gap-5 border-b border-slate-200 p-5 md:p-6 xl:flex-row xl:items-end xl:justify-between"
        >
          <div class="flex flex-col gap-4 sm:flex-row sm:items-end">
            <!-- テーマ -->
            <label class="block">
              <span class="mb-2 block text-sm font-bold text-slate-800"> テーマ </span>

              <div class="relative">
                <select
                  v-model="selectedTheme"
                  class="min-h-13 w-full min-w-62.5 appearance-none rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-4 font-medium text-slate-900 outline-none transition hover:border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                >
                  <option v-for="option in themeOptions" :key="option.value" :value="option.value">
                    {{ option.label }}
                  </option>
                </select>

                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  class="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-600"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </label>

            <!-- 難易度 -->
            <label class="block">
              <span class="mb-2 block text-sm font-bold text-slate-800"> 難易度 </span>

              <div class="relative">
                <select
                  v-model="selectedDifficulty"
                  class="min-h-13 w-full min-w-62.5 appearance-none rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-4 font-medium text-slate-900 outline-none transition hover:border-orange-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                >
                  <option
                    v-for="option in difficultyOptions"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select>

                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  class="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-600"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </label>
          </div>

          <!-- 絞り込み結果を一括出題 -->
          <button
            type="button"
            :disabled="filteredItems.length === 0 || isStartingQuiz"
            class="inline-flex min-h-14 items-center justify-center rounded-xl border border-emerald-700 bg-emerald-700 px-7 text-base font-bold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
            @click="startFilteredQuiz"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" class="mr-2 size-4" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>

            現在の絞り込み結果
            {{ filteredItems.length }}問に挑戦する
          </button>
        </div>

        <p
          v-if="errorMessage"
          class="mx-5 mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700 md:mx-6"
        >
          {{ errorMessage }}
        </p>

        <!-- 問題読み込み中 -->
        <div v-if="quizStore.isLoading" class="p-12 text-center">
          <div
            class="mx-auto size-9 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600"
          />

          <p class="mt-4 font-bold text-slate-600">問題を読み込んでいます</p>
        </div>

        <!-- ブックマークが0件 -->
        <div v-else-if="bookmarkItems.length === 0" class="px-6 py-16 text-center">
          <div
            class="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              class="size-8"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
            </svg>
          </div>

          <h2 class="mt-5 text-xl font-black text-slate-900">ブックマークした問題はありません</h2>

          <p class="mx-auto mt-3 max-w-md leading-7 text-slate-500">
            クイズや解説画面から、あとで見返したい問題を保存できます。
          </p>

          <button
            type="button"
            class="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-700 px-6 font-bold text-white transition hover:bg-emerald-800"
            @click="router.push(ROUTES.QUIZ_START)"
          >
            クイズを始める
          </button>
        </div>

        <!-- 絞り込み結果が0件 -->
        <div v-else-if="filteredItems.length === 0" class="px-6 py-16 text-center">
          <h2 class="text-xl font-black text-slate-900">条件に一致する問題はありません</h2>

          <p class="mt-3 text-slate-500">テーマまたは難易度を変更してください。</p>
        </div>

        <!-- ブックマーク一覧 -->
        <div v-else>
          <article
            v-for="item in paginatedItems"
            :key="item.question.id"
            class="grid gap-5 border-b border-slate-200 px-5 py-5 last:border-b-0 md:px-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
          >
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-3">
                <AppBadge tone="green">
                  テーマ：{{ THEME_LABELS[item.question.theme] }}
                </AppBadge>
                <AppBadge tone="orange">
                  難易度：{{ DIFFICULTY_LABELS[item.question.difficulty] }}
                </AppBadge>
              </div>

              <h2 class="mt-3 text-sm font-black leading-7 text-slate-950 md:text-base">
                {{ item.question.question }}
              </h2>

              <p class="mt-1.5 text-sm font-medium text-slate-500">
                {{ formatBookmarkDate(item.createdAt) }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-3 lg:justify-end">
              <button
                type="button"
                :disabled="isStartingQuiz"
                class="inline-flex min-h-12 min-w-42.5 items-center justify-center rounded-xl border border-emerald-700 bg-white px-5 font-bold text-emerald-700 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
                @click="startSingleQuestion(item.question.id)"
              >
                この問題を解く
              </button>

              <button
                type="button"
                class="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 font-bold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-300 focus:ring-offset-2"
                :aria-label="`${item.question.question}のブックマークを解除`"
                @click="removeBookmark(item.question.id)"
              >
                解除
              </button>
            </div>
          </article>
        </div>

        <!-- ページネーション -->
        <nav
          v-if="filteredItems.length > PAGE_SIZE"
          class="flex items-center justify-center gap-8 border-t border-slate-200 px-6 py-6"
          aria-label="ブックマークのページ切り替え"
        >
          <button
            type="button"
            :disabled="currentPage === 1"
            class="inline-flex min-h-12 min-w-30 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            @click="goToPreviousPage"
          >
            前へ
          </button>

          <p class="min-w-16 text-center text-lg font-black text-slate-900">
            {{ currentPage }}
            /
            {{ totalPages }}
          </p>

          <button
            type="button"
            :disabled="currentPage === totalPages"
            class="inline-flex min-h-12 min-w-30 items-center justify-center rounded-xl border border-emerald-700 bg-white px-5 font-bold text-emerald-700 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
            @click="goToNextPage"
          >
            次へ
          </button>
        </nav>
      </section>
    </div>
  </AppLayout>
</template>
