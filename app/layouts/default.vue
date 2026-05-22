<script setup lang="ts">
import { onMounted } from 'vue'
import { useAppStore } from '~/stores/app'
import { DataService } from '~/services/dataService'
import { AuthService } from '~/services/authService'
import { useRequestFetch } from '#app'

const appStore = useAppStore()

if (import.meta.server){
  console.log('[server] layouts ')
  await appStore.checkAuth(useRequestFetch())
  // .then(()=>{
  //   console.log(`Checking auth...`)
  //   if(!appStore.currentUser){
  //     console.log(`User is not logged in.`)
  //     appStore.openLoginModal()
  //   }
  // }).catch((e)=>{
  //   console.error(`Error checking auth: `, e)
  // })
}


onMounted(() => {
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
