import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import mark from '../../assets/splash-icon.png';
import stadiumTall from '../../assets/stadium-tall.jpg';
import { CoverPhoto } from '../components/CoverPhoto';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ErrorText, Text } from '../components/ui';
import { api } from '../lib/api';
import { errMsg, useSession } from '../lib/session';
import { fonts, fromLeft, themed, useColors } from '../theme';

const ROYAL = '#1A23C9';
const YELLOW = '#FFD60A';
const NAVY = '#0B1033';
const SLOGAN: [string, boolean][] = [
  ['المَلعب', false],
  ['عَلينا', true],
  ['واللِعب', false],
  ['عَليك', true],
];
const shadow = { textShadowColor: NAVY, textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 };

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
    <View style={{ flex: 1, backgroundColor: ROYAL, overflow: 'hidden' }}>
      {/* نفس شاشة الترحيب: صورة الملعب بالكشافات + تعتيم أزرق + الشريطين الأصفر */}
      <View pointerEvents="none" style={styles.fill}>
        <CoverPhoto source={stadiumTall} size={[720, 1280]} focusY={0.55} />
      </View>
      <View pointerEvents="none" style={[styles.fill, styles.shade]} />
      <View pointerEvents="none" style={styles.stripeWide} />
      <View pointerEvents="none" style={styles.stripeThin} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.hero}>
          <Image source={mark} style={styles.logo} accessibilityLabel="شعار احجزلي بالملعب — EHJEZLY" />
          <Text style={styles.brand}>
            <Text style={[styles.brand, { color: YELLOW }]}>احجزلي</Text>
            {'\u2002'}بالملعب
          </Text>
          <Text style={styles.english}>EHJEZLY</Text>
          <View style={styles.slogan} accessibilityLabel="المَلعب عَلينا واللِعب عَليك">
            {SLOGAN.map(([w, gold]) => (
              <Text key={w} style={[styles.sloganWord, gold && { color: YELLOW }]}>{w}</Text>
            ))}
          </View>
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
    </View>
  );
}

const useStyles = themed((colors) => ({
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  shade: { backgroundImage: 'linear-gradient(180deg, rgba(14,24,120,0.55) 0%, rgba(14,24,120,0.25) 35%, rgba(8,14,60,0.45) 70%, rgba(6,10,40,0.85) 100%)' },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  stripeWide: { position: 'absolute', top: -60, ...fromLeft(-40), width: 70, height: 260, backgroundColor: YELLOW, transform: [{ skewX: '-14deg' }] },
  stripeThin: { position: 'absolute', top: -60, ...fromLeft(46), width: 12, height: 220, backgroundColor: YELLOW, transform: [{ skewX: '-14deg' }] },
  logo: { width: 190, height: 190, marginBottom: -30 },
  brand: { fontFamily: fonts.display, fontSize: 40, color: '#fff', lineHeight: 58, ...shadow },
  english: { fontFamily: fonts.display, fontSize: 30, lineHeight: 40, letterSpacing: 2, color: YELLOW, writingDirection: 'ltr', ...shadow },
  slogan: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 8, marginTop: 6 },
  sloganWord: { fontFamily: fonts.display, fontSize: 23, lineHeight: 38, color: '#fff', ...shadow, textShadowOffset: { width: 0, height: 2 } },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 14, paddingBottom: 40 },
  demo: { backgroundColor: colors.warnSoft, padding: 10, borderRadius: 10 },
  google: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 54, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#DADCE0', boxShadow: '0 2px 6px rgba(0,0,0,0.12)' },
  googleText: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24, color: '#1F1F1F' },
}));
