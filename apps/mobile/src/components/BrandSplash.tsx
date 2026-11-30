import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, Text, View } from 'react-native';
import mark from '../../assets/splash-icon.png';
import stadiumTall from '../../assets/stadium-tall.jpg';
import { CoverPhoto } from './CoverPhoto';
import { fromLeft } from '../theme';

const ROYAL = '#1A23C9';
const YELLOW = '#FFD60A';
const NAVY = '#0B1033';
/** نفس حجم الشعار بشاشة البداية مال النظام (imageWidth بـ app.json) حتى ما يقفز */
const MARK = 180;
const NATIVE = Platform.OS !== 'web';
/** عبارة الترحيب [الكلمة، بالأصفر؟] */
const SLOGAN: [string, boolean][] = [
  ['المَلعب', false],
  ['عَلينا', true],
  ['واللِعب', false],
  ['عَليك', true],
];

/**
 * شاشة التحميل «ملكي»: تبدي مطابقة لشاشة البداية مال النظام (أزرق ملكي وبالنص الشعار بنفس الحجم)
 * حتى الانتقال ما يبين. بعدين يدخل الشريطين الأصفر من الطرف، الشعار يصعد شوية ويطلع تحته الاسم
 * والشعار النصي، وشريط التحميل الأصفر يتعبّى. لما يجهز التطبيق، الشاشة تختفي بتلاشي ناعم.
 * (ألوانها ثابتة ما تعتمد على الوضع الفاتح/الداكن.)
 */
export function BrandSplash({
  durationMs = 1200,
  done,
  fontsReady,
  onHidden,
}: {
  durationMs?: number;
  /** التطبيق جاهز: نبدي التلاشي */
  done: boolean;
  /** خط العناوين تحمّل؟ (قبلها نستعمل خط النظام) */
  fontsReady: boolean;
  onHidden: () => void;
}) {
  const [intro] = useState(() => new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const [zoom] = useState(() => new Animated.Value(0));
  // عبارة الترحيب: كل كلمة تطلع وراء الثانية بنطّة خفيفة
  const [words] = useState(() => SLOGAN.map(() => new Animated.Value(0)));

  useEffect(() => {
    Animated.timing(intro, { toValue: 1, duration: 650, delay: 120, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
    Animated.timing(zoom, { toValue: 1, duration: durationMs + 600, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
    Animated.timing(progress, { toValue: 1, duration: durationMs, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start();
    Animated.stagger(
      170,
      words.map((w) => Animated.spring(w, { toValue: 1, delay: 620, friction: 5, tension: 90, useNativeDriver: NATIVE })),
    ).start();
  }, [intro, progress, durationMs, words, zoom]);

  useEffect(() => {
    if (!done) return;
    Animated.timing(fade, { toValue: 0, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start(() => onHidden());
  }, [done, fade, onHidden]);

  const stripesX = intro.interpolate({ inputRange: [0, 1], outputRange: [-220, 0] });
  const markY = intro.interpolate({ inputRange: [0, 1], outputRange: [0, -48] });
  const markScale = intro.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] });
  const textY = intro.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  const textOpacity = intro.interpolate({ inputRange: [0.35, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const barWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ['6%', '100%'] });

  return (
    <Animated.View style={{ flex: 1, backgroundColor: ROYAL, opacity: fade, overflow: 'hidden' }} accessibilityLabel="احجزلي بالملعب — جاري التحميل">
      {/* صورة الملعب بالكشافات، تقترب ببطء */}
      <Animated.View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: intro.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] }) }] }}
      >
        <CoverPhoto source={stadiumTall} size={[720, 1280]} focusY={0.55} />
      </Animated.View>
      {/* تعتيم أزرق من فوك وتحت حتى الشعار والكتابة يبينون */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundImage: 'linear-gradient(180deg, rgba(14,24,120,0.55) 0%, rgba(14,24,120,0.25) 35%, rgba(8,14,60,0.45) 70%, rgba(6,10,40,0.85) 100%)' }} />
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -60, ...fromLeft(-40), width: 70, height: 260, transform: [{ translateX: stripesX }, { skewX: '-14deg' }], backgroundColor: YELLOW }} />
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -60, ...fromLeft(46), width: 12, height: 220, transform: [{ translateX: stripesX }, { skewX: '-14deg' }], backgroundColor: YELLOW }} />

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ transform: [{ translateY: markY }, { scale: markScale }] }}>
          <Image source={mark} style={{ width: MARK * 1.35, height: MARK * 1.35 }} accessibilityIgnoresInvertColors />
        </Animated.View>
        <Animated.View style={{ position: 'absolute', top: '50%', marginTop: MARK / 2 - 30, alignItems: 'center', gap: 2, opacity: textOpacity, transform: [{ translateY: textY }] }}>
          {/* «احجزلي بالملعب» — بشاشة التحميل بس؛ «احجزلي» بالأصفر */}
          <Text style={{ color: '#FFFFFF', fontSize: 40, lineHeight: 58, fontFamily: fontsReady ? 'ReadexPro_700Bold' : undefined, fontWeight: fontsReady ? undefined : '800', textShadowColor: NAVY, textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 }}>
            <Text style={{ color: YELLOW }}>احجزلي</Text>
            {'\u2002'}بالملعب
          </Text>
          {/* الاسم بالإنكليزي */}
          <Text style={{ color: YELLOW, fontSize: 30, lineHeight: 40, letterSpacing: 2, textShadowColor: NAVY, textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0, fontFamily: fontsReady ? 'ReadexPro_700Bold' : undefined, fontWeight: fontsReady ? undefined : '800', writingDirection: 'ltr' }}>EHJEZLY</Text>
          {/* «المَلعب عَلينا واللِعب عَليك» بخط واضح: «عَلينا» و«عَليك» بالأصفر */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 8, marginTop: 6 }} accessibilityLabel="المَلعب عَلينا واللِعب عَليك">
            {SLOGAN.map(([word, gold], i) => (
              <Animated.Text
                key={word}
                style={{
                  color: gold ? YELLOW : '#FFFFFF',
                  fontSize: 23,
                  lineHeight: 38,
                  fontFamily: fontsReady ? 'ReadexPro_700Bold' : undefined,
                  textShadowColor: NAVY,
                  textShadowOffset: { width: 0, height: 2 },
                  textShadowRadius: 0,
                  opacity: words[i],
                  transform: [
                    { translateY: words[i].interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
                    { scale: words[i].interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
                  ],
                }}
              >
                {word}
              </Animated.Text>
            ))}
          </View>
        </Animated.View>
      </View>

      {/* شريط التحميل الأصفر بظل كحلي */}
      <View style={{ position: 'absolute', bottom: 84, alignSelf: 'center', width: 150, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
        <Animated.View style={{ height: '100%', width: barWidth, borderRadius: 4, backgroundColor: YELLOW, borderBottomWidth: 2, borderBottomColor: NAVY }} />
      </View>
    </Animated.View>
  );
}
