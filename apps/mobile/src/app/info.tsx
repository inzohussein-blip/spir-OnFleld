import { View } from 'react-native';
import { Card, Screen, Text } from '../components/ui';
import { UpdateCard } from '../components/UpdateCard';
import { fonts, useColors } from '../theme';

import { LEGAL_PARTS as PARTS } from '../lib/legal';

/** «حول»: الإصدار وفحص التحديث + عن بالملعب + الشروط والأحكام + سياسة الخصوصية، بصفحة وحدة */
export default function About() {
  const c = useColors();
  return (
    <Screen>
      <UpdateCard />
      {PARTS.map((part) => (
        <View key={part.title} style={{ gap: 10 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 19, lineHeight: 30, color: c.primary }}>{part.title}</Text>
          {part.sections.map(([h, body]) => (
            <Card key={h}>
              {h ? <Text variant="h2">{h}</Text> : null}
              <Text style={{ lineHeight: 26 }}>{body}</Text>
            </Card>
          ))}
        </View>
      ))}
    </Screen>
  );
}
