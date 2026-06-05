<script setup lang="ts">
import { onMounted } from 'vue'
import { useAppStore } from '~/stores/app'
import { DataService } from '~/services/dataService'
import { AuthService } from '~/services/authService'
import { useRequestFetch } from '#app'

const appStore = useAppStore()
const route = useRoute()

// SSR：检查登录状态
if (import.meta.server){
  console.log('[server] layouts ')
  await appStore.checkAuth(useRequestFetch())
}

onMounted(async () => {
  // 引导页面不需要检查登录状态
  if (route.path === '/setup') return

  if(!appStore.currentUser){
    console.log('[Auth] User is not logged in.')
    appStore.checkAuth().then(()=>{
      if(!appStore.currentUser){
        appStore.openLoginModal()
      }
    }).catch((e)=>{
      console.error('[Auth] Error checking auth:', e)
    })
  }
})
</script>

<template>
  <div>
    <slot />
    <CommonToast />
    <AuthLoginModal />
  </div>
</template>
