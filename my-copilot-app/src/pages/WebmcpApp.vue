<script setup lang="ts">
// HARNESS: the WebMCP page shows OrderSearch.vue ("must run inside your existing CopilotKitProvider") and, under "Expose every tool", the provider with :defaultWebMCPTools="true"; chat from the quickstart.
import { CopilotChat, CopilotKitProvider } from "@copilotkit/vue/v2";
import OrderSearch from "../components/v4/webmcp/OrderSearch.vue";
</script>
<template>
  <!-- HARNESS: shared quickstart runtime 8140 -->
  <CopilotKitProvider runtime-url="http://localhost:8140/api/copilotkit" :defaultWebMCPTools="true">
    <OrderSearch />
    <CopilotChat />
  </CopilotKitProvider>
</template>
