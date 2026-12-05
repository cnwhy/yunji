<script setup lang="ts">
import { onMounted } from 'vue'
import { useAppStore } from '~/stores/app'
import { DataService } from '~/services/dataService'
import { AuthService } from '~/services/authService'
import { useRequestFetch } from '#app'

const appStore = useAppStore()
const route = useRoute()

// SSR：检查登录状态（/u/<username> 时透传 x-view-username，保证首屏即正确身份）
if (import.meta.server) {
  console.log('[server] layouts ')
  const viewUsername = route.params.username as string | undefined
  let fetchFn: any = useRequestFetch()
  if (viewUsername) {
    const base = fetchFn
    fetchFn = (url: string, opts: any = {}) => base(url, {
      ...opts,
      headers: { ...(opts.headers || {}), 'x-view-username': String(viewUsername) }
    })
  }
  await appStore.checkAuth(fetchFn)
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
  <div class="app-container">
    <slot />
    <CommonToast />
    <CorsDiagnosticModal />
    <AuthLoginModal />
  </div>
</template>

<style scoped lang="scss">
.app-container {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-height: 100vh;
  padding: 0 20px;
}
</style>
