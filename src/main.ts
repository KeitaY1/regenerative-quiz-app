/*
 * Vueアプリの起動順を管理するエントリーポイント。
 * 認証状態を確定してからRouterを開始し、保護ルートの初回判定が未初期化状態を参照しないようにする。
 */
import { createApp, watch } from 'vue'
import { createPinia } from 'pinia'
import App from '@/App.vue'
import router from '@/router'
import { ROUTES } from '@/router/routes'
import { useAuthStore } from '@/stores/authStore'
import { useQuizStore } from '@/stores/quizStore'
import '@/style.css'

const bootstrap = async (): Promise<void> => {
  const app = createApp(App)
  const pinia = createPinia()

  // StoreをRouterガードでも利用できるよう、先にPiniaをアプリへ登録する。
  app.use(pinia)

  const authStore = useAuthStore(pinia)
  await authStore.initialize()

  // Router開始前に復元候補だけを準備し、直リンクViewの早すぎるリダイレクトを防ぐ。
  const quizStore = useQuizStore(pinia)
  quizStore.prepareInProgressQuiz(authStore.user?.id ?? null)

  watch(
    () => authStore.user?.id ?? null,
    (userId, previousUserId) => {
      // 認証ユーザーを境界として進行状態を分離し、別ユーザーへ問題・回答を引き継がない。
      if (previousUserId && previousUserId !== userId) {
        quizStore.resetQuiz()

        // ログアウトやセッション失効後に、前ユーザーの空になった回答画面を残さない。
        if (
          router.currentRoute.value.path === ROUTES.QUIZ ||
          router.currentRoute.value.path === ROUTES.EXPLANATION ||
          router.currentRoute.value.path === ROUTES.RESULT
        ) {
          void router.replace(ROUTES.QUIZ_START)
        }
      }

      if (userId && userId !== previousUserId) {
        quizStore.prepareInProgressQuiz(userId)
      }
    },
  )

  // 初期URLのガードと遷移が完了してからDOMへ描画する。
  app.use(router)
  await router.isReady()

  app.mount('#app')
}

void bootstrap()
