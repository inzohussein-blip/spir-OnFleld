import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import mark from '../../assets/splash-icon.png';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ErrorText, Halftone, Text } from '../components/ui';
import { api } from '../lib/api';
import { errMsg, useSession } from '../lib/session';
import { fonts, fromLeft, themed, useColors } from '../theme';

export default function Login() {
  const { refresh } = useSession();
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.primary }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.hero}>
          {/* نفس هوية شاشة التحميل: نقاط القمصان والشريطين الأصفر والشعار */}
          <Halftone rows={24} cols={30} style={{ top: 8, ...fromLeft(8) }} color="rgba(255,255,255,0.10)" />
          <View style={styles.stripeWide} pointerEvents="none" />
          <View style={styles.stripeThin} pointerEvents="none" />
          <Image source={mark} style={styles.logo} accessibilityLabel="شعار احجزلي بالملعب — EHJEZLY" />
          {/* «احجزلي بالملعب» مثل شاشة التحميل — «احجزلي» بالأصفر */}
          <Text style={styles.brand}>
            <Text style={[styles.brand, { color: colors.cta }]}>احجزلي</Text>
            {'\u2002'}بالملعب
          </Text>
          <Text style={styles.english}>EHJEZLY</Text>
          <Text style={styles.tagline}>احجز ساحتك، كمّل فريقك، والعب</Text>
        </View>
        <View style={styles.sheet}>
          <Text variant="h2">أهلاً بك 👋</Text>
          <Text variant="muted">سجّل دخولك بحساب Google بضغطة وحدة — بدون رسائل ولا رموز.</Text>
          <ErrorText message={error} />
          <Pressable
            onPress={() => run(async () => { await api.signInWithGoogle(); await refresh(); })}
            disabled={busy}
            style={({ pressed }) => [styles.google, (pressed || busy) && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityLabel="الدخول بحساب Google"
          >
            {busy ? <ActivityIndicator color="#1F1F1F" /> : <Ionicons name="logo-google" size={22} color="#4285F4" />}
            <Text style={styles.googleText}>الدخول بحساب Google</Text>
          </Pressable>
          <Text variant="small" style={{ color: colors.muted, textAlign: 'center' }}>
            بالدخول توافق على <Text variant="small" style={{ color: colors.primary, fontFamily: fonts.bold }} onPress={() => router.push('/privacy')}>الشروط والأحكام وسياسة الخصوصية</Text>
          </Text>
          {api.isDemo ? (
            <View style={styles.demo}>
              <Text variant="small" style={{ color: colors.warnText }}>
                وضع تجريبي: الدخول يصير مباشرة بدون حساب Google حقيقي
              </Text>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = themed((colors) => ({
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, overflow: 'hidden' },
  stripeWide: { position: 'absolute', top: -60, bottom: -60, ...fromLeft(-40), width: 90, backgroundColor: colors.cta, transform: [{ skewX: '-14deg' }] },
  stripeThin: { position: 'absolute', top: -60, bottom: -60, ...fromLeft(66), width: 16, backgroundColor: colors.cta, transform: [{ skewX: '-14deg' }] },
  logo: { width: 140, height: 140, marginBottom: -24 },
  brand: { fontFamily: fonts.display, fontSize: 38, color: '#fff', lineHeight: 54 },
  english: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, letterSpacing: 3, color: colors.cta, writingDirection: 'ltr', marginTop: 2 },
  tagline: { color: '#C9CEF5', fontSize: 15 },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 14, paddingBottom: 40 },
  demo: { backgroundColor: colors.warnSoft, padding: 10, borderRadius: 10 },
  google: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 54, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#DADCE0', boxShadow: '0 2px 6px rgba(0,0,0,0.12)' },
  googleText: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24, color: '#1F1F1F' },
}));
