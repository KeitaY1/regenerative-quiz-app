<script setup lang="ts">
import { useRouter } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import { ROUTES } from '@/router/routes'

const router = useRouter()

const goToLogin = (): void => {
  void router.push(ROUTES.LOGIN)
}
</script>

<template>
  <AppButton variant="secondary" size="sm" @click="goToLogin"> ログイン </AppButton>
</template>
