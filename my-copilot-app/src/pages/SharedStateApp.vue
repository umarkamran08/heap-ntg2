<script setup lang="ts">
import { CopilotChat, CopilotKitProvider } from "@copilotkit/vue/v2";
import SharedWorkspace from "../components/v3/SharedWorkspace.vue"; // HARNESS: path (doc: ./components/SharedWorkspace.vue)
</script>

<template>
  <!-- HARNESS: runtime-url -> group V3 runtime on 8148 (doc: /api/copilotkit, no proxy shown) -->
  <CopilotKitProvider runtime-url="http://localhost:8148/api/copilotkit">
    <SharedWorkspace />
    <CopilotChat agent-id="workspace" />
  </CopilotKitProvider>
</template>
