import { apiFetch } from './client'

export interface AppNotification {
  id: string
  title: string | null
  body: string | null
  link: string | null
  readAt: string | null
  createdAt: string
}

export interface NotificationPreference {
  proposalEnabled: boolean
  confirmationEnabled: boolean
  emailEnabled: boolean
  smsEnabled: boolean
  pushEnabled: boolean
}

export const NOTIFICATIONS_KEY = 'omni/notifications'
export const listNotifications = () => apiFetch<{ unread: number; items: AppNotification[] }>('/omni/notifications')
export const readAllNotifications = () => apiFetch('/omni/notifications/read', { method: 'POST' })
export const getPreference = () => apiFetch<NotificationPreference>('/notification-preferences/me')
export const savePreference = (patch: Partial<NotificationPreference>) =>
  apiFetch<NotificationPreference>('/notification-preferences/me', { method: 'PUT', body: JSON.stringify(patch) })
