import * as LocalAuthentication from 'expo-local-authentication';
import * as SplashScreen from 'expo-splash-screen';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation, type WebViewProps } from 'react-native-webview';

import { colors } from '@/theme';

import { canOpenOutside, insetsScript, isSite, shouldRelock, START_URL, staysInApp } from './policy';
import { LockScreen, OfflineScreen } from './screens';

// WebView 14.x class types don't line up with React 19.3's; the public surface is the same (see Covil).
const Web = WebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebView> }>;

/**
 * The whole app: Horizon's web UI in a WebView, behind the phone's own lock.
 *
 * The session is the web login's cookie (90 days, password + 2FA on the
 * server); the WebView keeps it on disk like a browser would. What the shell
 * adds is what a browser tab cannot: the fingerprint/screen-lock gate on open
 * and after five minutes away, no screenshots or recents preview (FLAG_SECURE,
 * set in the root layout), and a WebView that refuses to leave the one host.
 */
export function Shell() {
  const web = useRef<WebView>(null);
  const insets = useSafeAreaInsets();
  const [locked, setLocked] = useState(true);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const canGoBack = useRef(false);
  // Pages outside Horizon (the Cloudflare Access login) don't read the injected
  // insets, so those get the native padding instead.
  const [onSite, setOnSite] = useState(true);
  const backgroundSince = useRef<number | null>(null);
  const authenticating = useRef(false);

  const unlock = useCallback(async () => {
    if (authenticating.current) return;
    authenticating.current = true;
    try {
      // Without any screen lock on the phone there is nothing to check against:
      // stay locked rather than open the finances to whoever holds the phone.
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      if (level === LocalAuthentication.SecurityLevel.NONE) {
        setLockMessage('Set a screen lock on this phone first. Horizon only opens behind it.');
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Horizon',
        cancelLabel: 'Cancel',
        biometricsSecurityLevel: 'strong',
      });
      if (result.success) {
        setLocked(false);
        setLockMessage(null);
      } else if (result.error !== 'user_cancel' && result.error !== 'system_cancel' && result.error !== 'app_cancel') {
        setLockMessage("That didn't work. Try again.");
      }
    } finally {
      authenticating.current = false;
    }
  }, []);

  // Ask once on open. The splash stays until the lock screen is up, so the
  // finances are never on screen before the fingerprint.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    void unlock();
  }, [unlock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundSince.current = Date.now();
      } else if (state === 'active') {
        if (shouldRelock(backgroundSince.current, Date.now())) {
          setLocked(true);
          void unlock();
        }
        backgroundSince.current = null;
      }
    });
    return () => sub.remove();
  }, [unlock]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!locked && canGoBack.current) {
        web.current?.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [locked]);

  const inject = insetsScript(insets);

  // Insets can change after the first load (rotation, gesture vs. 3-button nav).
  useEffect(() => {
    web.current?.injectJavaScript(inject);
  }, [inject]);

  const onShouldStartLoadWithRequest = (req: WebViewNavigation) => {
    if (staysInApp(req.url)) return true;
    if (canOpenOutside(req.url)) Linking.openURL(req.url).catch(() => {});
    return false;
  };

  return (
    // Edge to edge: the page runs under the status bar and the gesture area,
    // and pads itself with the insets the shell injects (insetsScript), so the
    // tab bar's black fade reaches the bottom of the screen.
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: onSite ? 0 : insets.top, paddingBottom: onSite ? 0 : insets.bottom }}>
      <Web
        ref={web}
        source={{ uri: START_URL }}
        injectedJavaScriptBeforeContentLoaded={inject}
        injectedJavaScript={inject}
        applicationNameForUserAgent="HorizonApp/1"
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onNavigationStateChange={(nav) => {
          canGoBack.current = nav.canGoBack;
          setOnSite(isSite(nav.url));
        }}
        onLoadEnd={() => setOffline(false)}
        onError={() => setOffline(true)}
        domStorageEnabled
        javaScriptEnabled
        thirdPartyCookiesEnabled={false}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        setSupportMultipleWindows={false}
        webviewDebuggingEnabled={false}
        overScrollMode="never"
        style={{ flex: 1, backgroundColor: colors.bg }}
      />
      {offline && !locked ? (
        <OfflineScreen
          onRetry={() => {
            setOffline(false);
            web.current?.reload();
          }}
        />
      ) : null}
      {locked ? <LockScreen message={lockMessage} onUnlock={() => void unlock()} /> : null}
    </View>
  );
}
