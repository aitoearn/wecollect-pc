import axios from 'axios'
import { Message } from '@arco-design/web-vue'

// 创建axios实例（桌面免登：不注入 Token，不跳转登录）
const http = axios.create({
  baseURL: (import.meta.env.VITE_API_BASE_URL || '') + 'api/v1/',
  timeout: 100000,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  }
})

http.interceptors.request.use(
  config => config,
  error => Promise.reject(error)
)

http.interceptors.response.use(
  response => {
    if (response.data?.code === 0) {
      // 使用 ?? 保留 data=false（如切换账号失败）语义
      if (Object.prototype.hasOwnProperty.call(response.data ?? {}, 'data')) {
        return response.data.data
      }
      return response.data?.detail ?? response.data ?? response
    }
    const data = response.data?.detail || response.data
    const errorMsg = data?.message || '请求失败'
    if (response.headers['content-type'] === 'application/json') {
      Message.error(errorMsg)
    } else {
      return response.data
    }
    return Promise.reject(response.data)
  },
  error => {
    const errorMsg = error?.response?.data?.message ||
                    error?.response?.data?.detail?.message ||
                    error?.response?.data?.detail ||
                    error?.message ||
                    '请求错误'
    return Promise.reject(errorMsg)
  }
)

export default http
