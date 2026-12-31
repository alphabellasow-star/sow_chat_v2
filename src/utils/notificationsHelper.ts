export interface NotificationPayloadInput {
  title: string;
  body: string;
  conversationId?: string;
  callId?: string;
  iconUrl?: string;
  imageUrl?: string;
  type: 'message' | 'group' | 'call' | 'announcement' | 'other';
  tag?: string;
}

export interface NotificationActionSpec {
  action: string;
  title: string;
  type?: 'button' | 'text';
  placeholder?: string;
}

export interface BuiltNotificationConfig {
  title: string;
  options: NotificationOptions & {
    renotify?: boolean;
    requireInteraction?: boolean;
    vibrate?: number[];
    image?: string;
    actions?: NotificationActionSpec[];
  };
}

function sanitizeNotificationImageUrl(url?: string): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  return undefined;
}

export function buildNotificationConfig(input: NotificationPayloadInput): BuiltNotificationConfig {
  const safeTitle = (input.title || 'NEXILYA').trim().slice(0, 80);
  const safeBody = (input.body || 'Nouveau message sur NEXILYA').trim().slice(0, 220);
  const safeIcon = sanitizeNotificationImageUrl(input.iconUrl) || '/pwa-192x192.png';
  const safeImage = sanitizeNotificationImageUrl(input.imageUrl);

  if (input.type === 'call' && input.callId) {
    return {
      title: safeTitle,
      options: {
        body: safeBody,
        icon: safeIcon,
        badge: '/pwa-192x192.png',
        ...(safeImage ? { image: safeImage } : {}),
        tag: input.tag || `nexilya-call-${input.callId}`,
        renotify: true,
        requireInteraction: true,
        vibrate: [500, 220, 500, 220, 500, 220, 500],
        data: {
          kind: 'call',
          callId: input.callId,
          conversationId: input.conversationId || '',
          url: `/?call=${encodeURIComponent(input.callId)}`,
        },
        actions: [
          { action: 'accept', title: 'Répondre' },
          { action: 'decline', title: 'Refuser' },
        ],
      },
    };
  }

  const actions: NotificationActionSpec[] = input.conversationId
    ? [
        {
          action: 'reply',
          type: 'text',
          title: 'Répondre',
          placeholder: 'Écrire une réponse…',
        },
        { action: 'open', title: 'Ouvrir' },
      ]
    : [{ action: 'open', title: 'Ouvrir' }];

  const targetUrl = input.conversationId
    ? `/?conv=${encodeURIComponent(input.conversationId)}`
    : '/';

  return {
    title: safeTitle,
    options: {
      body: safeBody,
      icon: safeIcon,
      badge: '/pwa-192x192.png',
      ...(safeImage ? { image: safeImage } : {}),
      tag: input.tag || (input.conversationId ? `nexilya-conv-${input.conversationId}` : 'nexilya-notif'),
      renotify: true,
      vibrate: [180, 90, 180],
      data: {
        kind: input.type,
        conversationId: input.conversationId || '',
        url: targetUrl,
      },
      actions,
    },
  };
}

export function shouldNotifyItem(
  id: string,
  read: boolean,
  seenIds: Set<string>,
  initialSnapshotDone: boolean
): boolean {
  if (!id || read) return false;
  if (!initialSnapshotDone) return false;
  return !seenIds.has(id);
}

export interface NotificationDeepLink {
  conversationId: string | null;
  callId: string | null;
  callAction: 'accept' | 'decline' | null;
  replyText: string | null;
}

export function parseNotificationDeepLink(search: string): NotificationDeepLink {
  const params = new URLSearchParams(search || '');
  const conv = params.get('conv')?.trim() || null;
  const call = params.get('call')?.trim() || null;
  const rawAction = params.get('callAction');
  const callAction = rawAction === 'accept' || rawAction === 'decline' ? rawAction : null;
  const reply = params.get('reply')?.trim() || null;
  return {
    conversationId: conv,
    callId: call,
    callAction,
    replyText: reply,
  };
}

export async function requestNotificationPermissionSafely(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showAppNotification(input: NotificationPayloadInput): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const { title, options } = buildNotificationConfig(input);

  // Android Chrome PWAs require ServiceWorkerRegistration.showNotification()
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    } catch {
      // Fallback below for desktop browsers without active SW
    }
  }

  try {
    const n = new Notification(title, {
      body: options.body,
      icon: options.icon,
      tag: options.tag,
      data: options.data,
    });
    n.onclick = () => {
      window.focus();
      const targetConv = (options.data as { conversationId?: string } | undefined)?.conversationId;
      const targetCall = (options.data as { callId?: string } | undefined)?.callId;
      window.dispatchEvent(
        new CustomEvent('sowchat:notification-open', {
          detail: { conversationId: targetConv || null, callId: targetCall || null },
        })
      );
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
