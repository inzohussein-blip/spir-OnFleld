import { View } from 'react-native';
import { Card, Screen, Text } from '../components/ui';
import { LEGAL_PARTS } from '../lib/legal';
import { fonts, useColors } from '../theme';

/** الشروط والأحكام وسياسة الخصوصية — صفحة عامة تنفتح بدون تسجيل دخول (رابطها للمتجر) */
export default function Privacy() {
  const c = useColors();
  return (
    <Screen>
      {LEGAL_PARTS.slice(1).map((part) => (
        <View key={part.title} style={{ gap: 10 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 19, lineHeight: 30, color: c.primary }}>{part.title}</Text>
          {part.sections.map(([h, body]) => (
            <Card key={h || body.slice(0, 20)}>
              {h ? <Text variant="h2">{h}</Text> : null}
              <Text style={{ lineHeight: 26 }}>{body}</Text>
            </Card>
          ))}
        </View>
      ))}
    </Screen>
  );
}
