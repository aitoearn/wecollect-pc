import http from './http'
import axios from 'axios'
import { Message } from '@arco-design/web-vue'

let qrCodeIntervalId: number = 0
let qrCodeCounter = 0

export const QRCode = () => {
  return new Promise((resolve, reject) => {
    if (qrCodeIntervalId) {
      clearInterval(qrCodeIntervalId)
      qrCodeIntervalId = 0
    }
    qrCodeCounter = 0

    http.get('/wx/auth/qr/code').then(res => {
      const maxAttempts = 500
      qrCodeIntervalId = setInterval(() => {
        qrCodeCounter++
        if (qrCodeCounter > maxAttempts) {
          clearInterval(qrCodeIntervalId)
          qrCodeIntervalId = 0
          reject(new Error('获取二维码超时'))
          return
        }
        axios.head(res?.code).then(response => {
          if (response.status == 200) {
            clearInterval(qrCodeIntervalId)
            resolve(res)
          }
        }).catch(err => {
          if (qrCodeCounter >= maxAttempts) {
            clearInterval(qrCodeIntervalId)
            reject(err)
          }
        })
      }, 1000)
    }).catch(reject)
  })
}

let interval_status_Id: number = 0
export const checkQRCodeStatus = () => {
  return new Promise((resolve, reject) => {
    if (interval_status_Id) {
      clearInterval(interval_status_Id)
      qrCodeIntervalId = 0
    }
    interval_status_Id = setInterval(() => {
      http.get('wx/auth/qr/status').then(response => {
        if (response?.login_status) {
          Message.success('授权成功')
          clearInterval(interval_status_Id)
          resolve(response)
        } else if (response?.qr_code === false) {
          Message.error('二维码已失效，请重新获取')
          clearInterval(interval_status_Id)
          reject(new Error('二维码已失效'))
        }
      }).catch(() => {
        // 轮询中忽略瞬时错误
      })
    }, 3000)
  })
}

export const switchWechatAccount = () => {
  return http.post('/wx/auth/switch')
}
