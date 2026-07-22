import { createRouter, createWebHistory } from 'vue-router'
import BasicLayout from '../components/Layout/BasicLayout.vue'
import ExportRecords from '../views/ExportRecords.vue'
import ArticleList from '../views/ArticleList.vue'
import AddSubscription from '../views/AddSubscription.vue'
import WeChatMpManagement from '../views/WeChatMpManagement.vue'
import ConfigList from '../views/ConfigList.vue'
import ConfigDetail from '../views/ConfigDetail.vue'
import MessageTaskList from '../views/MessageTaskList.vue'
import MessageTaskForm from '../views/MessageTaskForm.vue'
import NovelReader from '../views/NovelReader.vue'
import FilterRuleList from '../views/FilterRuleList.vue'
import FilterRuleForm from '../views/FilterRuleForm.vue'
import TaskQueueView from '../views/TaskQueueView.vue'

const routes = [
  {
    path: '/',
    component: BasicLayout,
    children: [
      {
        path: '',
        name: 'Home',
        component: ArticleList,
      },
      {
        path: 'add-subscription',
        name: 'AddSubscription',
        component: AddSubscription,
      },
      {
        path: 'wechat/mp',
        name: 'WeChatMpManagement',
        component: WeChatMpManagement,
      },
      {
        path: 'configs',
        name: 'ConfigList',
        component: ConfigList,
      },
      {
        path: 'export/records',
        name: 'ExportList',
        component: ExportRecords,
      },
      {
        path: 'configs/:key',
        name: 'ConfigDetail',
        component: ConfigDetail,
        props: true,
      },
      {
        path: 'message-tasks',
        name: 'MessageTaskList',
        component: MessageTaskList,
      },
      {
        path: 'message-tasks/add',
        name: 'MessageTaskAdd',
        component: MessageTaskForm,
      },
      {
        path: 'message-tasks/edit/:id',
        name: 'MessageTaskEdit',
        component: MessageTaskForm,
        props: true,
      },
      {
        path: 'sys-info',
        name: 'SysInfo',
        component: () => import('@/views/SysInfo.vue'),
      },
      {
        path: 'env-exception',
        name: 'EnvExceptionStats',
        component: () => import('@/views/EnvExceptionStats.vue'),
      },
      {
        path: 'filter-rules',
        name: 'FilterRuleList',
        component: FilterRuleList,
      },
      {
        path: 'filter-rules/add',
        name: 'FilterRuleAdd',
        component: FilterRuleForm,
      },
      {
        path: 'filter-rules/edit/:id',
        name: 'FilterRuleEdit',
        component: FilterRuleForm,
        props: true,
      },
      {
        path: 'task-queue',
        name: 'TaskQueue',
        component: TaskQueueView,
      },
      {
        path: 'wechat-status',
        name: 'WechatStatus',
        component: () => import('@/views/WechatStatus.vue'),
      },
    ]
  },
  {
    path: '/reader',
    name: 'NovelReader',
    component: NovelReader,
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

export default router
