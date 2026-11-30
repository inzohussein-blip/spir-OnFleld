import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import stadium from '../../assets/stadium-card.jpg';
import type { Venue } from '../lib/types';
import { fonts, themed, useColors } from '../theme';
import { AD_HEIGHT } from './AdBanner';
import { Text } from './ui';

/**
 * بطاقة «ملعب مميّز» بصورة ملعب وكرة: المنطقة بشارة صفرة، اسم الملعب، مميزاته،
 * وزر «احجز بـ…». الملعب = اللي بيه أكثر مباريات هالأسبوع.
 */
export function FeaturedVenueCard({ venue, matches, onPressIn, onPress }: { venue: Venue; matches: number; onPressIn?: () => void; onPress?: () => void }) {
  const router = useRouter();
  const st = useStyles();
  const c = useColors();
  const short = venue.name.replace(/^(ملاعب|ملعب|الصالة)\s+/, '');
  const area = (venue.address ?? venue.city).split('،')[0];
  return (
    <Pressable
      onPressIn={onPressIn}
      onPress={onPress ?? (() => router.push({ pathname: '/venue/[id]', params: { id: venue.id } }))}
      style={({ pressed }) => [st.card, pressed && { opacity: 0.95 }]}
      accessibilityRole="button"
      accessibilityLabel={`${venue.name} — احجز`}
    >
      <Image source={stadium} style={FILL} resizeMode="cover" accessibilityIgnoresInvertColors />
      {/* تعتيم من اليمين حتى الكتابة تنقرى والكرة تبين يسار */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, st.shade]} />
      <View style={st.chip}>
        <Ionicons name="location" size={13} color={c.onCta} />
        <Text style={st.chipText} numberOfLines={1}>{area}</Text>
      </View>
      <Text style={st.name} numberOfLines={1}>{venue.name}</Text>
      {venue.amenities.length ? <Text style={st.meta} numberOfLines={1}>{venue.amenities.slice(0, 3).join(' · ')}</Text> : null}
      <View style={st.row}>
        <View style={st.cta}>
          <Text style={st.ctaText} numberOfLines={1}>احجز بـ{short}</Text>
          <Ionicons name="chevron-back" size={16} color={c.primaryDark === '#000000' ? '#0B1033' : c.primaryDark} />
        </View>
        {matches ? (
          <View style={st.stat}>
            <Ionicons name="football" size={15} color={c.cta} />
            <Text style={st.statText}>{matches} مباراة</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const useStyles = themed((c) => ({
  // direction: الشريط يرتّب من اليسار، والبطاقة نفسها عربية من اليمين
  card: { direction: 'rtl', height: AD_HEIGHT, borderRadius: 16, overflow: 'hidden', padding: 14, paddingTop: 12, justifyContent: 'flex-end', alignItems: 'flex-start', gap: 2, backgroundColor: '#0B1A3D', boxShadow: '0 10px 24px rgba(11,16,51,0.28)' },
  shade: { backgroundImage: 'linear-gradient(270deg, rgba(6,12,34,0.88) 0%, rgba(6,12,34,0.55) 50%, rgba(6,12,34,0.05) 85%)' },
  chip: { position: 'absolute', top: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.cta, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, maxWidth: '60%' },
  chipText: { color: c.onCta, fontFamily: fonts.bold, fontSize: 12, lineHeight: 20 },
  name: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 21, lineHeight: 30, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  meta: { color: 'rgba(255,255,255,0.9)', fontSize: 13, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 16, height: 38, boxShadow: '0 4px 10px rgba(0,0,0,0.25)' },
  ctaText: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: '#0B1033' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statText: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 13 },
}));

/**
 * صورة تغطي العنصر كله: بالهاتف absoluteFill (حواف 0) — النسب المئوية تنحسب من داخل الـ padding فتطلع ناقصة؛
 * وبالمتصفح نحتاج العرض والطول 100%.
 */
const FILL = Platform.OS === 'web' ? { position: 'absolute' as const, top: 0, left: 0, width: '100%' as const, height: '100%' as const } : { position: 'absolute' as const, top: 0, bottom: 0, left: 0, right: 0 };
