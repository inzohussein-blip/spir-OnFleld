import { useRouter } from 'expo-router';
import { clearPendingRef, pendingRef } from '../lib/referral';
import { normalizePublicId } from '../lib/teams';
import { useEffect, useState } from 'react';
import { normalizeIraqiPhone } from '../lib/phone';
import { Button, Chip, ErrorText, Input, Row, Screen, Text } from '../components/ui';
import { api } from '../lib/api';
import { POSITION_LABEL } from '../lib/format';
import { errMsg, useSession } from '../lib/session';
import type { Position } from '../lib/types';

const CITIES = ['بغداد', 'البصرة', 'أربيل', 'النجف', 'كربلاء', 'الموصل', 'السليمانية', 'الحلة', 'الناصرية', 'الديوانية'];
const POSITIONS: Position[] = ['goalkeeper', 'defender', 'midfielder', 'forward', 'any'];

export default function Onboarding() {
  const router = useRouter();
  const { refresh, profile } = useSession();
  const [editing] = useState(() => profile !== null);
  const [name, setName] = useState(profile?.full_name ?? '');
  const [city, setCity] = useState(profile?.city ?? 'بغداد');
  const [position, setPosition] = useState<Position>(profile?.preferred_position ?? 'any');
  // رقم الموبايل: بدون تحقق، للتواصل بس (يشوفه الموظفين والإدارة)
  const [phone, setPhone] = useState('');
  useEffect(() => {
    void api.getMyPhone().then((p) => p && setPhone(p));
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // رقم صديق دعاك (من رابط الدعوة ?ref= أو يكتبه بنفسه) — أول تسجيل بس
  const [friend, setFriend] = useState(() => (editing ? '' : pendingRef()));

  async function submit() {
    if (name.trim().length < 3) return setError('اكتب اسمك (3 حروف على الأقل)');
    const cleanPhone = normalizeIraqiPhone(phone);
    if (!cleanPhone) return setError('اكتب رقم موبايلك صحيح، مثلاً 07701234567');
    setBusy(true);
    setError(null);
    try {
      await api.saveProfile({ full_name: name.trim(), city, preferred_position: position, phone: cleanPhone });
      if (!editing && friend) {
        // الدعوة ما توقف التسجيل إذا الرقم غلط
        await api.claimReferral(friend).catch(() => {});
        clearPendingRef();
      }
      await refresh();
      // أول مرة: البوابة توجّهه للرئيسية (أو لرابط الدعوة). عند التعديل: نرجع للخلف
      if (editing && router.canGoBack()) router.back();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text variant="title">أهلاً بك في بالملعب 👋</Text>
      <Text variant="muted">عرّفنا عليك حتى نرتب لك مباريات تناسب مستواك ومنطقتك.</Text>
      <Input label="الاسم" placeholder="الاسم الكامل" value={name} onChangeText={setName} />
      <Input label="رقم الموبايل" placeholder="07xx xxx xxxx" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={16} />
      <Text variant="small" style={{ marginTop: -6 }}>رقمك ما يظهر للاعبين — بس الإدارة والموظفين يشوفوه حتى يتواصلون وياك بخصوص الحجز.</Text>
      <Text variant="small">المحافظة</Text>
      <Row>
        {CITIES.map((c) => (
          <Chip key={c} label={c} active={city === c} onPress={() => setCity(c)} />
        ))}
      </Row>
      <Text variant="small">مركزك المفضّل</Text>
      <Row>
        {POSITIONS.map((p) => (
          <Chip key={p} label={POSITION_LABEL[p]} active={position === p} onPress={() => setPosition(p)} />
        ))}
      </Row>
      {!editing ? (
        <Input
          label="صديق دعاك؟ اكتب رقمه (اختياري)"
          placeholder="مثلاً 7310524"
          value={friend}
          onChangeText={(v) => setFriend(normalizePublicId(v))}
          keyboardType="number-pad"
          maxLength={10}
        />
      ) : null}
      <ErrorText message={error} />
      <Button title={profile ? 'حفظ' : 'ابدأ اللعب'} loading={busy} onPress={submit} />
    </Screen>
  );
}
