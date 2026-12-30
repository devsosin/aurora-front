// How this browser can put Aurora on the home screen. Nothing on a page says which browser it is in,
// so the name that it gives itself decides.
import { login } from './login';

export type Way =
  | { kind: 'android' | 'desktop' | 'kakao-iphone' | 'kakao-android' | 'in-app' }
  /** `from`: where the first step starts. The menu and the dots lead to the share button. */
  | { kind: 'iphone'; from: 'menu' | 'dots' | 'share-top' | 'share-bottom' };

/** An iPad says that it is a Mac, but a Mac has no finger. */
const isApple = (ua: string) =>
  /iPhone|iPod|iPad/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);

/** It runs as an installed app. */
const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;

const IN_APP = /KAKAOTALK|NAVER\(inapp|Instagram/;

/** A browser that says later than the others that it can install: it may after some use. */
export const mayOfferLater = () => {
  const ua = navigator.userAgent;
  return !isInstalled() && /Android.*Chrome\//.test(ua) && !IN_APP.test(ua);
};

/**
 * Null where there is nothing to offer. `hasPrompt`: the browser has said that it can install. On
 * an iPhone only with a login.
 */
export function installWay(hasPrompt: boolean): Way | null {
  if (isInstalled()) return null;
  const ua = navigator.userAgent;
  const isOnApple = isApple(ua);
  if (isOnApple && !login.isAvailable()) return null;
  if (IN_APP.test(ua)) {
    if (!isOnApple && !ua.includes('Android')) return null;
    if (!ua.includes('KAKAOTALK')) return { kind: 'in-app' };
    return { kind: isOnApple ? 'kakao-iphone' : 'kakao-android' };
  }
  if (isOnApple) return appleWay(ua);
  if (!hasPrompt) return null;
  return { kind: ua.includes('Android') ? 'android' : 'desktop' };
}

function appleWay(ua: string): Way | null {
  const isPhone = /iPhone|iPod/.test(ua);
  if (ua.includes('CriOS')) return { kind: 'iphone', from: 'share-top' };
  // The number of Safari: the one of the system stays at 18 from iOS 26 on.
  const version = Number(/Version\/(\d+)/.exec(ua)?.[1]);
  // Other browsers and pages inside of other apps do not say it, or say their own name too.
  if (!version || !ua.includes('Safari/') || /FxiOS|EdgiOS|OPiOS/.test(ua)) return null;
  if (!isPhone) return { kind: 'iphone', from: 'share-top' };
  return {
    kind: 'iphone',
    from: version >= 27 ? 'menu' : version === 26 ? 'dots' : 'share-bottom',
  };
}
