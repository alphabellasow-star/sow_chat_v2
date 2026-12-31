/* SowChat Service Worker notification handler (messages, quick-reply, and incoming calls) */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action || '';
  const replyText = typeof event.reply === 'string' ? event.reply.trim() : '';
  const conversationId = data.conversationId || '';
  const callId = data.callId || '';

  const broadcast = (payload) => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('sowchat-notif');
        bc.postMessage(payload);
        bc.close();
      }
    } catch {
      // ignore BroadcastChannel failures
    }
  };

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      const targetUrl =
        data.kind === 'call' && callId
          ? `/?call=${encodeURIComponent(callId)}${action === 'accept' || action === 'decline' ? `&callAction=${action}` : ''}`
          : conversationId
            ? `/?conv=${encodeURIComponent(conversationId)}${action === 'reply' && replyText ? `&reply=${encodeURIComponent(replyText)}` : ''}`
            : '/';

      const payload =
        action === 'reply' && replyText && conversationId
          ? { type: 'SOWCHAT_QUICK_REPLY', conversationId, text: replyText }
          : data.kind === 'call' && callId
            ? { type: 'SOWCHAT_CALL_ACTION', callId, action: action === 'decline' ? 'decline' : 'accept' }
            : conversationId
              ? { type: 'SOWCHAT_OPEN_CONVERSATION', conversationId }
              : { type: 'SOWCHAT_OPEN_APP' };

      broadcast(payload);

      for (const client of clientList) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage(payload);
          return;
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'SowChat', body: event.data ? event.data.text() : 'Nouveau message sur SowChat' };
  }

  const title = payload.title || 'SowChat';
  const body = payload.body || 'Nouveau message sur SowChat';
  const conversationId = payload.conversationId || '';
  const callId = payload.callId || '';
  const isCall = payload.type === 'call' && Boolean(callId);

  const actions = isCall
    ? [
        { action: 'accept', title: 'Répondre' },
        { action: 'decline', title: 'Refuser' },
      ]
    : conversationId
      ? [
          { action: 'reply', type: 'text', title: 'Répondre', placeholder: 'Écrire une réponse…' },
          { action: 'open', title: 'Ouvrir' },
        ]
      : [{ action: 'open', title: 'Ouvrir' }];

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: isCall ? `sowchat-call-${callId}` : conversationId ? `sowchat-conv-${conversationId}` : 'sowchat-push',
      renotify: true,
      requireInteraction: isCall,
      data: {
        kind: isCall ? 'call' : 'message',
        conversationId,
        callId,
        url: isCall ? `/?call=${encodeURIComponent(callId)}` : conversationId ? `/?conv=${encodeURIComponent(conversationId)}` : '/',
      },
      actions,
    })
  );
});
