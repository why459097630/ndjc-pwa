export type ChatPushMessage = {
  id: string
  client_id: string | null
  role: string | null
  plain_text: string | null
  has_images: boolean | null
}

export function authorizedChatPushPreview(
  message: ChatPushMessage,
  conversationClientId: string | null,
  actor: 'public' | 'merchant'
): string {
  const expectedRole = actor === 'merchant' ? 'merchant' : 'client'
  if (!conversationClientId || message.client_id !== conversationClientId ||
      String(message.role || '').toLowerCase() !== expectedRole) {
    throw new Error('Chat message sender mismatch')
  }
  return String(message.plain_text || '').trim().slice(0, 160) ||
    (message.has_images ? 'Photo' : 'New message')
}
