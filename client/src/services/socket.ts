import { io, Socket } from 'socket.io-client'

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001')

let socket: Socket | null = null
let activeToken: string | undefined = undefined
let joinedBusinessId: string | undefined = undefined

function getStoredBusinessId(): string | undefined {
  try {
    const authRaw = localStorage.getItem('auth-storage')
    if (authRaw) {
      const parsed = JSON.parse(authRaw)
      if (parsed?.state?.business?.id) return parsed.state.business.id
    }
    return localStorage.getItem('businessId') || undefined
  } catch {
    return undefined
  }
}

export const getSocket = (token?: string, businessId?: string): Socket => {
  const resolvedToken = token ?? (localStorage.getItem('accessToken') || undefined)
  const resolvedBizId = businessId || joinedBusinessId || getStoredBusinessId()
  if (resolvedBizId) joinedBusinessId = resolvedBizId

  if (socket && activeToken === resolvedToken) {
    if (resolvedBizId && socket.connected) {
      socket.emit('join:business', resolvedBizId)
    }
    return socket
  }

  if (socket) {
    socket.disconnect()
    socket = null
  }

  activeToken = resolvedToken
  socket = io(SOCKET_URL, {
    auth: { token: resolvedToken },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionAttempts: Infinity,
    timeout: 5000,
  })

  socket.on('connect', () => {
    const biz = joinedBusinessId || getStoredBusinessId()
    if (biz) {
      socket?.emit('join:business', biz)
    }
  })

  socket.on('connect_error', (err) => {
    if (err?.message === 'Authentication failed' && resolvedToken) {
      socket?.disconnect()
      socket = null
      activeToken = undefined
      socket = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        reconnection: true,
      })
      socket.on('connect', () => {
        const biz = joinedBusinessId || getStoredBusinessId()
        if (biz) socket?.emit('join:business', biz)
      })
    }
  })

  return socket
}

export const joinBusinessRoom = (businessId: string) => {
  if (!businessId) return
  joinedBusinessId = businessId
  const s = getSocket(undefined, businessId)
  s.emit('join:business', businessId)
}

export const joinOrderRoom = (orderNumberOrId: string) => {
  if (!orderNumberOrId) return
  const s = getSocket()
  s.emit('join:order', orderNumberOrId)
}

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect()
    socket = null
    activeToken = undefined
  }
}

export const reconnectSocket = (token?: string, businessId?: string) => {
  disconnectSocket()
  return getSocket(token, businessId)
}
