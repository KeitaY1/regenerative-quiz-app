/*
 * Vueアプリの起動順を管理するエントリーポイント。
 * 認証状態を確定してからRouterを開始し、保護ルートの初回判定が未初期化状態を参照しないようにする。
 */
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from '@/App.vue'
import router from '@/router'
import { useAuthStore } from '@/stores/authStore'
import '@/style.css'

const bootstrap = async (): Promise<void> => {
  const app = createApp(App)
  const pinia = createPinia()

  // StoreをRouterガードでも利用できるよう、先にPiniaをアプリへ登録する。
  app.use(pinia)

  const authStore = useAuthStore(pinia)
  await authStore.initialize()

  // 初期URLのガードと遷移が完了してからDOMへ描画する。
  app.use(router)
  await router.isReady()

  app.mount('#app')
}

void bootstrap()
