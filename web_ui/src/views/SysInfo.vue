<template>
  <div class="sys-info">
    <a-card :bordered="false" class="sys-info-card" title="关于软件">
      <div class="about-meta">
        <div class="about-row">
          当前版本
          <span class="about-row-value">{{ appVersion || '-' }}</span>
        </div>
      </div>
    </a-card>
    <a-card :bordered="false" class="sys-info-card" title="系统资源">
       <SystemResources :resources="sysInfo.resources" />
    </a-card>
    <a-card :bordered="false" class="sys-info-card" title="文章统计">
      <template #extra>
        <a-button 
          type="primary" 
          size="small" 
          :loading="refreshing"
          @click="handleRefreshArticleStats"
        >
          <template #icon><reload-outlined /></template>
          刷新
        </a-button>
      </template>
      <a-descriptions bordered :column="{ xs: 1, sm: 1, md: 1, lg: 2 }">
         <a-descriptions-item label="公众号总数">
          <template #label> <desktop-outlined /> 公众号总数 </template>
          {{ sysInfo.article?.mp_all_count || 0 }}
        </a-descriptions-item>
        <a-descriptions-item label="文章总数">
          <template #label> <desktop-outlined /> 文章总数 </template>
          {{ sysInfo.article?.all_count || 0 }}
        </a-descriptions-item>
        <a-descriptions-item label="无正文数量">
          <template #label> <desktop-outlined /> 无正文数量 </template>
          {{ sysInfo.article?.no_content_count || 0 }}
        </a-descriptions-item>
        <a-descriptions-item label="有正文数量">
          <template #label> <desktop-outlined /> 有正文数量 </template>
          {{ sysInfo.article?.has_content_count || 0 }}
        </a-descriptions-item>
        <a-descriptions-item label="已删除">
          <template #label> <desktop-outlined /> 已删除 </template>
          {{ sysInfo.article?.wrong_count || 0 }}
        </a-descriptions-item>
      </a-descriptions>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { getSysInfo, refreshArticleStats } from "@/api/sysInfo";
import type { SysInfo } from "@/api/sysInfo";
import SystemResources from "@/components/SystemResources.vue";
import { message } from 'ant-design-vue';
import { isDesktopApp } from '@/utils/auth';

const refreshing = ref(false);
const isDesktop = isDesktopApp();
const appVersion = ref('');

const sysInfo = ref<SysInfo>({
  os: {
    name: "",
    version: "",
    release: "",
  },
  python_version: "",
  uptime: 0,
  system: {
    node: "",
    machine: "",
    processor: "",
  },
  api_version: "/api/v1/wx",
  core_version: "",
  wx: {
    token: "",
    expiry_time: "",
  },
  queue: {
    is_running: false,
    pending_tasks: 0,
  },
});

const loadAppVersion = async () => {
  if (!isDesktop || !window.electronAPI?.app?.getVersion) {
    appVersion.value = '';
    return;
  }
  try {
    appVersion.value = await window.electronAPI.app.getVersion();
  } catch (error) {
    console.error('读取应用版本失败', error);
    appVersion.value = '';
  }
};

// 手动刷新文章统计
const handleRefreshArticleStats = async () => {
  try {
    refreshing.value = true;
    await refreshArticleStats();
    message.success('文章统计刷新任务已启动,请稍后刷新页面查看最新数据');
    // 3秒后自动刷新数据
    setTimeout(async () => {
      sysInfo.value = await getSysInfo();
      message.success('文章统计已更新');
    }, 3000);
  } catch (error: any) {
    message.error(error.message || '刷新失败');
  } finally {
    refreshing.value = false;
  }
};

onMounted(async () => {
  await loadAppVersion();
  sysInfo.value = await getSysInfo()
});
</script>

<style scoped>
.sys-info {
  padding: 16px;
}

.sys-info-container {
  margin-top: 16px;
}

.sys-info-card {
  margin-bottom: 16px;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.12);
  transition: all 0.3s ease;
  background: var(--color-bg-2);
  height: 100%;
}

.sys-info-card:hover {
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16);
  transform: translateY(-2px);
}

.sys-info-card :deep(.ant-card-head) {
  border-bottom: none;
}

.sys-info-card :deep(.ant-descriptions-item-label) {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
}

.sys-info-card :deep(.ant-descriptions-item-content) {
  color: var(--color-text-1);
}

.sys-info-card :deep(.anticon) {
  font-size: 16px;
}

.sys-info-card :deep(.ant-descriptions-row) {
  padding: 12px 0;
}

.sys-info-card :deep(.ant-descriptions-item) {
  padding-bottom: 0;
}

.about-meta {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.about-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  color: var(--color-text-1);
  font-size: 14px;
}

.about-row-value {
  margin-left: 8px;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
</style>
