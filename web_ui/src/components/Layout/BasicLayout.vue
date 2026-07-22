<template>
  <div class="app-shell">
    <aside class="app-shell__rail" aria-label="主导航">
      <Navbar />
    </aside>
    <main id="main-content" class="app-shell__content">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import Navbar from './Navbar.vue'
</script>

<style scoped>
.app-shell {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: var(--werss-window-min-width);
  overflow: hidden;
  background: var(--werss-page-bg);
}

.app-shell__rail {
  flex: 0 0 var(--werss-rail-width);
  width: var(--werss-rail-width);
  background: var(--werss-surface);
  border-right: 1px solid var(--werss-border-nav);
  z-index: var(--werss-z-header);
}

.app-shell__content {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  background: var(--werss-page-bg);
  overscroll-behavior: contain;
}
</style>
